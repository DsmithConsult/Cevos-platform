using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Cevos.Api.Data;
using Cevos.Api.Models;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Npgsql;
using Xunit;

namespace Cevos.Api.Tests;

public sealed class PostgreSqlFactAttribute : FactAttribute
{
    public PostgreSqlFactAttribute()
    {
        if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("CEVOS_TEST_DATABASE")))
        {
            Skip = "Set CEVOS_TEST_DATABASE to run PostgreSQL-backed API tests.";
        }
    }
}

public class PostgreSqlVehicleProvenanceApiTests
{
    [PostgreSqlFact]
    public async Task DatabaseApiPreservesProvenanceAndMatchesJsonFallback()
    {
        var connectionString = Environment.GetEnvironmentVariable("CEVOS_TEST_DATABASE")
            ?? throw new InvalidOperationException("CEVOS_TEST_DATABASE is required.");
        var schema = $"cevos_provenance_{Guid.NewGuid():N}";
        var adminConnectionString = new NpgsqlConnectionStringBuilder(connectionString).ConnectionString;

        await using (var adminConnection = new NpgsqlConnection(adminConnectionString))
        {
            await adminConnection.OpenAsync();
            await using var createSchema = adminConnection.CreateCommand();
            createSchema.CommandText = $"CREATE SCHEMA \"{schema}\";";
            await createSchema.ExecuteNonQueryAsync();
        }

        try
        {
            var schemaConnectionString = new NpgsqlConnectionStringBuilder(connectionString)
            {
                SearchPath = schema
            }.ConnectionString;
            await using (var connection = new NpgsqlConnection(schemaConnectionString))
            {
                await connection.OpenAsync();
                await using var migration = connection.CreateCommand();
                migration.CommandText = File.ReadAllText(FindMigrationPath());
                await migration.ExecuteNonQueryAsync();

                var qx60 = CanonicalVehicleCatalog.LoadVehicles()
                    .Single(vehicle => vehicle.Id == 1);
                await InsertVehicleAsync(connection, qx60);
            }

            using var databaseFactory = new CatalogApiFactory(schemaConnectionString);
            using var fallbackFactory = new CatalogApiFactory(string.Empty);
            using var databaseClient = databaseFactory.CreateClient();
            using var fallbackClient = fallbackFactory.CreateClient();

            var databaseVehicle = await GetVehicleAsync(databaseClient, "/api/vehicles/1");
            var fallbackVehicle = await GetVehicleAsync(fallbackClient, "/api/vehicles/1");

            Assert.Equal(HttpStatusCode.OK, databaseVehicle.StatusCode);
            Assert.Equal(HttpStatusCode.OK, fallbackVehicle.StatusCode);
            Assert.Equal(fallbackVehicle.Vehicle.Id, databaseVehicle.Vehicle.Id);
            Assert.Equal(fallbackVehicle.Vehicle.CanonicalId, databaseVehicle.Vehicle.CanonicalId);
            Assert.Equal(fallbackVehicle.Vehicle.Aliases, databaseVehicle.Vehicle.Aliases);
            Assert.Equal(
                fallbackVehicle.Vehicle.IdentityProvenance.ProvenanceStatus,
                databaseVehicle.Vehicle.IdentityProvenance.ProvenanceStatus);
            Assert.Equal(
                fallbackVehicle.Vehicle.IdentityProvenance.SourceDescription,
                databaseVehicle.Vehicle.IdentityProvenance.SourceDescription);
            Assert.Equal(
                fallbackVehicle.Vehicle.IdentityProvenance.SourceUrl,
                databaseVehicle.Vehicle.IdentityProvenance.SourceUrl);
            Assert.Equal(
                fallbackVehicle.Vehicle.IdentityProvenance.RetrievedAt,
                databaseVehicle.Vehicle.IdentityProvenance.RetrievedAt);
            Assert.Equal(
                fallbackVehicle.Vehicle.IdentityProvenance.Notes,
                databaseVehicle.Vehicle.IdentityProvenance.Notes);
            Assert.Equal("legacy-unverified", databaseVehicle.Vehicle.IdentityProvenance.ProvenanceStatus);
            Assert.Null(databaseVehicle.Vehicle.FrontAxleRatingLbs);
            Assert.Equal("unknown", databaseVehicle.Vehicle.Specifications["frontAxleRatingLbs"].ProvenanceStatus);
            Assert.Equal(
                JsonValueKind.Null,
                databaseVehicle.Vehicle.Specifications["frontAxleRatingLbs"].Value.ValueKind);

            foreach (var status in new[] { "verified", "estimated", "user-provided", "legacy-unverified", "unknown" })
            {
                await UpdateIdentityProvenanceStatusAsync(schemaConnectionString, status);
                databaseVehicle = await GetVehicleAsync(databaseClient, "/api/vehicles/canonical/infiniti-qx60-2017");
                Assert.Equal(HttpStatusCode.OK, databaseVehicle.StatusCode);
                Assert.Equal(status, databaseVehicle.Vehicle.IdentityProvenance.ProvenanceStatus);
            }

            foreach (var missingValue in new[] { "{}", "null" })
            {
                await UpdateIdentityProvenanceAsync(schemaConnectionString, missingValue);
                databaseVehicle = await GetVehicleAsync(databaseClient, "/api/vehicles/1");
                Assert.Equal(HttpStatusCode.OK, databaseVehicle.StatusCode);
                Assert.Equal("unknown", databaseVehicle.Vehicle.IdentityProvenance.ProvenanceStatus);
            }
        }
        finally
        {
            await using var adminConnection = new NpgsqlConnection(adminConnectionString);
            await adminConnection.OpenAsync();
            await using var dropSchema = adminConnection.CreateCommand();
            dropSchema.CommandText = $"DROP SCHEMA \"{schema}\" CASCADE;";
            await dropSchema.ExecuteNonQueryAsync();
        }
    }

    private static async Task InsertVehicleAsync(NpgsqlConnection connection, VehicleDto vehicle)
    {
        await using (var command = connection.CreateCommand())
        {
            command.CommandText = """
                INSERT INTO canonical_vehicles (
                    canonical_id, legacy_api_id, make, model, year, trim,
                    identity_provenance, planner_hints, migration_notes
                )
                VALUES (
                    @canonical_id, @legacy_api_id, @make, @model, @year, @trim,
                    @identity_provenance::jsonb, @planner_hints::jsonb, @migration_notes
                );
                """;
            command.Parameters.AddWithValue("canonical_id", vehicle.CanonicalId);
            command.Parameters.AddWithValue("legacy_api_id", vehicle.Id!.Value);
            command.Parameters.AddWithValue("make", vehicle.Make);
            command.Parameters.AddWithValue("model", vehicle.Model);
            command.Parameters.AddWithValue("year", vehicle.Year);
            command.Parameters.AddWithValue("trim", (object?)vehicle.Trim ?? DBNull.Value);
            command.Parameters.AddWithValue("identity_provenance", SerializeWeb(vehicle.IdentityProvenance));
            command.Parameters.AddWithValue("planner_hints", SerializeSpecifications(vehicle.PlannerHints));
            command.Parameters.AddWithValue("migration_notes", vehicle.MigrationNotes);
            await command.ExecuteNonQueryAsync();
        }

        foreach (var alias in vehicle.Aliases)
        {
            await using var command = connection.CreateCommand();
            command.CommandText = """
                INSERT INTO canonical_vehicle_aliases (alias, canonical_id)
                VALUES (@alias, @canonical_id);
                """;
            command.Parameters.AddWithValue("alias", alias);
            command.Parameters.AddWithValue("canonical_id", vehicle.CanonicalId);
            await command.ExecuteNonQueryAsync();
        }

        foreach (var (key, specification) in vehicle.Specifications)
        {
            await using var command = connection.CreateCommand();
            command.CommandText = """
                INSERT INTO canonical_vehicle_specifications (
                    canonical_id, specification_key, value, unit, provenance_status,
                    source_url, source_description, retrieved_at, notes
                )
                VALUES (
                    @canonical_id, @key, @value::jsonb, @unit, @provenance_status,
                    @source_url, @source_description, NULLIF(@retrieved_at, '')::date, @notes
                );
                """;
            command.Parameters.AddWithValue("canonical_id", vehicle.CanonicalId);
            command.Parameters.AddWithValue("key", key);
            command.Parameters.AddWithValue("value", specification.Value.GetRawText());
            command.Parameters.AddWithValue("unit", (object?)specification.Unit ?? DBNull.Value);
            command.Parameters.AddWithValue("provenance_status", specification.ProvenanceStatus);
            command.Parameters.AddWithValue("source_url", (object?)specification.SourceUrl ?? DBNull.Value);
            command.Parameters.AddWithValue("source_description", (object?)specification.SourceDescription ?? DBNull.Value);
            command.Parameters.AddWithValue("retrieved_at", specification.RetrievedAt ?? string.Empty);
            command.Parameters.AddWithValue("notes", (object?)specification.Notes ?? DBNull.Value);
            await command.ExecuteNonQueryAsync();
        }
    }

    private static async Task UpdateIdentityProvenanceAsync(string connectionString, string json)
    {
        await using var connection = new NpgsqlConnection(connectionString);
        await connection.OpenAsync();
        await using var command = connection.CreateCommand();
        command.CommandText = """
            UPDATE canonical_vehicles
            SET identity_provenance = @identity_provenance::jsonb
            WHERE canonical_id = 'infiniti-qx60-2017';
            """;
        command.Parameters.AddWithValue("identity_provenance", json);
        await command.ExecuteNonQueryAsync();
    }

    private static Task UpdateIdentityProvenanceStatusAsync(string connectionString, string status) =>
        UpdateIdentityProvenanceAsync(
            connectionString,
            JsonSerializer.Serialize(new VehicleProvenanceDto { ProvenanceStatus = status }, JsonSerializerOptions.Web));

    private static string SerializeWeb<T>(T value) => JsonSerializer.Serialize(value, JsonSerializerOptions.Web);

    private static string SerializeSpecifications(Dictionary<string, VehicleSpecificationDto> specifications) =>
        JsonSerializer.Serialize(specifications, JsonSerializerOptions.Web);

    private static async Task<(HttpStatusCode StatusCode, VehicleDto Vehicle)> GetVehicleAsync(
        HttpClient client,
        string path)
    {
        using var response = await client.GetAsync(path);
        var vehicle = await response.Content.ReadFromJsonAsync<VehicleDto>();
        return (response.StatusCode, vehicle ?? throw new InvalidDataException("Vehicle API returned an empty response."));
    }

    private static string FindMigrationPath()
    {
        for (var directory = new DirectoryInfo(AppContext.BaseDirectory); directory is not null; directory = directory.Parent)
        {
            var path = Path.Combine(directory.FullName, "backend", "Cevos.Api", "Migrations", "002_CreateCanonicalVehicleCatalog.sql");
            if (File.Exists(path))
            {
                return path;
            }
        }

        throw new FileNotFoundException("Canonical catalog migration was not found from the test output directory.");
    }

    private sealed class CatalogApiFactory(string connectionString) : SecurityTestHost
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            base.ConfigureWebHost(builder);
            builder.ConfigureAppConfiguration((_, configuration) =>
            {
                configuration.AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["ConnectionStrings:DefaultConnection"] = connectionString
                });
            });
        }
    }
}
