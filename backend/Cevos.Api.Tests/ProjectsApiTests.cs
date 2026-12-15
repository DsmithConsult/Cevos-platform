using System.Net;
using System.Net.Http.Json;
using Cevos.Api.Data;
using Cevos.Api.Models;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.AspNetCore.Authentication;
using Xunit;

namespace Cevos.Api.Tests;

public class ProjectsApiTests
{
    [Fact]
    public async Task ProjectCrudEndpointsPersistProjects()
    {
        using var factory = new TestApiFactory();
        using var client = factory.CreateClient();

        var createResponse = await client.PostAsJsonAsync("/api/projects", CreateRequest());
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<ProjectDetailDto>();
        Assert.NotNull(created);
        Assert.True(created.Id > 0);

        var getResponse = await client.GetAsync($"/api/projects/{created.Id}");
        Assert.Equal(HttpStatusCode.OK, getResponse.StatusCode);
        var retrieved = await getResponse.Content.ReadFromJsonAsync<ProjectDetailDto>();
        Assert.Equal(created.Name, retrieved?.Name);

        var list = await client.GetFromJsonAsync<ProjectSummaryDto[]>("/api/projects");
        Assert.NotNull(list);
        Assert.Single(list);

        var updateResponse = await client.PutAsJsonAsync($"/api/projects/{created.Id}", CreateRequest("Updated build") with
        {
            ExpectedRevision = created.Revision
        });
        Assert.Equal(HttpStatusCode.OK, updateResponse.StatusCode);
        var updated = await updateResponse.Content.ReadFromJsonAsync<ProjectDetailDto>();
        Assert.Equal("Updated build", updated?.Name);
        Assert.Equal(created.CreatedAt, updated?.CreatedAt);

        var deleteResponse = await client.DeleteAsync($"/api/projects/{created.Id}");
        Assert.Equal(HttpStatusCode.NoContent, deleteResponse.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/projects/{created.Id}")).StatusCode);
    }

    [Fact]
    public async Task CreateRejectsInvalidProjectPayload()
    {
        using var factory = new TestApiFactory();
        using var client = factory.CreateClient();

        var response = await client.PostAsJsonAsync("/api/projects", CreateRequest(name: ""));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task CreateAndUpdateRejectWhitespaceIdentifiersAndOutOfRangeValues()
    {
        using var factory = new TestApiFactory();
        using var client = factory.CreateClient();

        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await client.PostAsJsonAsync("/api/projects", CreateRequest(name: "   "))).StatusCode);
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await client.PostAsJsonAsync("/api/projects", CreateRequest(vehicleId: " \t "))).StatusCode);
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await client.PostAsJsonAsync("/api/projects", CreateRequest(range: 2001))).StatusCode);
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await client.PutAsJsonAsync("/api/projects/1", CreateRequest(motorId: "  "))).StatusCode);
    }

    [Fact]
    public async Task GetUnknownProjectReturnsNotFound()
    {
        using var factory = new TestApiFactory();
        using var client = factory.CreateClient();

        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/projects/999")).StatusCode);
    }

    [Fact]
    public async Task ProjectPayloadAndRevisionHistoryRoundTripThroughTheApi()
    {
        using var factory = new TestApiFactory();
        using var client = factory.CreateClient();
        var data = JsonDocument.Parse("""
            {
              "engineeringTraceability": {
                "schemaVersion": 1,
                "records": [{
                  "evidenceId": "evidence-1",
                  "requirementId": "vehicle-vin",
                  "subject": { "system": "Vehicle" },
                  "verificationStatus": "Unverified"
                }]
              },
              "engineeringCompletionRecords": {
                "qx60": { "gvwr": { "status": "user-provided" } }
              }
            }
            """).RootElement;
        var request = CreateRequest() with
        {
            ProjectUid = "project-payload-test",
            ProjectData = data
        };

        var createdResponse = await client.PostAsJsonAsync("/api/projects", request);
        Assert.Equal(HttpStatusCode.Created, createdResponse.StatusCode);
        var created = await createdResponse.Content.ReadFromJsonAsync<ProjectDetailDto>();
        Assert.NotNull(created);
        Assert.Equal("project-payload-test", created.ProjectUid);
        Assert.Equal(1, created.Revision);
        Assert.Equal("evidence-1", created.ProjectData
            .GetProperty("engineeringTraceability")
            .GetProperty("records")[0]
            .GetProperty("evidenceId")
            .GetString());
        Assert.Single(created.RevisionHistory);

        var updatedRequest = CreateRequest("Updated build") with
        {
            ProjectUid = "project-payload-test",
            ExpectedRevision = 1,
            ProjectData = data
        };
        var updateResponse = await client.PutAsJsonAsync($"/api/projects/{created.Id}", updatedRequest);
        Assert.Equal(HttpStatusCode.OK, updateResponse.StatusCode);
        var updated = await updateResponse.Content.ReadFromJsonAsync<ProjectDetailDto>();
        Assert.Equal(2, updated?.Revision);
        Assert.Equal(2, updated?.RevisionHistory.Count);
        Assert.Equal(HttpStatusCode.Conflict, (await client.PutAsJsonAsync(
            $"/api/projects/{created.Id}",
            updatedRequest)).StatusCode);

        var versions = await client.GetFromJsonAsync<ProjectVersionDto[]>(
            $"/api/projects/{created.Id}/versions");
        Assert.NotNull(versions);
        Assert.Equal([1, 2], versions.Select(version => version.Revision));
    }

    [Fact]
    public async Task LegacyImportIsIdempotentByProjectUid()
    {
        using var factory = new TestApiFactory();
        using var client = factory.CreateClient();
        var request = CreateRequest() with
        {
            ProjectUid = "legacy-project-id",
            LegacyProjectId = "legacy-project-id",
            ProjectData = JsonDocument.Parse("""{"revisionHistory":[]}""").RootElement
        };

        var first = await client.PostAsJsonAsync("/api/projects/import", request);
        var second = await client.PostAsJsonAsync("/api/projects/import", request);

        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        Assert.Equal(HttpStatusCode.OK, second.StatusCode);
        var firstProject = await first.Content.ReadFromJsonAsync<ProjectDetailDto>();
        var secondProject = await second.Content.ReadFromJsonAsync<ProjectDetailDto>();
        Assert.Equal(firstProject?.Id, secondProject?.Id);
        Assert.Single(secondProject!.RevisionHistory);
    }

    [Fact]
    public async Task AnonymousViewersAndOtherOwnersCannotAccessProtectedOperations()
    {
        using var factory = new TestApiFactory();
        using var owner = factory.CreateClient();
        using var other = factory.CreateClient();
        using var anonymous = factory.CreateClient();
        anonymous.DefaultRequestHeaders.Remove("X-Test-User");
        anonymous.DefaultRequestHeaders.Remove("X-Test-Role");
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.GetAsync("/api/projects")).StatusCode);

        var created = await (await owner.PostAsJsonAsync("/api/projects", CreateRequest()))
            .Content.ReadFromJsonAsync<ProjectDetailDto>();
        Assert.NotNull(created);
        other.DefaultRequestHeaders.Remove("X-Test-User");
        other.DefaultRequestHeaders.Add("X-Test-User", "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb");
        other.DefaultRequestHeaders.Remove("X-Test-Role");
        other.DefaultRequestHeaders.Add("X-Test-Role", "Engineer");
        Assert.Empty((await other.GetFromJsonAsync<ProjectSummaryDto[]>("/api/projects"))!);
        Assert.Equal(HttpStatusCode.NotFound, (await other.GetAsync($"/api/projects/{created.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await other.GetAsync($"/api/projects/{created.Id}/versions")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await other.PutAsJsonAsync($"/api/projects/{created.Id}", CreateRequest() with
        {
            ExpectedRevision = created.Revision
        })).StatusCode);

        owner.DefaultRequestHeaders.Remove("X-Test-Role");
        owner.DefaultRequestHeaders.Add("X-Test-Role", "Viewer");
        Assert.Equal(HttpStatusCode.OK, (await owner.GetAsync($"/api/projects/{created.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await owner.PostAsJsonAsync("/api/projects", CreateRequest())).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await owner.PutAsJsonAsync($"/api/projects/{created.Id}", CreateRequest() with
        {
            ExpectedRevision = created.Revision
        })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await owner.DeleteAsync($"/api/projects/{created.Id}")).StatusCode);
    }

    private static ProjectUpsertRequest CreateRequest(
        string name = "QX60 conversion",
        string vehicleId = "qx60",
        string motorId = "hyperdrive250",
        int? range = 285) => new()
    {
        Name = name,
        Status = "Draft",
        VehicleId = vehicleId,
        BatteryId = "95kwh",
        MotorId = motorId,
        Range = range,
        Cost = 16300m,
        Battery = "95 kWh NMC Pack",
        Motor = "Phoenix HyperDrive 250",
        Power = 250,
        Torque = 450,
        ReadinessScore = 85
    };

    private sealed class TestApiFactory : SecurityTestHost
    {
        public new HttpClient CreateClient()
        {
            var client = base.CreateClient();
            client.DefaultRequestHeaders.Add("X-Test-User", "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
            client.DefaultRequestHeaders.Add("X-Test-Role", "Administrator");
            return client;
        }

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            base.ConfigureWebHost(builder);
            builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<IProjectRepository>();
                services.AddSingleton<IProjectRepository, InMemoryProjectRepository>();
                services.AddAuthentication(options =>
                {
                    options.DefaultAuthenticateScheme = "Test";
                    options.DefaultChallengeScheme = "Test";
                    options.DefaultForbidScheme = "Test";
                }).AddScheme<AuthenticationSchemeOptions, TestAuthenticationHandler>("Test", _ => { });
            });
        }
    }
}