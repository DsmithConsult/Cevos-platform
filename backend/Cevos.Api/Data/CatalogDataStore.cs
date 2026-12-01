using Cevos.Api.Models;

namespace Cevos.Api.Data;

public class CatalogDataStore
{
    private readonly List<VehicleDto> _vehicles = CanonicalVehicleCatalog.LoadVehicles();

    private readonly List<Battery> _batteries = new()
    {
        new Battery { Id = 1, Name = "95 kWh NMC", CapacityKWh = 95, WeightLbs = 1096, Cost = 10450 },
        new Battery { Id = 2, Name = "75 kWh NMC", CapacityKWh = 75, WeightLbs = 875, Cost = 8200 },
        new Battery { Id = 3, Name = "120 kWh NMC", CapacityKWh = 120, WeightLbs = 1450, Cost = 13500 }
    };

    private readonly List<Motor> _motors = new()
    {
        new Motor
        {
            Id = 1,
            Name = "HyperDrive 250",
            Manufacturer = "Phoenix EV",
            EfficiencyPct = 95.5m,
            WeightLbs = 220,
            CoolingType = "Liquid",
            PowerKW = 250,
            TorqueNm = 450,
            Cost = 5200
        }
    };

    public Task<List<VehicleDto>> GetVehiclesAsync(string? search = null, string? vehicleType = null, int page = 1, int pageSize = 20)
    {
        var pageNumber = Math.Max(1, page);
        var size = Math.Clamp(pageSize, 1, 100);
        IEnumerable<VehicleDto> results = _vehicles;
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            results = results.Where(vehicle =>
                vehicle.Make.Contains(term, StringComparison.OrdinalIgnoreCase)
                || vehicle.Model.Contains(term, StringComparison.OrdinalIgnoreCase)
                || vehicle.CanonicalId.Contains(term, StringComparison.OrdinalIgnoreCase)
                || vehicle.Aliases.Any(alias => alias.Contains(term, StringComparison.OrdinalIgnoreCase))
                || vehicle.Year.ToString().Contains(term, StringComparison.Ordinal));
        }
        if (!string.IsNullOrWhiteSpace(vehicleType))
        {
            results = results.Where(vehicle => string.Equals(
                vehicle.VehicleType,
                vehicleType,
                StringComparison.OrdinalIgnoreCase));
        }

        return Task.FromResult(results
            .OrderBy(vehicle => vehicle.Make)
            .ThenBy(vehicle => vehicle.Model)
            .ThenBy(vehicle => vehicle.Year)
            .ThenBy(vehicle => vehicle.Trim)
            .Skip((pageNumber - 1) * size)
            .Take(size)
            .ToList());
    }

    public Task<VehicleDto?> GetVehicleByIdAsync(int id) =>
        Task.FromResult(_vehicles.FirstOrDefault(vehicle => vehicle.Id == id));

    public Task<VehicleDto?> GetVehicleByCanonicalIdAsync(string id) =>
        Task.FromResult(_vehicles.FirstOrDefault(vehicle =>
            string.Equals(vehicle.CanonicalId, id, StringComparison.OrdinalIgnoreCase)
            || vehicle.Aliases.Contains(id, StringComparer.OrdinalIgnoreCase)));

    public Task<List<Battery>> GetBatteriesAsync() => Task.FromResult(_batteries.ToList());
    public Task<List<Motor>> GetMotorsAsync() => Task.FromResult(_motors.ToList());
}
