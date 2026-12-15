using System.Text.Json;
using Cevos.Api.Models;
using Npgsql;
using NpgsqlTypes;

namespace Cevos.Api.Data;

public sealed class PostgreSqlProjectRepository(IConfiguration configuration) : IProjectRepository
{
    private const string ProjectColumns = """
        id, name, status, vehicle_id, battery_id, motor_id, range_miles, cost,
        battery_name, motor_name, power_kw, torque_nm, readiness_score,
        project_uid, revision, revision_id, project_data::text, created_at, updated_at, owner_user_id
        """;
    private readonly string _connectionString =
        configuration.GetConnectionString("DefaultConnection") ?? string.Empty;

    public async Task<IReadOnlyList<Project>> GetAllAsync(CancellationToken cancellationToken = default)
    {
        await using var connection = await OpenConnectionAsync(cancellationToken);
        await using var command = connection.CreateCommand();
        command.CommandText = $"""
            SELECT {ProjectColumns}
            FROM cevos_projects
            ORDER BY updated_at DESC, id;
            """;

        var projects = new List<Project>();
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        while (await reader.ReadAsync(cancellationToken))
        {
            projects.Add(MapProject(reader));
        }
        return projects;
    }

    public async Task<Project?> GetByIdAsync(int id, CancellationToken cancellationToken = default)
    {
        await using var connection = await OpenConnectionAsync(cancellationToken);
        var project = await GetByIdAsync(connection, id, cancellationToken);
        if (project is null) return null;

        project.VersionHistory = await GetVersionHistoryAsync(connection, id, cancellationToken);
        return project;
    }

    public async Task<Project> CreateAsync(Project project, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(project);
        await using var connection = await OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

        var now = DateTimeOffset.UtcNow;
        var created = CloneForSave(project);
        created.ProjectUid = string.IsNullOrWhiteSpace(created.ProjectUid)
            ? Guid.NewGuid().ToString()
            : created.ProjectUid;
        created.Revision = 1;
        created.RevisionId = string.IsNullOrWhiteSpace(created.RevisionId)
            ? Guid.NewGuid().ToString()
            : created.RevisionId;
        created.CreatedAt = now;
        created.UpdatedAt = now;
        created.VersionHistory = [];

        await using var command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandText = """
            INSERT INTO cevos_projects (
                name, status, vehicle_id, battery_id, motor_id, range_miles, cost,
                battery_name, motor_name, power_kw, torque_nm, readiness_score,
                project_uid, revision, revision_id, project_data, owner_user_id
            )
            VALUES (
                @name, @status, @vehicle_id, @battery_id, @motor_id, @range_miles, @cost,
                @battery_name, @motor_name, @power_kw, @torque_nm, @readiness_score,
                @project_uid, @revision, @revision_id, @project_data, @owner_user_id
            )
            RETURNING id;
            """;
        AddProjectParameters(command, created);
        Add(command, "owner_user_id", NpgsqlDbType.Uuid, project.Actor?.UserId);
        created.Id = Convert.ToInt32(await command.ExecuteScalarAsync(cancellationToken));

        var version = CreateVersion(created, 1, created.RevisionId, now, "Created project revision 1.");
        await InsertVersionAsync(connection, transaction, created.Id, version, cancellationToken);
        await PersistProjectChildrenAsync(connection, transaction, created, cancellationToken);
        await AuditSaveAsync(connection, transaction, created, project.Actor, null, cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return await GetByIdAsync(created.Id, cancellationToken)
            ?? throw new InvalidOperationException("The saved project could not be reloaded.");
    }

    public async Task<Project?> UpdateAsync(
        int id,
        Project project,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(project);
        await using var connection = await OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        var existing = await GetByIdAsync(connection, id, cancellationToken, transaction, forUpdate: true);
        if (existing is null)
        {
            await transaction.RollbackAsync(cancellationToken);
            return null;
        }
        if (project.Actor is { IsAdministrator: false } actor && existing.OwnerUserId != actor.UserId)
            throw new ProjectAccessDeniedException();
        if (project.ExpectedRevision is not int expectedRevision)
        {
            throw new ProjectRevisionConflictException(0, existing.Revision);
        }
        if (expectedRevision != existing.Revision)
        {
            throw new ProjectRevisionConflictException(expectedRevision, existing.Revision);
        }

        var now = DateTimeOffset.UtcNow;
        var updated = CloneForSave(project);
        updated.Id = id;
        updated.ProjectUid = existing.ProjectUid;
        updated.Revision = existing.Revision + 1;
        updated.RevisionId = Guid.NewGuid().ToString();
        updated.CreatedAt = existing.CreatedAt;
        updated.UpdatedAt = now;

        await using (var command = connection.CreateCommand())
        {
            command.Transaction = transaction;
            command.CommandText = """
                UPDATE cevos_projects
                SET name = @name,
                    status = @status,
                    vehicle_id = @vehicle_id,
                    battery_id = @battery_id,
                    motor_id = @motor_id,
                    range_miles = @range_miles,
                    cost = @cost,
                    battery_name = @battery_name,
                    motor_name = @motor_name,
                    power_kw = @power_kw,
                    torque_nm = @torque_nm,
                    readiness_score = @readiness_score,
                    project_uid = @project_uid,
                    revision = @revision,
                    revision_id = @revision_id,
                    project_data = @project_data,
                    updated_at = @updated_at
                WHERE id = @id;
                """;
            AddProjectParameters(command, updated);
            Add(command, "id", NpgsqlDbType.Integer, id);
            Add(command, "updated_at", NpgsqlDbType.TimestampTz, now);
            await command.ExecuteNonQueryAsync(cancellationToken);
        }

        var version = CreateVersion(
            updated,
            updated.Revision,
            updated.RevisionId,
            now,
            $"Saved project revision {updated.Revision}.");
        await InsertVersionAsync(connection, transaction, id, version, cancellationToken);
        await PersistProjectChildrenAsync(connection, transaction, updated, cancellationToken);
        await AuditSaveAsync(connection, transaction, updated, project.Actor, existing.ProjectDataJson, cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return await GetByIdAsync(id, cancellationToken)
            ?? throw new InvalidOperationException("The updated project could not be reloaded.");
    }

    public async Task<bool> DeleteAsync(int id, ProjectActor actor, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(actor);
        if (!actor.IsAdministrator) throw new ProjectAccessDeniedException();
        await using var connection = await OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        var existing = await GetByIdAsync(connection, id, cancellationToken, transaction, forUpdate: true);
        if (existing is null) return false;
        await InsertAuditAsync(connection, transaction, existing, actor, "project_deleted", null, cancellationToken);
        await using var command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandText = "DELETE FROM cevos_projects WHERE id = @id;";
        Add(command, "id", NpgsqlDbType.Integer, id);
        await command.ExecuteNonQueryAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return true;
    }

    public async Task<Project> ImportLegacyAsync(
        Project project,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(project);
        var imported = CloneForSave(project);
        imported.ProjectUid = string.IsNullOrWhiteSpace(imported.ProjectUid)
            ? Guid.NewGuid().ToString()
            : imported.ProjectUid;
        var versions = imported.VersionHistory.Count > 0
            ? imported.VersionHistory.OrderBy(version => version.Revision).ToList()
            : ReadLegacyVersions(imported.ProjectDataJson);
        var currentRevision = Math.Max(imported.Revision, versions.LastOrDefault()?.Revision ?? 0);
        if (currentRevision < 1) currentRevision = 1;
        var currentRevisionId = string.IsNullOrWhiteSpace(imported.RevisionId)
            ? versions.LastOrDefault()?.RevisionId
            : imported.RevisionId;
        if (string.IsNullOrWhiteSpace(currentRevisionId)) currentRevisionId = Guid.NewGuid().ToString();

        await using var connection = await OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        await using (var importLock = connection.CreateCommand())
        {
            importLock.Transaction = transaction;
            importLock.CommandText = "SELECT pg_advisory_xact_lock(hashtext(@project_uid));";
            Add(importLock, "project_uid", NpgsqlDbType.Text, imported.ProjectUid);
            await importLock.ExecuteNonQueryAsync(cancellationToken);
        }
        var existingId = await FindIdByProjectUidAsync(
            connection,
            transaction,
            imported.ProjectUid,
            cancellationToken);
        if (existingId is int id)
        {
            var existing = await GetByIdAsync(connection, id, cancellationToken, transaction, forUpdate: true)
                ?? throw new InvalidOperationException("The existing project could not be loaded.");
            if (project.Actor is { IsAdministrator: false } actor && existing.OwnerUserId != actor.UserId)
                throw new ProjectAccessDeniedException();
            await transaction.CommitAsync(cancellationToken);
            return await GetByIdAsync(id, cancellationToken)
                ?? throw new InvalidOperationException("The imported project could not be reloaded.");
        }

        var now = DateTimeOffset.UtcNow;
        imported.Revision = currentRevision;
        imported.RevisionId = currentRevisionId;
        imported.CreatedAt = imported.CreatedAt == default ? now : imported.CreatedAt;
        imported.UpdatedAt = imported.UpdatedAt == default ? now : imported.UpdatedAt;
        await using (var command = connection.CreateCommand())
        {
            command.Transaction = transaction;
            command.CommandText = """
                INSERT INTO cevos_projects (
                    name, status, vehicle_id, battery_id, motor_id, range_miles, cost,
                    battery_name, motor_name, power_kw, torque_nm, readiness_score,
                    project_uid, revision, revision_id, project_data, created_at, updated_at, owner_user_id
                )
                VALUES (
                    @name, @status, @vehicle_id, @battery_id, @motor_id, @range_miles, @cost,
                    @battery_name, @motor_name, @power_kw, @torque_nm, @readiness_score,
                    @project_uid, @revision, @revision_id, @project_data, @created_at, @updated_at, @owner_user_id
                )
                RETURNING id;
                """;
            AddProjectParameters(command, imported);
            Add(command, "created_at", NpgsqlDbType.TimestampTz, imported.CreatedAt);
            Add(command, "updated_at", NpgsqlDbType.TimestampTz, imported.UpdatedAt);
            Add(command, "owner_user_id", NpgsqlDbType.Uuid, project.Actor?.UserId);
            imported.Id = Convert.ToInt32(await command.ExecuteScalarAsync(cancellationToken));
        }

        foreach (var legacyVersion in versions)
        {
            await InsertVersionAsync(
                connection,
                transaction,
                imported.Id,
                legacyVersion,
                cancellationToken);
        }
        if (versions.Count == 0 || versions.All(version => version.Revision != currentRevision))
        {
            await InsertVersionAsync(
                connection,
                transaction,
                imported.Id,
                CreateVersion(
                    imported,
                    currentRevision,
                    currentRevisionId,
                    imported.UpdatedAt,
                    "Imported legacy project as a durable revision."),
                cancellationToken);
        }
        await PersistProjectChildrenAsync(connection, transaction, imported, cancellationToken);
        await AuditSaveAsync(connection, transaction, imported, project.Actor, null, cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return await GetByIdAsync(imported.Id, cancellationToken)
            ?? throw new InvalidOperationException("The imported project could not be reloaded.");
    }

    public async Task<bool> AssignOwnerAsync(
        int id, Guid ownerUserId, ProjectActor actor, string reason, CancellationToken cancellationToken = default)
    {
        if (!actor.IsAdministrator) throw new ProjectAccessDeniedException();
        if (string.IsNullOrWhiteSpace(reason) || reason.Trim().Length > 500)
            throw new ArgumentException("A transfer reason of up to 500 characters is required.", nameof(reason));
        await using var connection = await OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        var existing = await GetByIdAsync(connection, id, cancellationToken, transaction, forUpdate: true);
        if (existing is null) return false;
        await using (var command = connection.CreateCommand())
        {
            command.Transaction = transaction;
            command.CommandText = "UPDATE cevos_projects SET owner_user_id = @owner WHERE id = @id;";
            Add(command, "owner", NpgsqlDbType.Uuid, ownerUserId);
            Add(command, "id", NpgsqlDbType.Integer, id);
            await command.ExecuteNonQueryAsync(cancellationToken);
        }
        await using (var audit = connection.CreateCommand())
        {
            audit.Transaction = transaction;
            audit.CommandText = """
                INSERT INTO project_audit_events (
                    project_id, project_uid, actor_user_id, action, revision,
                    previous_owner_user_id, new_owner_user_id, transfer_reason
                ) VALUES (@id, @uid, @actor, 'owner_assigned', @revision, @previous, @new, @reason);
                """;
            Add(audit, "id", NpgsqlDbType.Integer, existing.Id);
            Add(audit, "uid", NpgsqlDbType.Text, existing.ProjectUid);
            Add(audit, "actor", NpgsqlDbType.Uuid, actor.UserId);
            Add(audit, "revision", NpgsqlDbType.Integer, existing.Revision);
            Add(audit, "previous", NpgsqlDbType.Uuid, existing.OwnerUserId);
            Add(audit, "new", NpgsqlDbType.Uuid, ownerUserId);
            Add(audit, "reason", NpgsqlDbType.Text, reason.Trim());
            await audit.ExecuteNonQueryAsync(cancellationToken);
        }
        await transaction.CommitAsync(cancellationToken);
        return true;
    }

    private static async Task AuditSaveAsync(
        NpgsqlConnection connection, NpgsqlTransaction transaction, Project project,
        ProjectActor? actor, string? oldData, CancellationToken cancellationToken)
    {
        if (actor is null) return;
        await InsertAuditAsync(connection, transaction, project, actor, "project_saved", null, cancellationToken);
        await InsertAuditAsync(connection, transaction, project, actor, "revision_created", null, cancellationToken);

        await using var command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandText = """
            WITH old_records AS (
              SELECT r->>'evidenceId' AS id, r AS data
              FROM jsonb_array_elements(COALESCE(@old::jsonb #> '{engineeringTraceability,records}', '[]'::jsonb)) r
            ), new_records AS (
              SELECT r->>'evidenceId' AS id, r AS data
              FROM jsonb_array_elements(COALESCE(@new::jsonb #> '{engineeringTraceability,records}', '[]'::jsonb)) r
            )
            INSERT INTO project_audit_events (project_id, project_uid, actor_user_id, action, revision, evidence_id)
            SELECT @id, @uid, @actor, 'evidence_changed', @revision, COALESCE(n.id, o.id)
            FROM old_records o FULL JOIN new_records n ON o.id = n.id
            WHERE o.data IS DISTINCT FROM n.data;
            """;
        Add(command, "old", NpgsqlDbType.Jsonb, oldData ?? "{}");
        Add(command, "new", NpgsqlDbType.Jsonb, project.ProjectDataJson);
        Add(command, "id", NpgsqlDbType.Integer, project.Id);
        Add(command, "uid", NpgsqlDbType.Text, project.ProjectUid);
        Add(command, "actor", NpgsqlDbType.Uuid, actor.UserId);
        Add(command, "revision", NpgsqlDbType.Integer, project.Revision);
        await command.ExecuteNonQueryAsync(cancellationToken);
    }

    private static async Task InsertAuditAsync(
        NpgsqlConnection connection, NpgsqlTransaction transaction, Project project,
        ProjectActor actor, string action, string? evidenceId, CancellationToken cancellationToken)
    {
        await using var command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandText = """
            INSERT INTO project_audit_events (project_id, project_uid, actor_user_id, action, revision, evidence_id)
            VALUES (@id, @uid, @actor, @action, @revision, @evidence_id);
            """;
        Add(command, "id", NpgsqlDbType.Integer, project.Id);
        Add(command, "uid", NpgsqlDbType.Text, project.ProjectUid);
        Add(command, "actor", NpgsqlDbType.Uuid, actor.UserId);
        Add(command, "action", NpgsqlDbType.Text, action);
        Add(command, "revision", NpgsqlDbType.Integer, project.Revision);
        Add(command, "evidence_id", NpgsqlDbType.Text, evidenceId);
        await command.ExecuteNonQueryAsync(cancellationToken);
    }

    private async Task<NpgsqlConnection> OpenConnectionAsync(CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(_connectionString))
        {
            throw new InvalidOperationException(
                "Project persistence requires ConnectionStrings:DefaultConnection to be configured.");
        }
        var connection = new NpgsqlConnection(_connectionString);
        await connection.OpenAsync(cancellationToken);
        return connection;
    }

    private static async Task<Project?> GetByIdAsync(
        NpgsqlConnection connection,
        int id,
        CancellationToken cancellationToken,
        NpgsqlTransaction? transaction = null,
        bool forUpdate = false)
    {
        await using var command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandText = $"""
            SELECT {ProjectColumns}
            FROM cevos_projects
            WHERE id = @id
            {(forUpdate ? "FOR UPDATE" : string.Empty)};
            """;
        Add(command, "id", NpgsqlDbType.Integer, id);
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        return await reader.ReadAsync(cancellationToken) ? MapProject(reader) : null;
    }

    private static async Task<List<ProjectVersion>> GetVersionHistoryAsync(
        NpgsqlConnection connection,
        int projectId,
        CancellationToken cancellationToken)
    {
        await using var command = connection.CreateCommand();
        command.CommandText = """
            SELECT revision, revision_id, saved_at, change_summary, changes::text, snapshot::text
            FROM project_versions
            WHERE project_id = @project_id
            ORDER BY revision;
            """;
        Add(command, "project_id", NpgsqlDbType.Integer, projectId);
        var versions = new List<ProjectVersion>();
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        while (await reader.ReadAsync(cancellationToken))
        {
            versions.Add(new ProjectVersion
            {
                Revision = reader.GetInt32(0),
                RevisionId = reader.GetString(1),
                SavedAt = reader.GetFieldValue<DateTimeOffset>(2),
                ChangeSummary = reader.GetString(3),
                ChangesJson = reader.GetString(4),
                SnapshotJson = reader.GetString(5)
            });
        }
        return versions;
    }

    private static async Task<int?> FindIdByProjectUidAsync(
        NpgsqlConnection connection,
        NpgsqlTransaction transaction,
        string projectUid,
        CancellationToken cancellationToken)
    {
        await using var command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandText = "SELECT id FROM cevos_projects WHERE project_uid = @project_uid;";
        Add(command, "project_uid", NpgsqlDbType.Text, projectUid);
        var result = await command.ExecuteScalarAsync(cancellationToken);
        return result is null or DBNull ? null : Convert.ToInt32(result);
    }

    private static async Task InsertVersionAsync(
        NpgsqlConnection connection,
        NpgsqlTransaction transaction,
        int projectId,
        ProjectVersion version,
        CancellationToken cancellationToken)
    {
        using var snapshot = JsonDocument.Parse(version.SnapshotJson);
        using var changes = JsonDocument.Parse(version.ChangesJson);
        await using var command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandText = """
            INSERT INTO project_versions (
                project_id, revision, revision_id, saved_at, change_summary, changes, snapshot
            )
            VALUES (
                @project_id, @revision, @revision_id, @saved_at, @change_summary, @changes, @snapshot
            );
            """;
        Add(command, "project_id", NpgsqlDbType.Integer, projectId);
        Add(command, "revision", NpgsqlDbType.Integer, version.Revision);
        Add(command, "revision_id", NpgsqlDbType.Text, version.RevisionId);
        Add(command, "saved_at", NpgsqlDbType.TimestampTz, version.SavedAt);
        Add(command, "change_summary", NpgsqlDbType.Text, version.ChangeSummary);
        Add(command, "changes", NpgsqlDbType.Jsonb, changes.RootElement.GetRawText());
        Add(command, "snapshot", NpgsqlDbType.Jsonb, snapshot.RootElement.GetRawText());
        await command.ExecuteNonQueryAsync(cancellationToken);

        await using var getId = connection.CreateCommand();
        getId.Transaction = transaction;
        getId.CommandText = """
            SELECT project_version_id
            FROM project_versions
            WHERE project_id = @project_id AND revision = @revision;
            """;
        Add(getId, "project_id", NpgsqlDbType.Integer, projectId);
        Add(getId, "revision", NpgsqlDbType.Integer, version.Revision);
        var versionId = Convert.ToInt64(await getId.ExecuteScalarAsync(cancellationToken));
        await PersistCompatibilityReviewAsync(
            connection,
            transaction,
            versionId,
            snapshot.RootElement,
            cancellationToken);
    }

    private static async Task PersistCompatibilityReviewAsync(
        NpgsqlConnection connection,
        NpgsqlTransaction transaction,
        long versionId,
        JsonElement snapshot,
        CancellationToken cancellationToken)
    {
        if (!TryGetObject(snapshot, "compatibilityCalculation", out var review)) return;
        await using var command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandText = """
            INSERT INTO compatibility_reviews (project_version_id, review_data)
            VALUES (@version_id, @review_data);
            """;
        Add(command, "version_id", NpgsqlDbType.Bigint, versionId);
        Add(command, "review_data", NpgsqlDbType.Jsonb, review.GetRawText());
        await command.ExecuteNonQueryAsync(cancellationToken);
    }

    private static async Task PersistProjectChildrenAsync(
        NpgsqlConnection connection,
        NpgsqlTransaction transaction,
        Project project,
        CancellationToken cancellationToken)
    {
        using var data = JsonDocument.Parse(project.ProjectDataJson);
        var root = data.RootElement;
        await using (var deleteEvidence = connection.CreateCommand())
        {
            deleteEvidence.Transaction = transaction;
            deleteEvidence.CommandText = "DELETE FROM engineering_traceability_records WHERE project_id = @project_id;";
            Add(deleteEvidence, "project_id", NpgsqlDbType.Integer, project.Id);
            await deleteEvidence.ExecuteNonQueryAsync(cancellationToken);
        }

        if (TryGetObject(root, "engineeringTraceability", out var traceability)
            && traceability.TryGetProperty("records", out var records)
            && records.ValueKind == JsonValueKind.Array)
        {
            foreach (var record in records.EnumerateArray())
            {
                var evidenceId = RequiredString(record, "evidenceId");
                var requirementId = RequiredString(record, "requirementId");
                var systemName = record.TryGetProperty("subject", out var subject)
                    ? RequiredString(subject, "system")
                    : throw new InvalidDataException("Evidence record subject.system is required.");
                var status = RequiredString(record, "verificationStatus");
                await using var insertEvidence = connection.CreateCommand();
                insertEvidence.Transaction = transaction;
                insertEvidence.CommandText = """
                    INSERT INTO engineering_traceability_records (
                        project_id, evidence_id, requirement_id, system_name,
                        verification_status, record_data, updated_revision
                    )
                    VALUES (@project_id, @evidence_id, @requirement_id, @system_name,
                        @verification_status, @record_data, @revision);
                    """;
                Add(insertEvidence, "project_id", NpgsqlDbType.Integer, project.Id);
                Add(insertEvidence, "evidence_id", NpgsqlDbType.Text, evidenceId);
                Add(insertEvidence, "requirement_id", NpgsqlDbType.Text, requirementId);
                Add(insertEvidence, "system_name", NpgsqlDbType.Text, systemName);
                Add(insertEvidence, "verification_status", NpgsqlDbType.Text, status);
                Add(insertEvidence, "record_data", NpgsqlDbType.Jsonb, record.GetRawText());
                Add(insertEvidence, "revision", NpgsqlDbType.Integer, project.Revision);
                await insertEvidence.ExecuteNonQueryAsync(cancellationToken);
            }
        }

        await using (var deleteCompletion = connection.CreateCommand())
        {
            deleteCompletion.Transaction = transaction;
            deleteCompletion.CommandText = "DELETE FROM engineering_completion_records WHERE project_id = @project_id;";
            Add(deleteCompletion, "project_id", NpgsqlDbType.Integer, project.Id);
            await deleteCompletion.ExecuteNonQueryAsync(cancellationToken);
        }

        if (TryGetObject(root, "engineeringCompletionRecords", out var completion))
        {
            foreach (var context in completion.EnumerateObject())
            {
                if (context.Value.ValueKind != JsonValueKind.Object) continue;
                foreach (var item in context.Value.EnumerateObject())
                {
                    if (item.Value.ValueKind != JsonValueKind.Object) continue;
                    await using var insertCompletion = connection.CreateCommand();
                    insertCompletion.Transaction = transaction;
                    insertCompletion.CommandText = """
                        INSERT INTO engineering_completion_records (
                            project_id, context_key, item_id, record_data, updated_revision
                        )
                        VALUES (@project_id, @context_key, @item_id, @record_data, @revision);
                        """;
                    Add(insertCompletion, "project_id", NpgsqlDbType.Integer, project.Id);
                    Add(insertCompletion, "context_key", NpgsqlDbType.Text, context.Name);
                    Add(insertCompletion, "item_id", NpgsqlDbType.Text, item.Name);
                    Add(insertCompletion, "record_data", NpgsqlDbType.Jsonb, item.Value.GetRawText());
                    Add(insertCompletion, "revision", NpgsqlDbType.Integer, project.Revision);
                    await insertCompletion.ExecuteNonQueryAsync(cancellationToken);
                }
            }
        }
    }

    private static Project MapProject(NpgsqlDataReader reader) => new()
    {
        Id = reader.GetInt32(0),
        Name = reader.GetString(1),
        Status = reader.GetString(2),
        VehicleId = reader.GetString(3),
        BatteryId = reader.GetString(4),
        MotorId = reader.GetString(5),
        Range = reader.IsDBNull(6) ? null : reader.GetInt32(6),
        Cost = reader.IsDBNull(7) ? null : reader.GetDecimal(7),
        Battery = reader.IsDBNull(8) ? null : reader.GetString(8),
        Motor = reader.IsDBNull(9) ? null : reader.GetString(9),
        Power = reader.IsDBNull(10) ? null : reader.GetInt32(10),
        Torque = reader.IsDBNull(11) ? null : reader.GetInt32(11),
        ReadinessScore = reader.IsDBNull(12) ? null : reader.GetInt32(12),
        ProjectUid = reader.GetString(13),
        Revision = reader.GetInt32(14),
        RevisionId = reader.GetString(15),
        ProjectDataJson = reader.GetString(16),
        CreatedAt = reader.GetFieldValue<DateTimeOffset>(17),
        UpdatedAt = reader.GetFieldValue<DateTimeOffset>(18),
        OwnerUserId = reader.IsDBNull(19) ? null : reader.GetGuid(19)
    };

    private static void AddProjectParameters(NpgsqlCommand command, Project project)
    {
        Add(command, "name", NpgsqlDbType.Varchar, project.Name);
        Add(command, "status", NpgsqlDbType.Varchar, project.Status);
        Add(command, "vehicle_id", NpgsqlDbType.Varchar, project.VehicleId);
        Add(command, "battery_id", NpgsqlDbType.Varchar, project.BatteryId);
        Add(command, "motor_id", NpgsqlDbType.Varchar, project.MotorId);
        Add(command, "range_miles", NpgsqlDbType.Integer, project.Range);
        Add(command, "cost", NpgsqlDbType.Numeric, project.Cost);
        Add(command, "battery_name", NpgsqlDbType.Varchar, project.Battery);
        Add(command, "motor_name", NpgsqlDbType.Varchar, project.Motor);
        Add(command, "power_kw", NpgsqlDbType.Integer, project.Power);
        Add(command, "torque_nm", NpgsqlDbType.Integer, project.Torque);
        Add(command, "readiness_score", NpgsqlDbType.Integer, project.ReadinessScore);
        Add(command, "project_uid", NpgsqlDbType.Text, project.ProjectUid);
        Add(command, "revision", NpgsqlDbType.Integer, project.Revision);
        Add(command, "revision_id", NpgsqlDbType.Text, project.RevisionId);
        Add(command, "project_data", NpgsqlDbType.Jsonb, project.ProjectDataJson);
    }

    private static void Add(NpgsqlCommand command, string name, NpgsqlDbType type, object? value)
    {
        command.Parameters.Add(new NpgsqlParameter(name, type)
        {
            Value = value ?? DBNull.Value
        });
    }

    private static Project CloneForSave(Project project) => new()
    {
        Name = project.Name,
        Status = project.Status,
        VehicleId = project.VehicleId,
        BatteryId = project.BatteryId,
        MotorId = project.MotorId,
        Range = project.Range,
        Cost = project.Cost,
        Battery = project.Battery,
        Motor = project.Motor,
        Power = project.Power,
        Torque = project.Torque,
        ReadinessScore = project.ReadinessScore,
        ProjectUid = project.ProjectUid,
        Revision = project.Revision,
        RevisionId = project.RevisionId,
        ProjectDataJson = project.ProjectDataJson,
        ExpectedRevision = project.ExpectedRevision,
        OwnerUserId = project.OwnerUserId,
        CreatedAt = project.CreatedAt,
        UpdatedAt = project.UpdatedAt,
        VersionHistory = project.VersionHistory.Select(version => new ProjectVersion
        {
            Revision = version.Revision,
            RevisionId = version.RevisionId,
            SavedAt = version.SavedAt,
            ChangeSummary = version.ChangeSummary,
            ChangesJson = version.ChangesJson,
            SnapshotJson = version.SnapshotJson
        }).ToList()
    };

    private static ProjectVersion CreateVersion(
        Project project,
        int revision,
        string revisionId,
        DateTimeOffset savedAt,
        string changeSummary) => new()
    {
        Revision = revision,
        RevisionId = revisionId,
        SavedAt = savedAt,
        ChangeSummary = changeSummary,
        SnapshotJson = project.ProjectDataJson
    };

    private static List<ProjectVersion> ReadLegacyVersions(string projectDataJson)
    {
        using var document = JsonDocument.Parse(projectDataJson);
        if (!TryGetArray(document.RootElement, "revisionHistory", out var history)) return [];
        var versions = new List<ProjectVersion>();
        foreach (var entry in history.EnumerateArray())
        {
            if (!entry.TryGetProperty("snapshot", out var snapshot)
                || snapshot.ValueKind != JsonValueKind.Object
                || !entry.TryGetProperty("revision", out var revision)
                || !revision.TryGetInt32(out var revisionNumber)
                || !entry.TryGetProperty("revisionId", out var revisionId)
                || revisionId.ValueKind != JsonValueKind.String
                || !entry.TryGetProperty("savedAt", out var savedAt)
                || !savedAt.TryGetDateTimeOffset(out var savedAtValue))
            {
                throw new InvalidDataException("Legacy project revision history contains a malformed entry.");
            }
            var changeSummary = entry.TryGetProperty("changeSummary", out var summary)
                && summary.ValueKind == JsonValueKind.String
                    ? summary.GetString() ?? string.Empty
                    : string.Empty;
            var changes = entry.TryGetProperty("changes", out var changeData)
                && changeData.ValueKind == JsonValueKind.Array
                    ? changeData.GetRawText()
                    : "[]";
            versions.Add(new ProjectVersion
            {
                Revision = revisionNumber,
                RevisionId = revisionId.GetString()!,
                SavedAt = savedAtValue,
                ChangeSummary = changeSummary,
                ChangesJson = changes,
                SnapshotJson = snapshot.GetRawText()
            });
        }
        if (versions.Select(version => version.Revision).Distinct().Count() != versions.Count)
        {
            throw new InvalidDataException("Legacy project revision history contains duplicate revisions.");
        }
        return versions;
    }

    private static bool TryGetObject(JsonElement element, string propertyName, out JsonElement value)
    {
        if (element.ValueKind == JsonValueKind.Object
            && element.TryGetProperty(propertyName, out value)
            && value.ValueKind == JsonValueKind.Object)
        {
            return true;
        }
        value = default;
        return false;
    }

    private static bool TryGetArray(JsonElement element, string propertyName, out JsonElement value)
    {
        if (element.ValueKind == JsonValueKind.Object
            && element.TryGetProperty(propertyName, out value)
            && value.ValueKind == JsonValueKind.Array)
        {
            return true;
        }
        value = default;
        return false;
    }

    private static string RequiredString(JsonElement element, string propertyName)
    {
        if (element.ValueKind == JsonValueKind.Object
            && element.TryGetProperty(propertyName, out var value)
            && value.ValueKind == JsonValueKind.String
            && !string.IsNullOrWhiteSpace(value.GetString()))
        {
            return value.GetString()!;
        }
        throw new InvalidDataException($"Project data field '{propertyName}' is required for persistence.");
    }
}
