export default function VehicleDetailModal({ vehicle, onClose }) {
  if (!vehicle) {
    return null;
  }

  return (
    <div className="modal-backdrop">
      <div className="modal-card">
        <h2>{vehicle.year} {vehicle.make} {vehicle.model}</h2>
        <p>{vehicle.vehicleType || 'Vehicle'}</p>
        <p>Weight: {vehicle.curbWeightLbs != null ? `${vehicle.curbWeightLbs} lbs` : 'Unknown'}</p>
        <p>Seating: {vehicle.seatingCapacity ?? 'Unknown'}</p>
        <p>Recommended battery: {vehicle.recommendedBatteryKWh != null ? `${vehicle.recommendedBatteryKWh} kWh` : 'Unknown'}</p>
        <p>Recommended motor: {vehicle.recommendedMotorKW != null ? `${vehicle.recommendedMotorKW} kW` : 'Unknown'}</p>
        <p>Estimated range: {vehicle.estimatedRangeMiles != null ? `${vehicle.estimatedRangeMiles} miles (unverified planning value)` : 'Unknown'}</p>
        <p>Confidence: {vehicle.confidenceScore != null ? `${vehicle.confidenceScore}%` : 'Unknown'}</p>
        <button onClick={onClose}>Close</button>
      </div>
    </div>
  );
}
