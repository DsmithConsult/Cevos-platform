using System.Text.Json;
using Cevos.Api.Data;
using Cevos.Api.Models;
using Microsoft.Extensions.Configuration;
using Npgsql;
using Xunit;

namespace Cevos.Api.Tests;

public class PostgreSqlProjectRepositoryTests
{
    [PostgreSqlFact]
    public async Task AuditMigrationPreservesLegacyOwnershipEvents()
    {
        var (schema, connectionString, adminConnectionString) =
            await CreateDatabaseSchemaAsync(seedLegacyProject: true, seedLegacyAudit: true);
        try
        {
            await using var connection = new NpgsqlConnection(connectionString);
            await connection.OpenAsync();
            await using var command = connection.CreateCommand();
            command.CommandText = """
                SELECT count(*) FROM project_audit_events
                WHERE action = 'owner_assigned' AND new_owner_user_id IS NULL AND transfer_reason IS NULL;
                """;
            Assert.Equal(1L, (long)(await command.ExecuteScalarAsync())!);
            command.CommandText = """
                INSERT INTO project_audit_events (project_id, project_uid, actor_user_id, action)
                SELECT id, project_uid, '00000000-0000-0000-0000-000000000001', 'owner_assigned'
                FROM cevos_projects LIMIT 1;
                """;
            await Assert.ThrowsAsync<PostgresException>(() => command.ExecuteNonQueryAsync());
        }
        finally
        {
            await DropDatabaseSchemaAsync(adminConnectionString, schema);
        }
    }

    [PostgreSqlFact]
    public async Task MigrationBackfillsExistingProjectsAsTheirInitialVersion()
    {
        var (schema, connectionString, adminConnectionString) =
            await CreateDatabaseSchemaAsync(seedLegacyProject: true);
        try
        {
            var project = await CreateRepository(connectionString).GetByIdAsync(1);
            Assert.NotNull(project);
            Assert.False(string.IsNullOrWhiteSpace(project.ProjectUid));
            Assert.Equal(1, project.Revision);
            Assert.Contains("Legacy project", project.ProjectDataJson);
            Assert.Single(project.VersionHistory);
            Assert.Contains("Imported existing project", project.VersionHistory[0].ChangeSummary);
        }
        finally
        {
            await DropDatabaseSchemaAsync(adminConnectionString, schema);
        }
    }

    [PostgreSqlFact]
    public async Task ProjectStateEvidenceCompletionAndVersionsSurviveRepositoryRestart()
    {
        var (schema, connectionString, adminConnectionString) = await CreateDatabaseSchemaAsync();
        try
        {
            var repository = CreateRepository(connectionString);
            var created = await repository.CreateAsync(CreateProject("durable-project", CreateProjectData()));

            var restartedRepository = CreateRepository(connectionString);
            var loaded = await restartedRepository.GetByIdAsync(created.Id);

            Assert.NotNull(loaded);
            Assert.Equal(1, loaded.Revision);
            Assert.Equal("durable-project", loaded.ProjectUid);
            Assert.Single(loaded.VersionHistory);
            Assert.Contains("evidence-1", loaded.ProjectDataJson);
            Assert.Contains("engineeringCompletionRecords", loaded.ProjectDataJson);
            Assert.Equal(1, await CountAsync(connectionString, "engineering_traceability_records"));
            Assert.Equal(1, await CountAsync(connectionString, "engineering_completion_records"));
            Assert.Equal(1, await CountAsync(connectionString, "compatibility_reviews"));

            var updatedData = CreateProjectData("Updated evidence note");
            var updated = await restartedRepository.UpdateAsync(created.Id, new Project
            {
                Name = "Updated durable project",
                Status = "Draft",
                VehicleId = "qx60",
                BatteryId = "95kwh",
                MotorId = "hyperdrive250",
                ProjectUid = "durable-project",
                ExpectedRevision = 1,
                ProjectDataJson = updatedData
            });

            Assert.NotNull(updated);
            Assert.Equal(2, updated.Revision);
            Assert.Equal(2, updated.VersionHistory.Count);
            Assert.Contains("Updated evidence note", updated.ProjectDataJson);
            Assert.Equal(1, await CountAsync(connectionString, "engineering_traceability_records"));
            await Assert.ThrowsAsync<ProjectRevisionConflictException>(() =>
                restartedRepository.UpdateAsync(created.Id, new Project
                {
                    Name = "Stale update",
                    Status = "Draft",
                    VehicleId = "qx60",
                    BatteryId = "95kwh",
                    MotorId = "hyperdrive250",
                    ExpectedRevision = 1,
                    ProjectDataJson = updatedData
                }));

            var afterAnotherRestart = await CreateRepository(connectionString).GetByIdAsync(created.Id);
            Assert.NotNull(afterAnotherRestart);
            Assert.Equal(2, afterAnotherRestart.Revision);
            Assert.Equal(2, afterAnotherRestart.VersionHistory.Count);
            Assert.Contains("evidence-1", afterAnotherRestart.VersionHistory[0].SnapshotJson);
            Assert.Contains("Updated evidence note", afterAnotherRestart.VersionHistory[1].SnapshotJson);
        }
        finally
        {
            await DropDatabaseSchemaAsync(adminConnectionString, schema);
        }
    }

    [PostgreSqlFact]
    public async Task LegacyImportPreservesHistoryAndIsIdempotent()
    {
        var (schema, connectionString, adminConnectionString) = await CreateDatabaseSchemaAsync();
        try
        {
            var repository = CreateRepository(connectionString);
            var data = """
                {
                  "revisionHistory": [
                    {
                      "revision": 1,
                      "revisionId": "legacy-revision-1",
                      "savedAt": "2026-01-01T00:00:00Z",
                      "changeSummary": "Imported original",
                      "changes": [],
                      "snapshot": { "name": "Legacy original" }
                    },
                    {
                      "revision": 2,
                      "revisionId": "legacy-revision-2",
                      "savedAt": "2026-02-01T00:00:00Z",
                      "changeSummary": "Imported revision 2",
                      "changes": [],
                      "snapshot": { "name": "Legacy current" }
                    }
                  ]
                }
                """;
            var legacyProject = CreateProject("legacy-local-project", data);
            legacyProject.Revision = 2;
            legacyProject.RevisionId = "legacy-revision-2";
            legacyProject.CreatedAt = DateTimeOffset.Parse("2026-01-01T00:00:00Z");
            legacyProject.UpdatedAt = DateTimeOffset.Parse("2026-02-01T00:00:00Z");

            var imported = await repository.ImportLegacyAsync(legacyProject);
            var importedAgain = await repository.ImportLegacyAsync(legacyProject);

            Assert.Equal(imported.Id, importedAgain.Id);
            Assert.Equal(2, imported.Revision);
            Assert.Equal(2, importedAgain.VersionHistory.Count);
            Assert.Equal("Legacy original", JsonDocument.Parse(
                importedAgain.VersionHistory[0].SnapshotJson).RootElement.GetProperty("name").GetString());
            Assert.Equal("Legacy current", JsonDocument.Parse(
                importedAgain.VersionHistory[1].SnapshotJson).RootElement.GetProperty("name").GetString());
            Assert.Equal(1, await CountAsync(connectionString, "cevos_projects"));
        }
        finally
        {
            await DropDatabaseSchemaAsync(adminConnectionString, schema);
        }
    }

    private static Project CreateProject(string projectUid, string data) => new()
    {
        Name = "QX60 durable project",
        Status = "Draft",
        VehicleId = "qx60",
        BatteryId = "95kwh",
        MotorId = "hyperdrive250",
        ProjectUid = projectUid,
        ProjectDataJson = data
    };

    private static string CreateProjectData(string notes = "Original evidence note") => $$"""
        {
          "engineeringTraceability": {
            "schemaVersion": 1,
            "records": [{
              "evidenceId": "evidence-1",
              "requirementId": "vehicle-vin",
              "subject": { "system": "Vehicle" },
              "verificationStatus": "Unverified",
              "notes": "{{notes}}"
            }]
          },
          "engineeringCompletionRecords": {
            "qx60": { "gvwr": { "status": "user-provided" } }
          },
          "compatibilityCalculation": { "status": "preliminary" }
        }
        """;

    private static PostgreSqlProjectRepository CreateRepository(string connectionString)
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:DefaultConnection"] = connectionString
            })
            .Build();
        return new PostgreSqlProjectRepository(configuration);
    }

    internal static async Task<(string Schema, string ConnectionString, string AdminConnectionString)>
        CreateDatabaseSchemaAsync(bool seedLegacyProject = false, bool seedLegacyAudit = false)
    {
        var adminConnectionString = Environment.GetEnvironmentVariable("CEVOS_TEST_DATABASE")
            ?? throw new InvalidOperationException("CEVOS_TEST_DATABASE is required.");
        var schema = $"cevos_projects_{Guid.NewGuid():N}";
        await using var connection = new NpgsqlConnection(adminConnectionString);
        await connection.OpenAsync();
        await using var command = connection.CreateCommand();
        command.CommandText = $"CREATE SCHEMA \"{schema}\";";
        await command.ExecuteNonQueryAsync();

        var schemaConnectionString = new NpgsqlConnectionStringBuilder(adminConnectionString)
        {
            SearchPath = schema
        }.ConnectionString;
        await using var schemaConnection = new NpgsqlConnection(schemaConnectionString);
        await schemaConnection.OpenAsync();
        foreach (var migration in new[] { "001_CreateCevosProjects.sql", "003_AddDurableProjectPersistence.sql", "004_AddIdentityAndProjectSecurity.sql", "005_AddAuditHistory.sql", "006_AddMfa.sql" })
        {
            if (seedLegacyAudit && migration == "005_AddAuditHistory.sql")
            {
                await using var legacyAudit = schemaConnection.CreateCommand();
                legacyAudit.CommandText = """
                    INSERT INTO "AspNetUsers" (
                        "Id", "UserName", "NormalizedUserName", "EmailConfirmed", "PhoneNumberConfirmed",
                        "TwoFactorEnabled", "LockoutEnabled", "AccessFailedCount"
                    ) VALUES (
                        '00000000-0000-0000-0000-000000000001', 'legacy', 'LEGACY', false, false, false, true, 0
                    );
                    INSERT INTO project_audit_events (project_id, project_uid, actor_user_id, action)
                    SELECT id, project_uid, '00000000-0000-0000-0000-000000000001', 'owner_assigned'
                    FROM cevos_projects LIMIT 1;
                    """;
                await legacyAudit.ExecuteNonQueryAsync();
            }
            if (seedLegacyProject && migration == "003_AddDurableProjectPersistence.sql")
            {
                await using var legacyInsert = schemaConnection.CreateCommand();
                legacyInsert.CommandText = """
                    INSERT INTO cevos_projects (
                        name, status, vehicle_id, battery_id, motor_id
                    )
                    VALUES (
                        'Legacy project', 'Draft', 'qx60', '95kwh', 'hyperdrive250'
                    );
                    """;
                await legacyInsert.ExecuteNonQueryAsync();
            }
            await using var migrationCommand = schemaConnection.CreateCommand();
            migrationCommand.CommandText = File.ReadAllText(FindMigrationPath(migration));
            await migrationCommand.ExecuteNonQueryAsync();
        }
        return (schema, schemaConnectionString, adminConnectionString);
    }

    internal static async Task DropDatabaseSchemaAsync(string connectionString, string schema)
    {
        await using var connection = new NpgsqlConnection(connectionString);
        await connection.OpenAsync();
        await using var command = connection.CreateCommand();
        command.CommandText = $"DROP SCHEMA \"{schema}\" CASCADE;";
        await command.ExecuteNonQueryAsync();
    }

    private static async Task<long> CountAsync(string connectionString, string table)
    {
        await using var connection = new NpgsqlConnection(connectionString);
        await connection.OpenAsync();
        await using var command = connection.CreateCommand();
        command.CommandText = $"SELECT COUNT(*) FROM {table};";
        return (long)(await command.ExecuteScalarAsync())!;
    }

    private static string FindMigrationPath(string fileName)
    {
        for (var directory = new DirectoryInfo(AppContext.BaseDirectory);
             directory is not null;
             directory = directory.Parent)
        {
            var path = Path.Combine(
                directory.FullName,
                "backend",
                "Cevos.Api",
                "Migrations",
                fileName);
            if (File.Exists(path)) return path;
        }
        throw new FileNotFoundException($"Could not locate migration {fileName}.");
    }
}
