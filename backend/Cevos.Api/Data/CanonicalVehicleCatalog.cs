using System.Text.Json;
using Cevos.Api.Models;

namespace Cevos.Api.Data;

public static class CanonicalVehicleCatalog
{
    private static readonly JsonSerializerOptions SerializerOptions = new()
    {
        PropertyNameCaseInsensitive = true
    };

    public static List<VehicleDto> LoadVehicles(string? path = null)
    {
        path ??= Path.Combine(AppContext.BaseDirectory, "data", "vehicles.json");
        using var document = JsonDocument.Parse(File.ReadAllText(path));
        if (document.RootElement.ValueKind != JsonValueKind.Array)
        {
            throw new InvalidDataException("Canonical vehicle catalog must be a JSON array.");
        }

        return document.RootElement.EnumerateArray().Select(MapVehicle).ToList();
    }

    public static VehicleDto MapVehicle(JsonElement vehicle)
    {
        var specifications = MapSpecifications(vehicle.GetProperty("specifications"));
        var legacyApiId = vehicle.GetProperty("legacyApiId");
        return new VehicleDto
        {
            Id = legacyApiId.ValueKind == JsonValueKind.Null ? null : legacyApiId.GetInt32(),
            CanonicalId = vehicle.GetProperty("id").GetString() ?? string.Empty,
            Aliases = vehicle.GetProperty("aliases").EnumerateArray().Select(alias => alias.GetString() ?? string.Empty).ToArray(),
            Make = vehicle.GetProperty("make").GetString() ?? string.Empty,
            Model = vehicle.GetProperty("model").GetString() ?? string.Empty,
            Trim = GetNullableString(vehicle.GetProperty("trim")),
            Year = vehicle.GetProperty("year").GetInt32(),
            VehicleType = GetSpecificationString(specifications, "vehicleType"),
            BodyStyle = GetSpecificationString(specifications, "bodyStyle"),
            DriveType = GetSpecificationString(specifications, "drivetrain"),
            WheelbaseIn = GetSpecificationDecimal(specifications, "wheelbaseIn"),
            LengthIn = GetSpecificationDecimal(specifications, "lengthIn"),
            WidthIn = GetSpecificationDecimal(specifications, "widthIn"),
            HeightIn = GetSpecificationDecimal(specifications, "heightIn"),
            CurbWeightLbs = GetSpecificationInt(specifications, "curbWeightLbs"),
            GVWRLbs = GetSpecificationInt(specifications, "gvwrLbs"),
            FrontAxleRatingLbs = GetSpecificationInt(specifications, "frontAxleRatingLbs"),
            RearAxleRatingLbs = GetSpecificationInt(specifications, "rearAxleRatingLbs"),
            SeatingCapacity = GetSpecificationInt(specifications, "seatingCapacity"),
            DoorCount = GetSpecificationInt(specifications, "doorCount"),
            CargoVolumeFt3 = GetSpecificationDecimal(specifications, "cargoVolumeFt3"),
            Horsepower = GetSpecificationInt(specifications, "horsepower"),
            TorqueLbFt = GetSpecificationInt(specifications, "torqueLbFt"),
            FuelTankGallons = GetSpecificationDecimal(specifications, "fuelTankGallons"),
            RecommendedBatteryKWh = GetSpecificationInt(specifications, "recommendedBatteryKWh"),
            RecommendedMotorKW = GetSpecificationInt(specifications, "recommendedMotorKW"),
            EstimatedRangeMiles = GetSpecificationInt(specifications, "estimatedRangeMiles"),
            ConfidenceScore = GetSpecificationInt(specifications, "confidenceScore"),
            MotorLocation = GetSpecificationString(specifications, "motorLocation"),
            BatteryLocation = GetSpecificationString(specifications, "batteryLocation"),
            ElectronicsLocation = GetSpecificationString(specifications, "electronicsLocation"),
            ThermalSystemLocation = GetSpecificationString(specifications, "thermalSystemLocation"),
            IdentityProvenance = DeserializeIdentityProvenance(
                vehicle.GetProperty("identityProvenance")),
            Specifications = specifications,
            PlannerHints = MapSpecifications(vehicle.GetProperty("plannerHints")),
            MigrationNotes = vehicle.GetProperty("migrationNotes").EnumerateArray()
                .Select(note => note.GetString() ?? string.Empty)
                .ToArray(),
            ImageUrl = string.Empty
        };
    }

    public static Dictionary<string, VehicleSpecificationDto> MapSpecifications(JsonElement specifications)
    {
        var result = new Dictionary<string, VehicleSpecificationDto>(StringComparer.Ordinal);
        foreach (var specification in specifications.EnumerateObject())
        {
            result[specification.Name] = JsonSerializer.Deserialize<VehicleSpecificationDto>(
                specification.Value,
                SerializerOptions) ?? throw new InvalidDataException(
                    $"Specification '{specification.Name}' is not a valid record.");
        }
        return result;
    }

    public static VehicleProvenanceDto DeserializeIdentityProvenance(JsonElement provenance) =>
        JsonSerializer.Deserialize<VehicleProvenanceDto>(provenance, SerializerOptions)
        ?? new VehicleProvenanceDto();

    public static VehicleProvenanceDto DeserializeIdentityProvenance(string provenance) =>
        JsonSerializer.Deserialize<VehicleProvenanceDto>(provenance, SerializerOptions)
        ?? new VehicleProvenanceDto();

    private static string? GetSpecificationString(
        IReadOnlyDictionary<string, VehicleSpecificationDto> specifications,
        string key)
    {
        if (!specifications.TryGetValue(key, out var specification)
            || specification.Value.ValueKind == JsonValueKind.Null)
        {
            return null;
        }
        return specification.Value.GetString();
    }

    private static int? GetSpecificationInt(
        IReadOnlyDictionary<string, VehicleSpecificationDto> specifications,
        string key)
    {
        if (!specifications.TryGetValue(key, out var specification)
            || specification.Value.ValueKind == JsonValueKind.Null)
        {
            return null;
        }
        return specification.Value.GetInt32();
    }

    private static decimal? GetSpecificationDecimal(
        IReadOnlyDictionary<string, VehicleSpecificationDto> specifications,
        string key)
    {
        if (!specifications.TryGetValue(key, out var specification)
            || specification.Value.ValueKind == JsonValueKind.Null)
        {
            return null;
        }
        return specification.Value.GetDecimal();
    }

    private static string? GetNullableString(JsonElement element) =>
        element.ValueKind == JsonValueKind.Null ? null : element.GetString();
}
