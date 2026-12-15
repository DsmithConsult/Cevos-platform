using System.Text.Json;
using Cevos.Api.Models;
using Npgsql;

namespace Cevos.Api.Data;

public sealed class CatalogDatabaseStore
{
    private const string VehicleColumns = """
        vehicle_id, canonical_id, aliases, make, model, trim, year, vehicle_type,
        body_style, drive_type, wheelbase_in, length_in, width_in, height_in,
        curb_weight_lbs, gvwr_lbs, front_axle_rating_lbs, rear_axle_rating_lbs,
        seating_capacity, door_count, cargo_volume_ft3, horsepower, torque_lb_ft,
        fuel_tank_gallons, recommended_battery_kwh, recommended_motor_kw,
        estimated_range_miles, confidence_score, battery_location, motor_location,
        electronics_location, thermal_system_location, identity_provenance,
        specifications, planner_hints, migration_notes
        """;

    private readonly string _connectionString;
    private readonly CatalogDataStore _fallback;
    private readonly ILogger<CatalogDatabaseStore> _logger;
    private readonly SemaphoreSlim _initializationLock = new(1, 1);
    private bool _isInitialized;
    private bool _isAvailable;

    public CatalogDatabaseStore(
        IConfiguration configuration,
        CatalogDataStore fallback,
        ILogger<CatalogDatabaseStore> logger)
    {
        _connectionString = configuration.GetConnectionString("DefaultConnection") ?? string.Empty;
        _fallback = fallback;
        _logger = logger;
    }

    public async Task<List<VehicleDto>> GetVehiclesAsync(
        string? search,
        string? vehicleType,
        int page,
        int pageSize)
    {
        if (!await EnsureDatabaseAsync())
        {
            return await _fallback.GetVehiclesAsync(search, vehicleType, page, pageSize);
        }

        await using var connection = await OpenConnectionAsync();
        await using var command = connection.CreateCommand();
        command.CommandText = $"""
            SELECT {VehicleColumns}
            FROM canonical_vehicle_compatibility
            WHERE (@search = ''
                OR make ILIKE '%' || @search || '%'
                OR model ILIKE '%' || @search || '%'
                OR canonical_id ILIKE '%' || @search || '%'
                OR EXISTS (
                    SELECT 1 FROM unnest(aliases) AS alias(value)
                    WHERE alias.value ILIKE '%' || @search || '%'
                )
                OR CAST(year AS TEXT) LIKE '%' || @search || '%')
              AND (@vehicle_type = '' OR vehicle_type ILIKE @vehicle_type)
            ORDER BY make, model, year, trim
            OFFSET @offset ROWS FETCH NEXT @page_size ROWS ONLY;
            """;
        command.Parameters.AddWithValue("search", search?.Trim() ?? string.Empty);
        command.Parameters.AddWithValue("vehicle_type", vehicleType?.Trim() ?? string.Empty);
        command.Parameters.AddWithValue("offset", (long)(Math.Max(1, page) - 1) * Math.Clamp(pageSize, 1, 100));
        command.Parameters.AddWithValue("page_size", Math.Clamp(pageSize, 1, 100));

        var vehicles = new List<VehicleDto>();
        await using var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            vehicles.Add(MapVehicle(reader));
        }
        return vehicles;
    }

    public async Task<VehicleDto?> GetVehicleByIdAsync(int id)
    {
        if (!await EnsureDatabaseAsync())
        {
            return await _fallback.GetVehicleByIdAsync(id);
        }

        await using var connection = await OpenConnectionAsync();
        await using var command = connection.CreateCommand();
        command.CommandText = $"""
            SELECT {VehicleColumns}
            FROM canonical_vehicle_compatibility
            WHERE vehicle_id = @id;
            """;
        command.Parameters.AddWithValue("id", id);
        await using var reader = await command.ExecuteReaderAsync();
        return await reader.ReadAsync() ? MapVehicle(reader) : null;
    }

    public async Task<VehicleDto?> GetVehicleByCanonicalIdAsync(string id)
    {
        if (!await EnsureDatabaseAsync())
        {
            return await _fallback.GetVehicleByCanonicalIdAsync(id);
        }

        await using var connection = await OpenConnectionAsync();
        await using var command = connection.CreateCommand();
        command.CommandText = $"""
            SELECT {VehicleColumns}
            FROM canonical_vehicle_compatibility
            WHERE lower(canonical_id) = lower(@id)
              OR EXISTS (
                  SELECT 1 FROM unnest(aliases) AS alias(value)
                  WHERE lower(alias.value) = lower(@id)
              )
            LIMIT 1;
            """;
        command.Parameters.AddWithValue("id", id);
        await using var reader = await command.ExecuteReaderAsync();
        return await reader.ReadAsync() ? MapVehicle(reader) : null;
    }

    private async Task<bool> EnsureDatabaseAsync()
    {
        if (_isInitialized)
        {
            return _isAvailable;
        }

        await _initializationLock.WaitAsync();
        try
        {
            if (_isInitialized)
            {
                return _isAvailable;
            }

            if (string.IsNullOrWhiteSpace(_connectionString))
            {
                _logger.LogInformation("No catalog database connection is configured; using the canonical JSON catalog.");
                _isInitialized = true;
                return false;
            }

            try
            {
                await using var connection = await OpenConnectionAsync();
                await using var command = connection.CreateCommand();
                command.CommandText = "SELECT 1 FROM canonical_vehicle_compatibility LIMIT 0;";
                await command.ExecuteNonQueryAsync();
                _isAvailable = true;
            }
            catch (PostgresException exception) when (exception.SqlState is "42P01" or "28P01" or "3D000")
            {
                _logger.LogWarning(exception, "Canonical catalog database or schema is unavailable; using the canonical JSON catalog.");
                _isAvailable = false;
            }
            catch (PostgresException)
            {
                throw;
            }
            catch (NpgsqlException exception)
            {
                _logger.LogWarning(exception, "Catalog database is unavailable; using the canonical JSON catalog.");
                _isAvailable = false;
                return false;
            }

            _isInitialized = true;
            return _isAvailable;
        }
        finally
        {
            _initializationLock.Release();
        }
    }

    private async Task<NpgsqlConnection> OpenConnectionAsync()
    {
        var connection = new NpgsqlConnection(_connectionString);
        await connection.OpenAsync();
        return connection;
    }

    private static VehicleDto MapVehicle(NpgsqlDataReader reader)
    {
        var identityProvenance = CanonicalVehicleCatalog.DeserializeIdentityProvenance(reader.GetString(32));
        using var specificationsDocument = JsonDocument.Parse(reader.GetString(33));
        using var plannerHintsDocument = JsonDocument.Parse(reader.GetString(34));

        return new VehicleDto
        {
            Id = GetNullableInt(reader, 0),
            CanonicalId = reader.GetString(1),
            Aliases = reader.GetFieldValue<string[]>(2),
            Make = reader.GetString(3),
            Model = reader.GetString(4),
            Trim = GetNullableString(reader, 5),
            Year = reader.GetInt32(6),
            VehicleType = GetNullableString(reader, 7),
            BodyStyle = GetNullableString(reader, 8),
            DriveType = GetNullableString(reader, 9),
            WheelbaseIn = GetNullableDecimal(reader, 10),
            LengthIn = GetNullableDecimal(reader, 11),
            WidthIn = GetNullableDecimal(reader, 12),
            HeightIn = GetNullableDecimal(reader, 13),
            CurbWeightLbs = GetNullableInt(reader, 14),
            GVWRLbs = GetNullableInt(reader, 15),
            FrontAxleRatingLbs = GetNullableInt(reader, 16),
            RearAxleRatingLbs = GetNullableInt(reader, 17),
            SeatingCapacity = GetNullableInt(reader, 18),
            DoorCount = GetNullableInt(reader, 19),
            CargoVolumeFt3 = GetNullableDecimal(reader, 20),
            Horsepower = GetNullableInt(reader, 21),
            TorqueLbFt = GetNullableInt(reader, 22),
            FuelTankGallons = GetNullableDecimal(reader, 23),
            RecommendedBatteryKWh = GetNullableInt(reader, 24),
            RecommendedMotorKW = GetNullableInt(reader, 25),
            EstimatedRangeMiles = GetNullableInt(reader, 26),
            ConfidenceScore = GetNullableInt(reader, 27),
            BatteryLocation = GetNullableString(reader, 28),
            MotorLocation = GetNullableString(reader, 29),
            ElectronicsLocation = GetNullableString(reader, 30),
            ThermalSystemLocation = GetNullableString(reader, 31),
            IdentityProvenance = identityProvenance,
            Specifications = CanonicalVehicleCatalog.MapSpecifications(specificationsDocument.RootElement),
            PlannerHints = CanonicalVehicleCatalog.MapSpecifications(plannerHintsDocument.RootElement),
            MigrationNotes = reader.GetFieldValue<string[]>(35),
            ImageUrl = string.Empty
        };
    }

    private static string? GetNullableString(NpgsqlDataReader reader, int ordinal) =>
        reader.IsDBNull(ordinal) ? null : reader.GetString(ordinal);

    private static int? GetNullableInt(NpgsqlDataReader reader, int ordinal) =>
        reader.IsDBNull(ordinal) ? null : reader.GetInt32(ordinal);

    private static decimal? GetNullableDecimal(NpgsqlDataReader reader, int ordinal) =>
        reader.IsDBNull(ordinal) ? null : reader.GetDecimal(ordinal);
}
