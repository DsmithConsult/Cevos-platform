export default function BuildSummary({
  selectedVehicle,
  selectedBattery,
  selectedMotor,
  estimatedRange,
  batteryRangeEstimate,
  rangeEstimate,
  estimatedCost,
  compatibility,
}) {
  return (
    <>
      <h2>Conversion Summary</h2>

      <p>
        <strong>Vehicle:</strong>{" "}
        {selectedVehicle.make} {selectedVehicle.model}
      </p>

      <p>
        <strong>Battery:</strong>{" "}
        {selectedBattery.name}
        {selectedBattery.chemistry && selectedBattery.chemistry !== selectedBattery.name.match(/LFP|NMC|Sodium-ion/i)?.[0]
          ? ` (configured as ${selectedBattery.chemistry})`
          : ""}
      </p>

      <p>
        <strong>Motor:</strong>{" "}
        {selectedMotor.name}
      </p>

      <p>
        <strong>Power:</strong>{" "}
        {selectedMotor.power} kW
      </p>

      <p>
        <strong>Torque:</strong>{" "}
        {selectedMotor.torque} Nm
      </p>

      <p>
        <strong>Estimated Range:</strong>{" "}
        {estimatedRange !== null && estimatedRange !== undefined ? `${estimatedRange} miles` : "Not available"}
      </p>
      {rangeEstimate?.status === "calculated" && <>
        <p>Energy consumption: {rangeEstimate.efficiencySource}; scenario estimates use entered assumptions.</p>
        <ul aria-label="Range scenarios">
          {["conservative", "expected", "optimistic"].map((scenario) => (
            <li key={scenario}>
              {scenario[0].toUpperCase() + scenario.slice(1)}: {rangeEstimate.scenarios[scenario].rangeMiles} miles
            </li>
          ))}
        </ul>
      </>}
      {batteryRangeEstimate?.miles !== null && batteryRangeEstimate?.miles !== undefined && (
        <p><small>
          Legacy reference only: {batteryRangeEstimate.miles} miles using {batteryRangeEstimate.basis}; not used by the improved calculator.
        </small></p>
      )}

      <p>
        <strong>Estimated Cost:</strong>{" "}
        {estimatedCost === null ? "Not available (estimate incomplete or invalid)" : `$${estimatedCost.toLocaleString()}`}
      </p>

      <p>
        <strong>Compatibility:</strong>{" "}
        {compatibility}
      </p>
    </>
  );
}