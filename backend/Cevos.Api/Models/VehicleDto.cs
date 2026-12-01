using System.Text.Json;

namespace Cevos.Api.Models;

public class VehicleDto
{
    public int? Id { get; set; }
    public string CanonicalId { get; set; } = string.Empty;
    public string[] Aliases { get; set; } = [];
    public string Make { get; set; } = string.Empty;
    public string Model { get; set; } = string.Empty;
    public string? Trim { get; set; }
    public int Year { get; set; }
    public string? VehicleType { get; set; }
    public string? BodyStyle { get; set; }
    public string? DriveType { get; set; }
    public decimal? WheelbaseIn { get; set; }
    public decimal? LengthIn { get; set; }
    public decimal? WidthIn { get; set; }
    public decimal? HeightIn { get; set; }
    public int? CurbWeightLbs { get; set; }
    public int? GVWRLbs { get; set; }
    public int? FrontAxleRatingLbs { get; set; }
    public int? RearAxleRatingLbs { get; set; }
    public int? SeatingCapacity { get; set; }
    public int? DoorCount { get; set; }
    public decimal? CargoVolumeFt3 { get; set; }
    public int? Horsepower { get; set; }
    public int? TorqueLbFt { get; set; }
    public decimal? FuelTankGallons { get; set; }
    public int? RecommendedBatteryKWh { get; set; }
    public int? RecommendedMotorKW { get; set; }
    public int? EstimatedRangeMiles { get; set; }
    public int? ConfidenceScore { get; set; }
    public string? BatteryLocation { get; set; }
    public string? MotorLocation { get; set; }
    public string? ElectronicsLocation { get; set; }
    public string? ThermalSystemLocation { get; set; }
    public VehicleProvenanceDto IdentityProvenance { get; set; } = new();
    public Dictionary<string, VehicleSpecificationDto> Specifications { get; set; } = [];
    public Dictionary<string, VehicleSpecificationDto> PlannerHints { get; set; } = [];
    public string[] MigrationNotes { get; set; } = [];
    public string ImageUrl { get; set; } = string.Empty;
}

public class VehicleProvenanceDto
{
    public string ProvenanceStatus { get; set; } = "unknown";
    public string? SourceUrl { get; set; }
    public string? SourceDescription { get; set; }
    public string? RetrievedAt { get; set; }
    public string? Notes { get; set; }
}

public sealed class VehicleSpecificationDto : VehicleProvenanceDto
{
    public JsonElement Value { get; set; }
    public string? Unit { get; set; }
}
