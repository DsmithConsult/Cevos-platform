import VehicleImporter from "./VehicleImporter";

export default function VehicleCatalog({ filteredVehicles, catalogSource, searchTerm, setSearchTerm, setImportedVehicles, onSelectVehicle, onLoadDemo }) {
  return (
    <div className="catalog-page">
      <section className="catalog-reference" aria-labelledby="qx60-reference-heading">
        <h2 id="qx60-reference-heading">Scalable 400V Platform Reference Builds</h2>
        <div className="demo-preset-actions" style={{ display: "flex", flexWrap: "wrap", gap: "0.65rem", marginTop: "0.5rem" }}>
          <button type="button" onClick={() => onLoadDemo("qx60")}>Load 2017 Infiniti QX60 (Crossover · 80 kWh)</button>
          <button type="button" onClick={() => onLoadDemo("camry")}>Load 2018 Toyota Camry (Midsize · 60 kWh)</button>
          <button type="button" onClick={() => onLoadDemo("f150")}>Load 2018 Ford F-150 (Truck · 120 kWh)</button>
        </div>
      </section>
      <div className="import-panel">
        <VehicleImporter onImport={setImportedVehicles} />
      </div>
      <section className="vehicle-search-panel" aria-labelledby="vehicle-search-heading">
        <h2 id="vehicle-search-heading">Vehicle Search</h2>
        <input type="search" placeholder="Search by make, model, or year..." value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} />
        <p>Showing {filteredVehicles.length} vehicles ({catalogSource})</p>
      </section>
      <section className="vehicle-library" aria-labelledby="vehicle-library-heading">
        <h2 id="vehicle-library-heading">Vehicle Library</h2>
        {filteredVehicles.length === 0 && <p>No vehicles match your search. Try another make, model, or year.</p>}
        <div className="vehicle-grid">
      {filteredVehicles.map((vehicle) => (
        <div className="vehicle-card" key={`${vehicle.make}-${vehicle.model}-${vehicle.id || vehicle.year}`}>
          <h3>{vehicle.year} {vehicle.make} {vehicle.model}{vehicle.legacyApiId == null && vehicle.trim ? ` ${vehicle.trim}` : ""}</h3>
          {vehicle.vehicleType === "OEM EV benchmark reference"
            ? <p>OEM EV benchmark reference, not a conversion donor</p>
            : <button onClick={() => onSelectVehicle(vehicle)}>Select Vehicle</button>}
        </div>
      ))}
        </div>
      </section>
    </div>
  );
}
