using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text.Json;
using Cevos.Api.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using OtpNet;
using Xunit;

namespace Cevos.Api.Tests;

public class MfaIntegrationTests
{
    [PostgreSqlFact]
    public async Task RecoveryCodesAreSingleUseAndPendingRecoveryBlocksOldAuthenticator()
    {
        var (schema, connectionString, adminConnectionString) =
            await PostgreSqlProjectRepositoryTests.CreateDatabaseSchemaAsync();
        try
        {
            using var factory = new DatabaseFactory(connectionString);
            var password = $"Aa1!{Guid.NewGuid():N}";
            await CreateUser(factory, "engineer", password, "Engineer");
            using var client = factory.CreateClient();
            var initial = await Login(client, "engineer", password);
            var original = new Totp(Base32Encoding.ToBytes(initial.GetProperty("setupKey").GetString()!));
            var enrolled = await Complete(client, initial.GetProperty("challengeToken").GetString()!, original.ComputeTotp());
            var codes = enrolled.GetProperty("recoveryCodes").EnumerateArray().Select(value => value.GetString()!).ToArray();
            var challenge = await Login(client, "engineer", password);
            var firstRecovery = await client.PostAsJsonAsync("/api/auth/mfa/recover",
                new { challengeToken = challenge.GetProperty("challengeToken").GetString(), code = codes[0] });
            Assert.Equal(HttpStatusCode.OK, firstRecovery.StatusCode);
            var previousEnrollment = await firstRecovery.Content.ReadFromJsonAsync<JsonElement>();
            var nextChallenge = await Login(client, "engineer", password);
            var nextToken = nextChallenge.GetProperty("challengeToken").GetString()!;
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/auth/mfa/complete",
                new { challengeToken = nextToken, code = original.ComputeTotp(DateTime.UtcNow.AddSeconds(30)) })).StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/auth/mfa/recover",
                new { challengeToken = nextToken, code = codes[0] })).StatusCode);
            var secondRecovery = await client.PostAsJsonAsync("/api/auth/mfa/recover",
                new { challengeToken = nextToken, code = codes[1] });
            Assert.Equal(HttpStatusCode.OK, secondRecovery.StatusCode);
            var replacement = await secondRecovery.Content.ReadFromJsonAsync<JsonElement>();
            var oldCode = new Totp(Base32Encoding.ToBytes(previousEnrollment.GetProperty("setupKey").GetString()!)).ComputeTotp();
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/auth/mfa/complete",
                new { challengeToken = previousEnrollment.GetProperty("challengeToken").GetString(), code = oldCode })).StatusCode);
            var replacementCode = new Totp(Base32Encoding.ToBytes(replacement.GetProperty("setupKey").GetString()!)).ComputeTotp();
            await Complete(client, replacement.GetProperty("challengeToken").GetString()!, replacementCode);
        }
        finally
        {
            await PostgreSqlProjectRepositoryTests.DropDatabaseSchemaAsync(adminConnectionString, schema);
        }
    }

    [PostgreSqlFact]
    public async Task ConcurrentChallengesCannotReuseAnAuthenticatorCode()
    {
        var (schema, connectionString, adminConnectionString) =
            await PostgreSqlProjectRepositoryTests.CreateDatabaseSchemaAsync();
        try
        {
            using var factory = new DatabaseFactory(connectionString);
            var password = $"Aa1!{Guid.NewGuid():N}";
            await CreateUser(factory, "engineer", password, "Engineer");
            using var client = factory.CreateClient();
            var initial = await Login(client, "engineer", password);
            var totp = new Totp(Base32Encoding.ToBytes(initial.GetProperty("setupKey").GetString()!));
            await Complete(client, initial.GetProperty("challengeToken").GetString()!, totp.ComputeTotp());
            var first = await Login(client, "engineer", password);
            var second = await Login(client, "engineer", password);
            var code = totp.ComputeTotp(DateTime.UtcNow.AddSeconds(30));
            var attempts = await Task.WhenAll(
                client.PostAsJsonAsync("/api/auth/mfa/complete", new { challengeToken = first.GetProperty("challengeToken").GetString(), code }),
                client.PostAsJsonAsync("/api/auth/mfa/complete", new { challengeToken = second.GetProperty("challengeToken").GetString(), code }));
            Assert.Single(attempts, response => response.StatusCode == HttpStatusCode.OK);
            Assert.Single(attempts, response => response.StatusCode == HttpStatusCode.Unauthorized);
        }
        finally
        {
            await PostgreSqlProjectRepositoryTests.DropDatabaseSchemaAsync(adminConnectionString, schema);
        }
    }

    [PostgreSqlFact]
    public async Task EnrollmentRollsBackWhenMfaAuditFails()
    {
        var (schema, connectionString, adminConnectionString) =
            await PostgreSqlProjectRepositoryTests.CreateDatabaseSchemaAsync();
        try
        {
            using var factory = new DatabaseFactory(connectionString);
            var password = $"Aa1!{Guid.NewGuid():N}";
            var userId = await CreateUser(factory, "engineer", password, "Engineer");
            using var client = factory.CreateClient();
            var initial = await Login(client, "engineer", password);
            var token = initial.GetProperty("challengeToken").GetString()!;
            var code = new Totp(Base32Encoding.ToBytes(initial.GetProperty("setupKey").GetString()!)).ComputeTotp();
            await using var connection = new NpgsqlConnection(connectionString);
            await connection.OpenAsync();
            await using var command = connection.CreateCommand();
            command.CommandText = """
                CREATE FUNCTION reject_test_mfa_audit() RETURNS trigger LANGUAGE plpgsql AS $$
                BEGIN RAISE EXCEPTION 'test audit failure'; END $$;
                CREATE TRIGGER reject_test_mfa_audit BEFORE INSERT ON mfa_audit_events
                FOR EACH ROW EXECUTE FUNCTION reject_test_mfa_audit();
                """;
            await command.ExecuteNonQueryAsync();
            Assert.Equal(HttpStatusCode.InternalServerError, (await client.PostAsJsonAsync("/api/auth/mfa/complete",
                new { challengeToken = token, code })).StatusCode);
            command.CommandText = """SELECT "TwoFactorEnabled" FROM "AspNetUsers" WHERE "Id" = @user""";
            command.Parameters.AddWithValue("user", userId);
            Assert.False((bool)(await command.ExecuteScalarAsync())!);
            command.CommandText = "DROP TRIGGER reject_test_mfa_audit ON mfa_audit_events";
            await command.ExecuteNonQueryAsync();
            await Complete(client, token, code);
        }
        finally
        {
            await PostgreSqlProjectRepositoryTests.DropDatabaseSchemaAsync(adminConnectionString, schema);
        }
    }

    [PostgreSqlFact]
    public async Task EnrollmentLoginAndLostDeviceRecoveryEnforceMfaAndPreserveAudit()
    {
        var (schema, connectionString, adminConnectionString) =
            await PostgreSqlProjectRepositoryTests.CreateDatabaseSchemaAsync();
        try
        {
            using var factory = new DatabaseFactory(connectionString);
            var password = $"Aa1!{Guid.NewGuid():N}";
            var userId = await CreateUser(factory, "engineer", password, "Engineer");
            using var client = factory.CreateClient();
            var initial = await Login(client, "engineer", password);
            Assert.Equal("mfa_enrollment_required", initial.GetProperty("status").GetString());
            Assert.False(initial.TryGetProperty("accessToken", out _));
            var token = initial.GetProperty("challengeToken").GetString()!;
            var originalSecret = Base32Encoding.ToBytes(initial.GetProperty("setupKey").GetString()!);
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/projects")).StatusCode);
            client.DefaultRequestHeaders.Authorization = null;
            var enrolled = await Complete(client, token, new Totp(originalSecret).ComputeTotp());
            var recoveryCodes = enrolled.GetProperty("recoveryCodes").EnumerateArray()
                .Select(item => item.GetString()!).ToArray();
            Assert.Equal(10, recoveryCodes.Distinct().Count());
            await using (var storage = new NpgsqlConnection(connectionString))
            {
                await storage.OpenAsync();
                await using var saved = storage.CreateCommand();
                saved.CommandText = """
                    SELECT count(*) FROM mfa_recovery_codes WHERE user_id = @user AND code_hash = @hash
                    """;
                saved.Parameters.AddWithValue("user", userId);
                saved.Parameters.AddWithValue("hash", SHA256.HashData(Convert.FromHexString(recoveryCodes[0])));
                Assert.Equal(1L, (long)(await saved.ExecuteScalarAsync())!);
            }
            var oldAccessToken = enrolled.GetProperty("accessToken").GetString()!;
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", oldAccessToken);
            Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/projects")).StatusCode);
            client.DefaultRequestHeaders.Authorization = null;

            var challenge = await Login(client, "engineer", password);
            Assert.Equal("mfa_required", challenge.GetProperty("status").GetString());
            var verificationToken = challenge.GetProperty("challengeToken").GetString()!;
            var replay = await client.PostAsJsonAsync("/api/auth/mfa/complete",
                new { challengeToken = verificationToken, code = new Totp(originalSecret).ComputeTotp() });
            Assert.Equal(HttpStatusCode.Unauthorized, replay.StatusCode);
            var futureCode = new Totp(originalSecret).ComputeTotp(DateTime.UtcNow.AddSeconds(30));
            var verified = await Complete(client, verificationToken, futureCode);
            Assert.False(string.IsNullOrEmpty(verified.GetProperty("accessToken").GetString()));

            var recoveryChallenge = await Login(client, "engineer", password);
            var recoveryToken = recoveryChallenge.GetProperty("challengeToken").GetString()!;
            var recovery = await client.PostAsJsonAsync("/api/auth/mfa/recover",
                new { challengeToken = recoveryToken, code = recoveryCodes[0] });
            Assert.Equal(HttpStatusCode.OK, recovery.StatusCode);
            var replacement = await recovery.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal("mfa_enrollment_required", replacement.GetProperty("status").GetString());
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/auth/mfa/recover",
                new { challengeToken = recoveryToken, code = recoveryCodes[0] })).StatusCode);
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", oldAccessToken);
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/projects")).StatusCode);
            client.DefaultRequestHeaders.Authorization = null;
            var replacementSecret = Base32Encoding.ToBytes(replacement.GetProperty("setupKey").GetString()!);
            var reenrolled = await Complete(client, replacement.GetProperty("challengeToken").GetString()!,
                new Totp(replacementSecret).ComputeTotp());
            Assert.Equal(10, reenrolled.GetProperty("recoveryCodes").GetArrayLength());

            await using var connection = new NpgsqlConnection(connectionString);
            await connection.OpenAsync();
            await using var command = connection.CreateCommand();
            command.CommandText = """
                SELECT encrypted_secret FROM mfa_user_state WHERE user_id = @user;
                """;
            command.Parameters.AddWithValue("user", userId);
            var encrypted = (byte[])(await command.ExecuteScalarAsync())!;
            Assert.NotEqual(replacementSecret, encrypted);
            command.CommandText = """
                SELECT count(*) FROM mfa_recovery_codes WHERE user_id = @user
                AND code_hash = @old_hash;
                """;
            command.Parameters.AddWithValue("old_hash", SHA256.HashData(Convert.FromHexString(recoveryCodes[0])));
            Assert.Equal(0L, (long)(await command.ExecuteScalarAsync())!);
            command.CommandText = """
                SELECT action, count(*) FROM mfa_audit_events WHERE user_id = @user GROUP BY action;
                """;
            var events = new Dictionary<string, long>();
            await using (var reader = await command.ExecuteReaderAsync())
                while (await reader.ReadAsync()) events[reader.GetString(0)] = reader.GetInt64(1);
            Assert.Equal(2, events["mfa_enrollment_completed"]);
            Assert.Equal(1, events["mfa_recovery_started"]);
            Assert.Equal(1, events["mfa_login_succeeded"]);
            Assert.Equal(1, events["mfa_verification_failed"]);
        }
        finally
        {
            await PostgreSqlProjectRepositoryTests.DropDatabaseSchemaAsync(adminConnectionString, schema);
        }
    }

    [PostgreSqlFact]
    public async Task EnrollmentFailuresLockTheAccountAndExpiredChallengesFail()
    {
        var (schema, connectionString, adminConnectionString) =
            await PostgreSqlProjectRepositoryTests.CreateDatabaseSchemaAsync();
        try
        {
            using var factory = new DatabaseFactory(connectionString);
            var password = $"Aa1!{Guid.NewGuid():N}";
            await CreateUser(factory, "admin", password, "Administrator");
            using var client = factory.CreateClient();
            var initial = await Login(client, "admin", password);
            var token = initial.GetProperty("challengeToken").GetString()!;
            for (var attempt = 0; attempt < 5; attempt++)
                Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/auth/mfa/complete",
                    new { challengeToken = token, code = "invalid" })).StatusCode);
            var validCode = new Totp(Base32Encoding.ToBytes(initial.GetProperty("setupKey").GetString()!)).ComputeTotp();
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/auth/mfa/complete",
                new { challengeToken = token, code = validCode })).StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/auth/login",
                new { userName = "admin", password })).StatusCode);

            await CreateUser(factory, "second", password, "Engineer");
            var second = await Login(client, "second", password);
            var expiredToken = second.GetProperty("challengeToken").GetString()!;
            await using var connection = new NpgsqlConnection(connectionString);
            await connection.OpenAsync();
            await using var command = connection.CreateCommand();
            command.CommandText = "UPDATE mfa_challenges SET expires_at = CURRENT_TIMESTAMP - interval '1 minute' WHERE token_hash = @hash";
            command.Parameters.AddWithValue("hash", SHA256.HashData(Convert.FromHexString(expiredToken)));
            await command.ExecuteNonQueryAsync();
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/auth/mfa/complete",
                new { challengeToken = expiredToken, code = new Totp(Base32Encoding.ToBytes(second.GetProperty("setupKey").GetString()!)).ComputeTotp() })).StatusCode);
            command.CommandText = """
                UPDATE mfa_user_state SET locked_until = CURRENT_TIMESTAMP - interval '1 minute'
                WHERE user_id = (SELECT "Id" FROM "AspNetUsers" WHERE "UserName" = 'admin')
                """;
            await command.ExecuteNonQueryAsync();
            using var afterLockoutFactory = new DatabaseFactory(connectionString);
            using var afterLockout = afterLockoutFactory.CreateClient();
            var freshCode = new Totp(Base32Encoding.ToBytes(initial.GetProperty("setupKey").GetString()!)).ComputeTotp();
            await Complete(afterLockout, token, freshCode);
        }
        finally
        {
            await PostgreSqlProjectRepositoryTests.DropDatabaseSchemaAsync(adminConnectionString, schema);
        }
    }

    [PostgreSqlFact]
    public async Task PasswordOnlySessionIsRejectedAfterPromotionToEngineer()
    {
        var (schema, connectionString, adminConnectionString) =
            await PostgreSqlProjectRepositoryTests.CreateDatabaseSchemaAsync();
        try
        {
            using var factory = new DatabaseFactory(connectionString);
            var password = $"Aa1!{Guid.NewGuid():N}";
            await CreateUser(factory, "viewer", password, "Viewer");
            using var client = factory.CreateClient();
            var login = await Login(client, "viewer", password);
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.GetProperty("accessToken").GetString());
            Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/projects")).StatusCode);
            await using var scope = factory.Services.CreateAsyncScope();
            var users = scope.ServiceProvider.GetRequiredService<UserManager<IdentityUser<Guid>>>();
            var user = (await users.FindByNameAsync("viewer"))!;
            Assert.True((await users.AddToRoleAsync(user, "Engineer")).Succeeded);
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/projects")).StatusCode);
        }
        finally
        {
            await PostgreSqlProjectRepositoryTests.DropDatabaseSchemaAsync(adminConnectionString, schema);
        }
    }

    private static async Task<Guid> CreateUser(DatabaseFactory factory, string name, string password, string role)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<IdentityUser<Guid>>>();
        var user = new IdentityUser<Guid> { UserName = name, LockoutEnabled = true };
        Assert.True((await users.CreateAsync(user, password)).Succeeded);
        Assert.True((await users.AddToRoleAsync(user, role)).Succeeded);
        return user.Id;
    }

    private static async Task<JsonElement> Login(HttpClient client, string userName, string password)
    {
        var response = await client.PostAsJsonAsync("/api/auth/login", new { userName, password });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.Content.ReadFromJsonAsync<JsonElement>();
    }

    private static async Task<JsonElement> Complete(HttpClient client, string challengeToken, string code)
    {
        var response = await client.PostAsJsonAsync("/api/auth/mfa/complete", new { challengeToken, code });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.Content.ReadFromJsonAsync<JsonElement>();
    }

    private sealed class DatabaseFactory(string connectionString) : SecurityTestHost
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            base.ConfigureWebHost(builder);
            builder.ConfigureAppConfiguration((_, configuration) => configuration.AddInMemoryCollection(
                new Dictionary<string, string?> { ["ConnectionStrings:DefaultConnection"] = connectionString }));
        }
    }
}
