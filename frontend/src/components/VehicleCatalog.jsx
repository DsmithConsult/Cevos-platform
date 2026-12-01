import VehicleImporter from "./VehicleImporter";

export default function VehicleCatalog({ filteredVehicles, catalogSource, searchTerm, setSearchTerm, setImportedVehicles, onSelectVehicle, onLoadDemo }) {
  return (
    <>
      <section aria-labelledby="qx60-reference-heading">
        <h2 id="qx60-reference-heading">2017 Infiniti QX60 Reference Build</h2>
        <p>
          Explore the workflow with legacy, unverified vehicle and component data.
          This reference build is not an approved conversion or a verified vehicle.
        </p>
        <button onClick={onLoadDemo}>Load QX60 Demo Build</button>
      </section>
      <VehicleImporter onImport={setImportedVehicles} />
      <h2>Vehicle Search</h2>
      <input type="text" placeholder="Search by make, model, or year..." value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} />
      <p>Showing {filteredVehicles.length} vehicles ({catalogSource})</p>
      <h2>Vehicle Library</h2>
      {filteredVehicles.length === 0 && <p>No vehicles match your search. Try another make, model, or year.</p>}
      {filteredVehicles.map((vehicle) => (
        <div className="vehicle-card" key={`${vehicle.make}-${vehicle.model}-${vehicle.id || vehicle.year}`}>
          <h3>{vehicle.year} {vehicle.make} {vehicle.model}</h3>
          <button onClick={() => onSelectVehicle(vehicle)}>Select Vehicle</button>
        </div>
      ))}
    </>
  );
}
