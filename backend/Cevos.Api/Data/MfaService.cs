using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Npgsql;
using NpgsqlTypes;
using OtpNet;

namespace Cevos.Api.Data;

public sealed class MfaKey
{
    private readonly byte[] _key;

    public MfaKey(IConfiguration configuration)
    {
        var value = configuration["Mfa:EncryptionKey"];
        try { _key = Convert.FromBase64String(value ?? ""); }
        catch (FormatException exception)
        {
            throw new InvalidOperationException("Mfa:EncryptionKey must be a base64-encoded 32-byte key.", exception);
        }
        if (_key.Length != 32)
            throw new InvalidOperationException("Mfa:EncryptionKey must be a base64-encoded 32-byte key.");
    }

    public byte[] Protect(Guid userId, byte[] secret)
    {
        var nonce = RandomNumberGenerator.GetBytes(12);
        var cipher = new byte[secret.Length];
        var tag = new byte[16];
        using var aes = new AesGcm(_key, tag.Length);
        aes.Encrypt(nonce, secret, cipher, tag, userId.ToByteArray());
        return [.. nonce, .. tag, .. cipher];
    }

    public byte[] Unprotect(Guid userId, byte[] protectedSecret)
    {
        if (protectedSecret.Length < 29) throw new InvalidDataException("Invalid encrypted MFA secret.");
        var plain = new byte[protectedSecret.Length - 28];
        using var aes = new AesGcm(_key, 16);
        aes.Decrypt(protectedSecret.AsSpan(0, 12), protectedSecret.AsSpan(28),
            protectedSecret.AsSpan(12, 16), plain, userId.ToByteArray());
        return plain;
    }
}

public sealed class MfaService(IdentityDatabase database, UserManager<IdentityUser<Guid>> users, MfaKey key)
{
    public sealed record ChallengeResponse(string Status, string ChallengeToken, string? SetupKey);
    public sealed record Completed(IdentityUser<Guid> User, IList<string> Roles, string[]? RecoveryCodes);
    private sealed record State(byte[]? Secret, long? LastStep, bool RecoveryPending, DateTime? LockedUntil);
    private sealed record Challenge(Guid UserId, string Purpose, string Stamp, byte[]? Secret);

    public static bool Required(IList<string> roles) => roles.Contains("Administrator") || roles.Contains("Engineer");

    public async Task<ChallengeResponse?> StartAsync(IdentityUser<Guid> user, string? address)
    {
        await using var transaction = await database.Database.BeginTransactionAsync();
        var (connection, dbTransaction) = Connection(transaction);
        var current = await LockUserAsync(connection, dbTransaction, user.Id);
        if (current is null || current.Value.Stamp != user.SecurityStamp) return null;
        var state = await LockStateAsync(connection, dbTransaction, user.Id);
        if (IsLocked(state)) return null;
        await ExecuteAsync(connection, dbTransaction, """
            DELETE FROM mfa_challenges WHERE token_hash IN (
                SELECT token_hash FROM mfa_challenges WHERE expires_at < clock_timestamp()
                FOR UPDATE SKIP LOCKED LIMIT 100
            )
            """);
        var purpose = current.Value.Enabled ? "verify" : "enroll";
        var challenge = await CreateChallengeAsync(connection, dbTransaction, user.Id, current.Value.Stamp, purpose);
        await AuditAsync(connection, dbTransaction, user.Id, "mfa_challenge_started", address);
        await transaction.CommitAsync();
        return challenge;
    }

    public async Task<Completed?> CompleteAsync(string token, string code, string? address)
    {
        var hash = ParseToken(token, 32);
        if (hash is null) return null;
        await using var transaction = await database.Database.BeginTransactionAsync();
        var (connection, dbTransaction) = Connection(transaction);
        var challenge = await LockChallengeAsync(connection, dbTransaction, hash);
        if (challenge is null) return null;
        var current = await LockUserAsync(connection, dbTransaction, challenge.UserId);
        if (current is null || current.Value.Stamp != challenge.Stamp) return null;
        var state = await LockStateAsync(connection, dbTransaction, challenge.UserId);
        if (IsLocked(state)) return null;
        var user = await users.FindByIdAsync(challenge.UserId.ToString());
        if (user is null || await users.IsLockedOutAsync(user)) return null;
        var roles = await users.GetRolesAsync(user);
        var enrolling = challenge.Purpose is "enroll" or "reenroll";
        var validPurpose = challenge.Purpose switch
        {
            "enroll" => !current.Value.Enabled && state.Secret is null && Required(roles),
            "reenroll" => current.Value.Enabled && state.RecoveryPending && state.Secret is not null,
            "verify" => current.Value.Enabled && !state.RecoveryPending && state.Secret is not null,
            _ => false
        };
        var encrypted = enrolling ? challenge.Secret : state.Secret;
        var step = validPurpose && encrypted is not null
            ? VerifyCode(challenge.UserId, encrypted, code)
            : null;
        if (step is null || (!enrolling && state.LastStep is long last && step <= last))
        {
            await RecordFailureAsync(connection, dbTransaction, challenge.UserId, address);
            await transaction.CommitAsync();
            return null;
        }

        string[]? recoveryCodes = null;
        if (enrolling)
        {
            recoveryCodes = Enumerable.Range(0, 10)
                .Select(_ => Convert.ToHexString(RandomNumberGenerator.GetBytes(16))).ToArray();
            await ExecuteAsync(connection, dbTransaction, "DELETE FROM mfa_recovery_codes WHERE user_id = @user",
                ("user", challenge.UserId));
            foreach (var recoveryCode in recoveryCodes)
                await ExecuteAsync(connection, dbTransaction,
                    "INSERT INTO mfa_recovery_codes (user_id, code_hash) VALUES (@user, @hash)",
                    ("user", challenge.UserId), ("hash", ParseToken(recoveryCode, 16)!));
            var enabled = await users.SetTwoFactorEnabledAsync(user, true);
            if (!enabled.Succeeded) throw new InvalidOperationException("Could not enable MFA.");
            var stamp = await users.UpdateSecurityStampAsync(user);
            if (!stamp.Succeeded) throw new InvalidOperationException("Could not revoke previous sessions.");
        }
        await ExecuteAsync(connection, dbTransaction, """
            UPDATE mfa_user_state SET encrypted_secret = @secret, last_totp_step = @step,
                recovery_pending = false, failed_attempts = 0, locked_until = NULL WHERE user_id = @user
            """, ("secret", encrypted!), ("step", step.Value), ("user", challenge.UserId));
        await ExecuteAsync(connection, dbTransaction, "DELETE FROM mfa_challenges WHERE token_hash = @hash",
            ("hash", hash));
        await AuditAsync(connection, dbTransaction, challenge.UserId,
            challenge.Purpose == "verify" ? "mfa_login_succeeded" : "mfa_enrollment_completed", address);
        await transaction.CommitAsync();
        return new Completed(user, roles, recoveryCodes);
    }

    public async Task<ChallengeResponse?> RecoverAsync(string token, string code, string? address)
    {
        var hash = ParseToken(token, 32);
        var recoveryHash = ParseToken(code, 16);
        if (hash is null) return null;
        await using var transaction = await database.Database.BeginTransactionAsync();
        var (connection, dbTransaction) = Connection(transaction);
        var challenge = await LockChallengeAsync(connection, dbTransaction, hash);
        if (challenge is null || challenge.Purpose != "verify") return null;
        var current = await LockUserAsync(connection, dbTransaction, challenge.UserId);
        if (current is null || current.Value.Stamp != challenge.Stamp || !current.Value.Enabled) return null;
        var state = await LockStateAsync(connection, dbTransaction, challenge.UserId);
        if (IsLocked(state)) return null;
        var user = await users.FindByIdAsync(challenge.UserId.ToString());
        if (user is null || await users.IsLockedOutAsync(user)) return null;
        var deleted = recoveryHash is null ? 0 : await ExecuteAsync(connection, dbTransaction,
            "DELETE FROM mfa_recovery_codes WHERE user_id = @user AND code_hash = @hash",
            ("user", challenge.UserId), ("hash", recoveryHash));
        if (deleted != 1)
        {
            await RecordFailureAsync(connection, dbTransaction, challenge.UserId, address);
            await transaction.CommitAsync();
            return null;
        }
        await ExecuteAsync(connection, dbTransaction, """
            UPDATE mfa_user_state SET recovery_pending = true, failed_attempts = 0, locked_until = NULL
            WHERE user_id = @user
            """, ("user", challenge.UserId));
        var stamp = await users.UpdateSecurityStampAsync(user);
        if (!stamp.Succeeded) throw new InvalidOperationException("Could not revoke previous sessions.");
        await ExecuteAsync(connection, dbTransaction, "DELETE FROM mfa_challenges WHERE token_hash = @hash", ("hash", hash));
        var replacement = await CreateChallengeAsync(connection, dbTransaction, challenge.UserId,
            user.SecurityStamp!, "reenroll");
        await AuditAsync(connection, dbTransaction, challenge.UserId, "mfa_recovery_started", address);
        await transaction.CommitAsync();
        return replacement;
    }

    private long? VerifyCode(Guid userId, byte[] encrypted, string code)
    {
        if (code.Length != 6 || code.Any(character => character is < '0' or > '9')) return null;
        var secret = key.Unprotect(userId, encrypted);
        try
        {
            var totp = new Totp(secret);
            return totp.VerifyTotp(code, out var step, new VerificationWindow(1, 1)) ? step : null;
        }
        finally { CryptographicOperations.ZeroMemory(secret); }
    }

    private async Task<ChallengeResponse> CreateChallengeAsync(
        NpgsqlConnection connection, NpgsqlTransaction transaction, Guid userId, string stamp, string purpose)
    {
        var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
        byte[]? encrypted = null;
        string? setupKey = null;
        if (purpose is "enroll" or "reenroll")
        {
            var secret = KeyGeneration.GenerateRandomKey(20);
            try { setupKey = Base32Encoding.ToString(secret); encrypted = key.Protect(userId, secret); }
            finally { CryptographicOperations.ZeroMemory(secret); }
        }
        await using var command = new NpgsqlCommand("""
            INSERT INTO mfa_challenges (token_hash, user_id, purpose, security_stamp, encrypted_secret, expires_at)
            VALUES (@hash, @user, @purpose, @stamp, @secret, CURRENT_TIMESTAMP + interval '5 minutes')
            """, connection, transaction);
        command.Parameters.AddWithValue("hash", ParseToken(token, 32)!);
        command.Parameters.AddWithValue("user", userId);
        command.Parameters.AddWithValue("purpose", purpose);
        command.Parameters.AddWithValue("stamp", stamp);
        command.Parameters.Add("secret", NpgsqlDbType.Bytea).Value = (object?)encrypted ?? DBNull.Value;
        await command.ExecuteNonQueryAsync();
        return new ChallengeResponse(purpose == "verify" ? "mfa_required" : "mfa_enrollment_required", token, setupKey);
    }

    private static async Task<(string Stamp, bool Enabled)?> LockUserAsync(
        NpgsqlConnection connection, NpgsqlTransaction transaction, Guid userId)
    {
        await using var command = new NpgsqlCommand("""
            SELECT "SecurityStamp", "TwoFactorEnabled" FROM "AspNetUsers" WHERE "Id" = @user FOR UPDATE
            """, connection, transaction);
        command.Parameters.AddWithValue("user", userId);
        await using var reader = await command.ExecuteReaderAsync();
        return await reader.ReadAsync() && !reader.IsDBNull(0) ? (reader.GetString(0), reader.GetBoolean(1)) : null;
    }

    private static async Task<State> LockStateAsync(NpgsqlConnection connection, NpgsqlTransaction transaction, Guid userId)
    {
        await ExecuteAsync(connection, transaction,
            "INSERT INTO mfa_user_state (user_id) VALUES (@user) ON CONFLICT (user_id) DO NOTHING", ("user", userId));
        await using var command = new NpgsqlCommand("""
            SELECT encrypted_secret, last_totp_step, recovery_pending, locked_until
            FROM mfa_user_state WHERE user_id = @user FOR UPDATE
            """, connection, transaction);
        command.Parameters.AddWithValue("user", userId);
        await using var reader = await command.ExecuteReaderAsync();
        if (!await reader.ReadAsync()) throw new InvalidOperationException("MFA state could not be loaded.");
        return new State(reader.IsDBNull(0) ? null : reader.GetFieldValue<byte[]>(0),
            reader.IsDBNull(1) ? null : reader.GetInt64(1), reader.GetBoolean(2),
            reader.IsDBNull(3) ? null : reader.GetDateTime(3));
    }

    private static async Task<Challenge?> LockChallengeAsync(
        NpgsqlConnection connection, NpgsqlTransaction transaction, byte[] hash)
    {
        await using var command = new NpgsqlCommand("""
            SELECT user_id, purpose, security_stamp, encrypted_secret FROM mfa_challenges
            WHERE token_hash = @hash AND expires_at > clock_timestamp() FOR UPDATE
            """, connection, transaction);
        command.Parameters.AddWithValue("hash", hash);
        await using var reader = await command.ExecuteReaderAsync();
        return await reader.ReadAsync()
            ? new Challenge(reader.GetGuid(0), reader.GetString(1), reader.GetString(2),
                reader.IsDBNull(3) ? null : reader.GetFieldValue<byte[]>(3))
            : null;
    }

    private static bool IsLocked(State state) => state.LockedUntil is DateTime until && until > DateTime.UtcNow;

    private static async Task RecordFailureAsync(
        NpgsqlConnection connection, NpgsqlTransaction transaction, Guid userId, string? address)
    {
        await ExecuteAsync(connection, transaction, """
            UPDATE mfa_user_state SET
                failed_attempts = CASE WHEN locked_until <= CURRENT_TIMESTAMP THEN 1 ELSE failed_attempts + 1 END,
                locked_until = CASE WHEN
                    (CASE WHEN locked_until <= CURRENT_TIMESTAMP THEN 1 ELSE failed_attempts + 1 END) >= 5
                    THEN CURRENT_TIMESTAMP + interval '15 minutes' ELSE NULL END
            WHERE user_id = @user
            """, ("user", userId));
        await AuditAsync(connection, transaction, userId, "mfa_verification_failed", address);
    }

    private static async Task AuditAsync(
        NpgsqlConnection connection, NpgsqlTransaction transaction, Guid userId, string action, string? address)
    {
        await using var command = new NpgsqlCommand("""
            INSERT INTO mfa_audit_events (user_id, action, source_address) VALUES (@user, @action, @address)
            """, connection, transaction);
        command.Parameters.AddWithValue("user", userId);
        command.Parameters.AddWithValue("action", action);
        command.Parameters.Add("address", NpgsqlDbType.Text).Value = (object?)address ?? DBNull.Value;
        await command.ExecuteNonQueryAsync();
    }

    private static async Task<int> ExecuteAsync(
        NpgsqlConnection connection, NpgsqlTransaction transaction, string sql, params (string Name, object Value)[] parameters)
    {
        await using var command = new NpgsqlCommand(sql, connection, transaction);
        foreach (var (name, value) in parameters) command.Parameters.AddWithValue(name, value);
        return await command.ExecuteNonQueryAsync();
    }

    private static (NpgsqlConnection, NpgsqlTransaction) Connection(IDbContextTransaction transaction) =>
        ((NpgsqlConnection)transaction.GetDbTransaction().Connection!, (NpgsqlTransaction)transaction.GetDbTransaction());

    private static byte[]? ParseToken(string? value, int bytes)
    {
        if (value is null || value.Length != bytes * 2 || value.Any(character => !Uri.IsHexDigit(character))) return null;
        return SHA256.HashData(Convert.FromHexString(value));
    }
}
