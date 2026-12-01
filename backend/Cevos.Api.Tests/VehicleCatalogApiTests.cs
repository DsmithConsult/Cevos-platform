using System.Net;
using System.Net.Http.Json;
using Cevos.Api.Models;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Cevos.Api.Tests;

public class VehicleCatalogApiTests
{
    [Fact]
    public async Task LegacyListAndIntegerDetailRoutesRetainIdsAndExposeCanonicalProvenance()
    {
        using var factory = new SecurityTestHost();
        using var client = factory.CreateClient();

        var vehicles = await client.GetFromJsonAsync<VehicleDto[]>("/api/vehicles");
        Assert.NotNull(vehicles);
        Assert.Equal(Enumerable.Range(1, 20), vehicles.Select(vehicle => vehicle.Id ?? -1).Order());
        Assert.Contains(vehicles, vehicle => vehicle.Id == 1
            && vehicle.CanonicalId == "infiniti-qx60-2017"
            && vehicle.Aliases.Contains("qx60"));

        var response = await client.GetAsync("/api/vehicles/1");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var vehicle = await response.Content.ReadFromJsonAsync<VehicleDto>();
        Assert.Equal(4385, vehicle?.CurbWeightLbs);
        Assert.Equal("legacy-unverified", vehicle?.Specifications["curbWeightLbs"].ProvenanceStatus);
        Assert.Equal("Crossover", vehicle?.BodyStyle);
        Assert.Equal("Luxury SUV", vehicle?.PlannerHints["bodyStyle"].Value.GetString());
        Assert.Contains("neither value has a recorded source", vehicle?.Specifications["bodyStyle"].Notes);
        Assert.Null(vehicle?.FrontAxleRatingLbs);
        Assert.Equal("unknown", vehicle?.Specifications["frontAxleRatingLbs"].ProvenanceStatus);
    }

    [Fact]
    public async Task LegacyVehicleSearchAndPaginationEndpointsRemainAvailable()
    {
        using var factory = new SecurityTestHost();
        using var client = factory.CreateClient();

        var qx60Matches = await client.GetFromJsonAsync<VehicleDto[]>("/api/vehicles?search=qx60");
        Assert.NotNull(qx60Matches);
        Assert.Single(qx60Matches);
        Assert.Equal(1, qx60Matches[0].Id);

        var firstPage = await client.GetFromJsonAsync<VehicleDto[]>("/api/vehicles?page=1&pageSize=5");
        var secondPage = await client.GetFromJsonAsync<VehicleDto[]>("/api/vehicles?page=2&pageSize=5");
        Assert.NotNull(firstPage);
        Assert.NotNull(secondPage);
        Assert.Equal(5, firstPage.Length);
        Assert.Equal(5, secondPage.Length);
        Assert.Empty(firstPage.Select(vehicle => vehicle.Id).Intersect(secondPage.Select(vehicle => vehicle.Id)));
    }

    [Fact]
    public async Task BatteryAndMotorCatalogEndpointsReturnExistingRecords()
    {
        using var factory = new SecurityTestHost();
        using var client = factory.CreateClient();

        var batteries = await client.GetFromJsonAsync<Battery[]>("/api/batteries");
        var motors = await client.GetFromJsonAsync<Motor[]>("/api/motors");

        Assert.NotNull(batteries);
        Assert.Contains(batteries, battery => battery.Id == 1 && battery.Name == "95 kWh NMC");
        Assert.NotNull(motors);
        Assert.Contains(motors, motor => motor.Id == 1 && motor.Name == "HyperDrive 250");
    }

    [Fact]
    public async Task CanonicalDetailRouteAcceptsCanonicalAndLegacyAliasIds()
    {
        using var factory = new SecurityTestHost();
        using var client = factory.CreateClient();

        var canonicalResponse = await client.GetAsync("/api/vehicles/canonical/infiniti-qx60-2017");
        var aliasResponse = await client.GetAsync("/api/vehicles/canonical/QX60");

        Assert.Equal(HttpStatusCode.OK, canonicalResponse.StatusCode);
        Assert.Equal(HttpStatusCode.OK, aliasResponse.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/vehicles/canonical/not-found")).StatusCode);
    }
}
