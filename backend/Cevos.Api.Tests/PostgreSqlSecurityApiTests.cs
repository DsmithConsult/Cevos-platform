using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Cevos.Api.Data;
using Cevos.Api.Models;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using OtpNet;
using Xunit;

namespace Cevos.Api.Tests;

public class PostgreSqlSecurityApiTests
{
    [PostgreSqlFact]
    public async Task ProvisioningRollsBackWhenSecurityAuditFails()
    {
        var (schema, connectionString, adminConnectionString) =
            await PostgreSqlProjectRepositoryTests.CreateDatabaseSchemaAsync();
        try
        {
            using var factory = new DatabaseFactory(connectionString);
            var password = $"Aa1!{Guid.NewGuid():N}";
            await CreateUser(factory, "admin", password, "Administrator");
            using var admin = await Login(factory, "admin", password);
            await using var connection = new NpgsqlConnection(connectionString);
            await connection.OpenAsync();
            await using var command = connection.CreateCommand();
            command.CommandText = """
                CREATE FUNCTION reject_test_provisioning_audit() RETURNS trigger LANGUAGE plpgsql AS $$
                BEGIN RAISE EXCEPTION 'test audit failure'; END $$;
                CREATE TRIGGER reject_test_provisioning_audit BEFORE INSERT ON security_audit_events
                FOR EACH ROW EXECUTE FUNCTION reject_test_provisioning_audit();
                """;
            await command.ExecuteNonQueryAsync();
            Assert.Equal(HttpStatusCode.InternalServerError, (await admin.PostAsJsonAsync("/api/admin/users",
                new { userName = "uncommitted-user", password, role = "Engineer" })).StatusCode);
            await using var scope = factory.Services.CreateAsyncScope();
            var users = scope.ServiceProvider.GetRequiredService<UserManager<IdentityUser<Guid>>>();
            Assert.Null(await users.FindByNameAsync("uncommitted-user"));
        }
        finally
        {
            await PostgreSqlProjectRepositoryTests.DropDatabaseSchemaAsync(adminConnectionString, schema);
        }
    }

    [PostgreSqlFact]
    public async Task OwnershipHistoryAndProvisioningAuditPersistAndRejectMutation()
    {
        var (schema, connectionString, adminConnectionString) =
            await PostgreSqlProjectRepositoryTests.CreateDatabaseSchemaAsync();
        try
        {
            using var factory = new DatabaseFactory(connectionString);
            var password = $"Aa1!{Guid.NewGuid():N}";
            var adminId = await CreateUser(factory, "admin", password, "Administrator");
            var engineerId = await CreateUser(factory, "engineer", password, "Engineer");
            var viewerId = await CreateUser(factory, "viewer", password, "Viewer");
            using var admin = await Login(factory, "admin", password);
            using var viewer = await Login(factory, "viewer", password);
            var repository = new Cevos.Api.Data.PostgreSqlProjectRepository(
                new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
                { ["ConnectionStrings:DefaultConnection"] = connectionString }).Build());
            var project = await repository.CreateAsync(new Project
            {
                Name = "Legacy", VehicleId = "vehicle", BatteryId = "battery",
                MotorId = "motor", ProjectDataJson = "{}"
            });
            Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync(
                $"/api/projects/{project.Id}/owner", new { userId = engineerId, reason = " " })).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await viewer.PutAsJsonAsync(
                $"/api/projects/{project.Id}/owner", new { userId = engineerId, reason = "Denied" })).StatusCode);
            Assert.Equal(HttpStatusCode.NoContent, (await admin.PutAsJsonAsync(
                $"/api/projects/{project.Id}/owner", new { userId = engineerId, reason = "Initial assignment" })).StatusCode);
            Assert.Equal(HttpStatusCode.NoContent, (await admin.PutAsJsonAsync(
                $"/api/projects/{project.Id}/owner", new { userId = viewerId, reason = "Transfer to viewer" })).StatusCode);
            await Assert.ThrowsAsync<PostgresException>(() => repository.AssignOwnerAsync(
                project.Id, engineerId, new Cevos.Api.Data.ProjectActor(Guid.NewGuid(), true), "Must roll back"));
            Assert.Equal(viewerId, (await repository.GetByIdAsync(project.Id))!.OwnerUserId);

            var provisioned = await admin.PostAsJsonAsync("/api/admin/users",
                new { userName = "new-viewer", password, role = "Viewer" });
            Assert.Equal(HttpStatusCode.Created, provisioned.StatusCode);
            var user = await provisioned.Content.ReadFromJsonAsync<JsonElement>();
            var newUserId = user.GetProperty("id").GetGuid();

            await using var connection = new NpgsqlConnection(connectionString);
            await connection.OpenAsync();
            await using var command = connection.CreateCommand();
            command.CommandText = """
                SELECT previous_owner_user_id, new_owner_user_id, actor_user_id, transfer_reason, occurred_at
                FROM project_audit_events WHERE action = 'owner_assigned' ORDER BY id;
                """;
            await using (var reader = await command.ExecuteReaderAsync())
            {
                Assert.True(await reader.ReadAsync());
                Assert.True(reader.IsDBNull(0));
                Assert.Equal(engineerId, reader.GetGuid(1));
                Assert.Equal(adminId, reader.GetGuid(2));
                Assert.Equal("Initial assignment", reader.GetString(3));
                var firstTime = reader.GetFieldValue<DateTime>(4);
                Assert.True(await reader.ReadAsync());
                Assert.Equal(engineerId, reader.GetGuid(0));
                Assert.Equal(viewerId, reader.GetGuid(1));
                Assert.Equal(adminId, reader.GetGuid(2));
                Assert.Equal("Transfer to viewer", reader.GetString(3));
                Assert.True(reader.GetFieldValue<DateTime>(4) >= firstTime);
                Assert.False(await reader.ReadAsync());
            }
            command.CommandText = """
                SELECT actor_user_id, target_user_id, assigned_role
                FROM security_audit_events WHERE action = 'user_provisioned';
                """;
            await using (var reader = await command.ExecuteReaderAsync())
            {
                Assert.True(await reader.ReadAsync());
                Assert.Equal(adminId, reader.GetGuid(0));
                Assert.Equal(newUserId, reader.GetGuid(1));
                Assert.Equal("Viewer", reader.GetString(2));
                Assert.False(await reader.ReadAsync());
            }
            foreach (var statement in new[]
            {
                "UPDATE project_audit_events SET transfer_reason = 'changed';",
                "DELETE FROM project_audit_events;",
                "TRUNCATE project_audit_events;",
                "DELETE FROM security_audit_events;"
            })
            {
                command.CommandText = statement;
                await Assert.ThrowsAsync<PostgresException>(() => command.ExecuteNonQueryAsync());
            }
            Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync($"/api/projects/{project.Id}")).StatusCode);
            command.CommandText = "SELECT COUNT(*) FROM project_audit_events WHERE action = 'owner_assigned';";
            Assert.Equal(2L, (long)(await command.ExecuteScalarAsync())!);
        }
        finally
        {
            await PostgreSqlProjectRepositoryTests.DropDatabaseSchemaAsync(adminConnectionString, schema);
        }
    }

    [PostgreSqlFact]
    public async Task DeletionIsAuditedAndRollsBackWhenDeletionFails()
    {
        var (schema, connectionString, adminConnectionString) =
            await PostgreSqlProjectRepositoryTests.CreateDatabaseSchemaAsync();
        try
        {
            using var factory = new DatabaseFactory(connectionString);
            var password = $"Aa1!{Guid.NewGuid():N}";
            var adminId = await CreateUser(factory, "admin", password, "Administrator");
            using var admin = await Login(factory, "admin", password);
            var request = new ProjectUpsertRequest
            {
                Name = "Delete audit", VehicleId = "vehicle", BatteryId = "battery",
                MotorId = "motor", ProjectUid = "delete-audit-project"
            };
            var created = (await (await admin.PostAsJsonAsync("/api/projects", request))
                .Content.ReadFromJsonAsync<ProjectDetailDto>())!;
            var repository = new Cevos.Api.Data.PostgreSqlProjectRepository(
                new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
                { ["ConnectionStrings:DefaultConnection"] = connectionString }).Build());

            await using var connection = new NpgsqlConnection(connectionString);
            await connection.OpenAsync();
            await using var command = connection.CreateCommand();
            command.CommandText = """
                CREATE FUNCTION reject_test_delete() RETURNS trigger LANGUAGE plpgsql AS $$
                BEGIN RAISE EXCEPTION 'test delete failure'; END $$;
                CREATE TRIGGER reject_test_delete BEFORE DELETE ON cevos_projects
                FOR EACH ROW EXECUTE FUNCTION reject_test_delete();
                """;
            await command.ExecuteNonQueryAsync();
            await Assert.ThrowsAsync<PostgresException>(() => repository.DeleteAsync(
                created.Id, new Cevos.Api.Data.ProjectActor(adminId, true)));
            Assert.NotNull(await repository.GetByIdAsync(created.Id));
            command.CommandText = "SELECT COUNT(*) FROM project_audit_events WHERE action = 'project_deleted';";
            Assert.Equal(0L, (long)(await command.ExecuteScalarAsync())!);

            command.CommandText = "DROP TRIGGER reject_test_delete ON cevos_projects;";
            await command.ExecuteNonQueryAsync();
            Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync($"/api/projects/{created.Id}")).StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, (await admin.DeleteAsync($"/api/projects/{created.Id}")).StatusCode);
            Assert.Null(await repository.GetByIdAsync(created.Id));
            command.CommandText = """
                SELECT project_id, project_uid, actor_user_id, revision
                FROM project_audit_events WHERE action = 'project_deleted';
                """;
            await using var reader = await command.ExecuteReaderAsync();
            Assert.True(await reader.ReadAsync());
            Assert.Equal(created.Id, reader.GetInt32(0));
            Assert.Equal("delete-audit-project", reader.GetString(1));
            Assert.Equal(adminId, reader.GetGuid(2));
            Assert.Equal(created.Revision, reader.GetInt32(3));
            Assert.False(await reader.ReadAsync());
        }
        finally
        {
            await PostgreSqlProjectRepositoryTests.DropDatabaseSchemaAsync(adminConnectionString, schema);
        }
    }

    [PostgreSqlFact]
    public async Task JwtRolesOwnershipAndAuditsAreEnforcedWithPersistentRevisions()
    {
        var (schema, connectionString, adminConnectionString) =
            await PostgreSqlProjectRepositoryTests.CreateDatabaseSchemaAsync();
        try
        {
            using var factory = new DatabaseFactory(connectionString);
            using var anonymous = factory.CreateClient();
            var password = $"Aa1!{Guid.NewGuid():N}";
            var engineerId = await CreateUser(factory, "owner", password, "Engineer");
            await CreateUser(factory, "other", password, "Engineer");
            await CreateUser(factory, "admin", password, "Administrator");
            var viewerId = await CreateUser(factory, "viewer", password, "Viewer");
            await CreateUser(factory, "installer", password, "Installer");
            await CreateUser(factory, "fleet", password, "FleetCustomer");
            using var owner = await Login(factory, "owner", password, engineerId);
            using var other = await Login(factory, "other", password);
            using var admin = await Login(factory, "admin", password);
            using var viewer = await Login(factory, "viewer", password);
            using var installer = await Login(factory, "installer", password);
            using var fleet = await Login(factory, "fleet", password);

            Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.GetAsync("/api/projects")).StatusCode);
            var data = JsonDocument.Parse("""
                {"engineeringTraceability":{"schemaVersion":1,"records":[
                {"evidenceId":"e1","requirementId":"vin","subject":{"system":"Vehicle"},
                "verificationStatus":"Unverified"}]},"engineeringCompletionRecords":{}}
                """).RootElement.Clone();
            var request = new ProjectUpsertRequest
            {
                Name = "Security test", VehicleId = "qx60", BatteryId = "95kwh",
                MotorId = "hyperdrive250", ProjectUid = "owner-project-uid", ProjectData = data
            };
            var createdResponse = await owner.PostAsJsonAsync("/api/projects", request);
            Assert.Equal(HttpStatusCode.Created, createdResponse.StatusCode);
            var project = (await createdResponse.Content.ReadFromJsonAsync<ProjectDetailDto>())!;
            Assert.Equal(HttpStatusCode.NotFound, (await other.GetAsync($"/api/projects/{project.Id}")).StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, (await other.PutAsJsonAsync($"/api/projects/{project.Id}", request with
            {
                ExpectedRevision = project.Revision
            })).StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, (await other.PostAsJsonAsync("/api/projects/import", request)).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await viewer.PostAsJsonAsync("/api/projects", request)).StatusCode);
            Assert.Equal(HttpStatusCode.Created, (await installer.PostAsJsonAsync("/api/projects",
                request with { ProjectUid = "installer-project" })).StatusCode);
            Assert.Equal(HttpStatusCode.Created, (await fleet.PostAsJsonAsync("/api/projects",
                request with { ProjectUid = "fleet-project" })).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await installer.DeleteAsync($"/api/projects/{project.Id}")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await fleet.DeleteAsync($"/api/projects/{project.Id}")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await owner.DeleteAsync($"/api/projects/{project.Id}")).StatusCode);
            Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync($"/api/projects/{project.Id}")).StatusCode);
            Assert.Empty((await other.GetFromJsonAsync<ProjectSummaryDto[]>("/api/projects"))!);
            Assert.Equal(HttpStatusCode.Forbidden, (await other.PostAsJsonAsync("/api/admin/users",
                new { userName = "new-user", password, role = "Viewer" })).StatusCode);
            Assert.Equal(HttpStatusCode.Created, (await admin.PostAsJsonAsync("/api/admin/users",
                new { userName = "new-user", password, role = "Viewer" })).StatusCode);

            var changedData = JsonDocument.Parse("""
                {"engineeringTraceability":{"schemaVersion":1,"records":[
                {"evidenceId":"e1","requirementId":"vin","subject":{"system":"Vehicle"},
                "verificationStatus":"Under Review"}]},"engineeringCompletionRecords":{}}
                """).RootElement.Clone();
            var updated = await owner.PutAsJsonAsync($"/api/projects/{project.Id}",
                request with { ExpectedRevision = 1, ProjectData = changedData });
            Assert.Equal(HttpStatusCode.OK, updated.StatusCode);
            var versioned = (await updated.Content.ReadFromJsonAsync<ProjectDetailDto>())!;
            Assert.Equal(2, versioned.RevisionHistory.Count);
            Assert.Equal(1, versioned.ProjectData.GetProperty("engineeringTraceability").GetProperty("records").GetArrayLength());
            Assert.Equal("Unverified", versioned.RevisionHistory[0].Snapshot
                .GetProperty("engineeringTraceability").GetProperty("records")[0]
                .GetProperty("verificationStatus").GetString());
            Assert.Equal("Under Review", versioned.RevisionHistory[1].Snapshot
                .GetProperty("engineeringTraceability").GetProperty("records")[0]
                .GetProperty("verificationStatus").GetString());

            await using var connection = new NpgsqlConnection(connectionString);
            await connection.OpenAsync();
            await using var command = connection.CreateCommand();
            command.CommandText = """
                SELECT action, COUNT(*) FROM project_audit_events WHERE actor_user_id = @actor GROUP BY action;
                """;
            command.Parameters.AddWithValue("actor", engineerId);
            var events = new Dictionary<string, long>();
            await using (var reader = await command.ExecuteReaderAsync())
                while (await reader.ReadAsync()) events[reader.GetString(0)] = reader.GetInt64(1);
            Assert.Equal(2, events["project_saved"]);
            Assert.Equal(2, events["revision_created"]);
            Assert.Equal(2, events["evidence_changed"]);

            var repository = new Cevos.Api.Data.PostgreSqlProjectRepository(
                new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
                { ["ConnectionStrings:DefaultConnection"] = connectionString }).Build());
            await Assert.ThrowsAsync<ProjectRevisionConflictException>(() => repository.UpdateAsync(project.Id, new Project
            {
                Name = "Invalid update", VehicleId = "qx60", BatteryId = "95kwh", MotorId = "hyperdrive250",
                Actor = new Cevos.Api.Data.ProjectActor(engineerId, false),
                ExpectedRevision = 0,
                ProjectDataJson = """
                    {"engineeringTraceability":{"records":[{"evidenceId":"e1","requirementId":"vin",
                    "subject":{"system":"Vehicle"},"verificationStatus":"Invalid"}]}}
                    """
            }));
            Assert.Equal(2, (await repository.GetByIdAsync(project.Id))!.Revision);

            Assert.Equal(HttpStatusCode.NoContent,
                (await admin.PutAsJsonAsync($"/api/projects/{project.Id}/owner", new { userId = viewerId, reason = "Viewer assignment" })).StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, (await owner.GetAsync($"/api/projects/{project.Id}")).StatusCode);
            Assert.Equal(HttpStatusCode.OK, (await viewer.GetAsync($"/api/projects/{project.Id}")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await viewer.PutAsJsonAsync($"/api/projects/{project.Id}", request)).StatusCode);

            var unowned = await repository.CreateAsync(new Project
                {
                    Name = "Existing project", VehicleId = "qx60", BatteryId = "95kwh",
                    MotorId = "hyperdrive250", ProjectDataJson = "{}"
                });
            Assert.Equal(HttpStatusCode.NotFound, (await other.GetAsync($"/api/projects/{unowned.Id}")).StatusCode);
            Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync($"/api/projects/{unowned.Id}")).StatusCode);
            Assert.Equal(HttpStatusCode.NoContent,
                (await admin.PutAsJsonAsync($"/api/projects/{unowned.Id}/owner", new { userId = engineerId, reason = "Assign legacy project" })).StatusCode);
            Assert.Equal(HttpStatusCode.OK, (await owner.GetAsync($"/api/projects/{unowned.Id}")).StatusCode);
            await using (var scope = factory.Services.CreateAsyncScope())
            {
                var users = scope.ServiceProvider.GetRequiredService<UserManager<IdentityUser<Guid>>>();
                var identity = await users.FindByIdAsync(engineerId.ToString());
                Assert.True((await users.UpdateSecurityStampAsync(identity!)).Succeeded);
            }
            Assert.Equal(HttpStatusCode.Unauthorized, (await owner.GetAsync("/api/projects")).StatusCode);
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

    private static async Task<HttpClient> Login(DatabaseFactory factory, string name, string password,
        Guid? expectedUserId = null)
    {
        var client = factory.CreateClient();
        var response = await client.PostAsJsonAsync("/api/auth/login", new { userName = name, password });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var result = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        if (result.RootElement.TryGetProperty("status", out var status)
            && status.GetString() == "mfa_enrollment_required")
        {
            var challengeToken = result.RootElement.GetProperty("challengeToken").GetString();
            var secret = Base32Encoding.ToBytes(result.RootElement.GetProperty("setupKey").GetString()!);
            result.Dispose();
            var completed = await client.PostAsJsonAsync("/api/auth/mfa/complete",
                new { challengeToken, code = new Totp(secret).ComputeTotp() });
            Assert.Equal(HttpStatusCode.OK, completed.StatusCode);
            result = JsonDocument.Parse(await completed.Content.ReadAsStringAsync());
        }
        using (result)
        {
        Assert.True(Guid.TryParse(result.RootElement.GetProperty("userId").GetString(), out var userId));
        if (expectedUserId.HasValue) Assert.Equal(expectedUserId.Value, userId);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue(
            "Bearer", result.RootElement.GetProperty("accessToken").GetString());
        }
        return client;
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
