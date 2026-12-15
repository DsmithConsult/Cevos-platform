using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using System.Security.Claims;
using Cevos.Api.Data;
using Cevos.Api.Models;
using Microsoft.AspNetCore.Identity;

namespace Cevos.Api.Endpoints;

public static class ProjectEndpoints
{
    public static IEndpointRouteBuilder MapProjectEndpoints(this IEndpointRouteBuilder endpoints)
    {
        var group = endpoints.MapGroup("/api/projects").WithTags("Projects")
            .RequireAuthorization(policy => policy.RequireRole(IdentityEndpoints.Roles));

        group.MapGet("", async (ClaimsPrincipal user, IProjectRepository repository, CancellationToken cancellationToken) =>
        {
            var projects = await repository.GetAllAsync(cancellationToken);
            var actor = Actor(user);
            return Results.Ok(projects.Where(project => CanRead(actor, project)).Select(ProjectSummaryDto.From));
        });

        group.MapGet("/{id:int}", async (int id, ClaimsPrincipal user, IProjectRepository repository, CancellationToken cancellationToken) =>
        {
            var project = await repository.GetByIdAsync(id, cancellationToken);
            return project is null || !CanRead(Actor(user), project)
                ? Results.NotFound()
                : Results.Ok(ProjectDetailDto.From(project));
        });

        group.MapGet("/{id:int}/versions", async (
            int id,
            ClaimsPrincipal user,
            IProjectRepository repository,
            CancellationToken cancellationToken) =>
        {
            var project = await repository.GetByIdAsync(id, cancellationToken);
            return project is null || !CanRead(Actor(user), project)
                ? Results.NotFound()
                : Results.Ok(project.VersionHistory.Select(ProjectVersionDto.From));
        });

        group.MapPost("", async (ProjectUpsertRequest request, ClaimsPrincipal user, IProjectRepository repository, CancellationToken cancellationToken) =>
        {
            var validationErrors = Validate(request);
            if (validationErrors.Count > 0)
            {
                return Results.ValidationProblem(validationErrors);
            }

            var draft = ToProject(request);
            draft.Actor = Actor(user);
            var project = await repository.CreateAsync(draft, cancellationToken);
            return Results.Created($"/api/projects/{project.Id}", ProjectDetailDto.From(project));
        }).RequireAuthorization(policy => policy.RequireRole("Administrator", "Engineer", "Installer", "FleetCustomer"));

        group.MapPost("/import", async (
            ProjectUpsertRequest request,
            ClaimsPrincipal user,
            IProjectRepository repository,
            CancellationToken cancellationToken) =>
        {
            var validationErrors = Validate(request);
            if (validationErrors.Count > 0) return Results.ValidationProblem(validationErrors);

            try
            {
                var draft = ToProject(request);
                draft.Actor = Actor(user);
                var project = await repository.ImportLegacyAsync(draft, cancellationToken);
                return Results.Ok(ProjectDetailDto.From(project));
            }
            catch (ProjectAccessDeniedException) { return Results.NotFound(); }
        }).RequireAuthorization(policy => policy.RequireRole("Administrator", "Engineer", "Installer", "FleetCustomer"));

        group.MapPut("/{id:int}", async (int id, ProjectUpsertRequest request, ClaimsPrincipal user, IProjectRepository repository, CancellationToken cancellationToken) =>
        {
            var validationErrors = Validate(request);
            if (validationErrors.Count > 0)
            {
                return Results.ValidationProblem(validationErrors);
            }
            if (request.ExpectedRevision is null)
            {
                return Results.ValidationProblem(new Dictionary<string, string[]>
                {
                    [nameof(request.ExpectedRevision)] = ["ExpectedRevision is required for project updates."]
                });
            }

            try
            {
                var draft = ToProject(request);
                draft.Actor = Actor(user);
                var project = await repository.UpdateAsync(id, draft, cancellationToken);
                return project is null
                    ? Results.NotFound()
                    : Results.Ok(ProjectDetailDto.From(project));
            }
            catch (ProjectRevisionConflictException exception)
            {
                return Results.Conflict(new { error = exception.Message });
            }
            catch (ProjectAccessDeniedException) { return Results.NotFound(); }
        }).RequireAuthorization(policy => policy.RequireRole("Administrator", "Engineer", "Installer", "FleetCustomer"));

        group.MapDelete("/{id:int}", async (int id, ClaimsPrincipal user, IProjectRepository repository, CancellationToken cancellationToken) =>
        {
            var deleted = await repository.DeleteAsync(id, Actor(user), cancellationToken);
            return deleted ? Results.NoContent() : Results.NotFound();
        }).RequireAuthorization(policy => policy.RequireRole("Administrator"));

        group.MapPut("/{id:int}/owner", async (
            int id, AssignOwnerRequest request, ClaimsPrincipal user,
            UserManager<IdentityUser<Guid>> users, IProjectRepository repository, CancellationToken cancellationToken) =>
        {
            if (string.IsNullOrWhiteSpace(request.Reason) || request.Reason.Trim().Length > 500)
                return Results.BadRequest(new { error = "A transfer reason of up to 500 characters is required." });
            if (await users.FindByIdAsync(request.UserId.ToString()) is null)
                return Results.BadRequest(new { error = "Owner user does not exist." });
            return await repository.AssignOwnerAsync(id, request.UserId, Actor(user), request.Reason, cancellationToken)
                ? Results.NoContent() : Results.NotFound();
        }).RequireAuthorization(policy => policy.RequireRole("Administrator"));

        return endpoints;
    }

    private sealed record AssignOwnerRequest(Guid UserId, string Reason);
    private static ProjectActor Actor(ClaimsPrincipal user) =>
        new(Guid.Parse(user.FindFirstValue(ClaimTypes.NameIdentifier)!), user.IsInRole("Administrator"));
    private static bool CanRead(ProjectActor actor, Project project) =>
        actor.IsAdministrator || project.OwnerUserId == actor.UserId;

    private static Project ToProject(ProjectUpsertRequest request) => new()
    {
        Name = request.Name.Trim(),
        Status = string.IsNullOrWhiteSpace(request.Status) ? "Draft" : request.Status.Trim(),
        VehicleId = request.VehicleId.Trim(),
        BatteryId = request.BatteryId.Trim(),
        MotorId = request.MotorId.Trim(),
        Range = request.Range,
        Cost = request.Cost,
        Battery = request.Battery?.Trim(),
        Motor = request.Motor?.Trim(),
        Power = request.Power,
        Torque = request.Torque,
        ReadinessScore = request.ReadinessScore,
        ProjectUid = request.ProjectUid?.Trim()
            ?? request.LegacyProjectId?.Trim()
            ?? string.Empty,
        Revision = request.Revision ?? 0,
        RevisionId = request.RevisionId?.Trim() ?? string.Empty,
        ExpectedRevision = request.ExpectedRevision,
        CreatedAt = request.CreatedAt ?? default,
        UpdatedAt = request.UpdatedAt ?? default,
        ProjectDataJson = request.ProjectData is { ValueKind: JsonValueKind.Object } data
            ? data.GetRawText()
            : JsonSerializer.Serialize(new
            {
                name = request.Name.Trim(),
                status = request.Status,
                vehicleId = request.VehicleId.Trim(),
                batteryId = request.BatteryId.Trim(),
                motorId = request.MotorId.Trim(),
                range = request.Range,
                cost = request.Cost,
                battery = request.Battery,
                motor = request.Motor,
                power = request.Power,
                torque = request.Torque,
                readinessScore = request.ReadinessScore
            })
    };

    private static Dictionary<string, string[]> Validate(ProjectUpsertRequest request)
    {
        var validationResults = new List<ValidationResult>();
        var context = new ValidationContext(request);
        Validator.TryValidateObject(request, context, validationResults, validateAllProperties: true);

        if (request.ProjectData is { } projectData && projectData.ValueKind != JsonValueKind.Object)
        {
            validationResults.Add(new ValidationResult(
                "ProjectData must be a JSON object.",
                [nameof(request.ProjectData)]));
        }

        return validationResults
            .SelectMany(result => result.MemberNames.DefaultIfEmpty(string.Empty), (result, member) => new
            {
                Member = member,
                Error = result.ErrorMessage ?? "The supplied value is invalid."
            })
            .GroupBy(item => item.Member)
            .ToDictionary(group => group.Key, group => group.Select(item => item.Error).ToArray());
    }
}