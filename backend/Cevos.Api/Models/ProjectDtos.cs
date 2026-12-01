using System.ComponentModel.DataAnnotations;
using System.Text.Json;

namespace Cevos.Api.Models;

public sealed record ProjectUpsertRequest
{
    [Required, StringLength(120, MinimumLength = 1)]
    [RegularExpression(@".*\S.*", ErrorMessage = "Name cannot be blank.")]
    public string Name { get; init; } = string.Empty;

    [StringLength(40)]
    public string Status { get; init; } = "Draft";

    [Required, StringLength(80)]
    [RegularExpression(@".*\S.*", ErrorMessage = "VehicleId cannot be blank.")]
    public string VehicleId { get; init; } = string.Empty;

    [Required, StringLength(80)]
    [RegularExpression(@".*\S.*", ErrorMessage = "BatteryId cannot be blank.")]
    public string BatteryId { get; init; } = string.Empty;

    [Required, StringLength(80)]
    [RegularExpression(@".*\S.*", ErrorMessage = "MotorId cannot be blank.")]
    public string MotorId { get; init; } = string.Empty;

    [Range(0, 2000)]
    public int? Range { get; init; }

    [Range(typeof(decimal), "0", "10000000")]
    public decimal? Cost { get; init; }

    [StringLength(120)]
    public string? Battery { get; init; }

    [StringLength(120)]
    public string? Motor { get; init; }

    [Range(0, 5000)]
    public int? Power { get; init; }

    [Range(0, 20000)]
    public int? Torque { get; init; }

    [Range(0, 100)]
    public int? ReadinessScore { get; init; }

    [StringLength(120)]
    public string? ProjectUid { get; init; }

    [Range(1, int.MaxValue)]
    public int? Revision { get; init; }

    [StringLength(120)]
    public string? RevisionId { get; init; }

    [Range(1, int.MaxValue)]
    public int? ExpectedRevision { get; init; }

    [StringLength(120)]
    public string? LegacyProjectId { get; init; }

    public DateTimeOffset? CreatedAt { get; init; }

    public DateTimeOffset? UpdatedAt { get; init; }

    public JsonElement? ProjectData { get; init; }
}

public sealed record ProjectSummaryDto(
    int Id,
    string Name,
    string Status,
    string VehicleId,
    string BatteryId,
    string MotorId,
    int? Range,
    decimal? Cost,
    DateTimeOffset UpdatedAt,
    string ProjectUid,
    int Revision,
    Guid? OwnerUserId)
{
    public static ProjectSummaryDto From(Project project) => new(
        project.Id,
        project.Name,
        project.Status,
        project.VehicleId,
        project.BatteryId,
        project.MotorId,
        project.Range,
        project.Cost,
        project.UpdatedAt,
        project.ProjectUid,
        project.Revision,
        project.OwnerUserId);
}

public sealed record ProjectDetailDto(
    int Id,
    string Name,
    string Status,
    string VehicleId,
    string BatteryId,
    string MotorId,
    int? Range,
    decimal? Cost,
    string? Battery,
    string? Motor,
    int? Power,
    int? Torque,
    int? ReadinessScore,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt,
    string ProjectUid,
    int Revision,
    string RevisionId,
    JsonElement ProjectData,
    IReadOnlyList<ProjectVersionDto> RevisionHistory,
    Guid? OwnerUserId)
{
    public static ProjectDetailDto From(Project project) => new(
        project.Id,
        project.Name,
        project.Status,
        project.VehicleId,
        project.BatteryId,
        project.MotorId,
        project.Range,
        project.Cost,
        project.Battery,
        project.Motor,
        project.Power,
        project.Torque,
        project.ReadinessScore,
        project.CreatedAt,
        project.UpdatedAt,
        project.ProjectUid,
        project.Revision,
        project.RevisionId,
        JsonDocument.Parse(project.ProjectDataJson).RootElement.Clone(),
        project.VersionHistory.Select(ProjectVersionDto.From).ToArray(),
        project.OwnerUserId);
}

public sealed record ProjectVersionDto(
    int Revision,
    string RevisionId,
    DateTimeOffset SavedAt,
    string ChangeSummary,
    JsonElement Changes,
    JsonElement Snapshot)
{
    public static ProjectVersionDto From(ProjectVersion version) => new(
        version.Revision,
        version.RevisionId,
        version.SavedAt,
        version.ChangeSummary,
        JsonDocument.Parse(version.ChangesJson).RootElement.Clone(),
        JsonDocument.Parse(version.SnapshotJson).RootElement.Clone());
}