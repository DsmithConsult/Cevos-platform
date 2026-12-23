import { calculateRangeScenarios } from "../services/rangeCalculator";

const fields = [
  ["energyConsumptionKWhPerMile", "Expected baseline energy consumption", "kWh/mile"],
  ["targetMinRangeMiles", "Minimum target range goal", "miles"],
  ["targetMaxRangeMiles", "Maximum target range goal", "miles"],
  ["vehicleWeightLb", "Configured vehicle weight excluding battery", "lb"],
  ["batteryWeightLb", "Range-calculator battery weight", "lb"],
  ["referenceVehicleWeightLb", "Reference weight for baseline consumption", "lb"],
  ["rollingResistanceSharePercent", "Rolling resistance share of baseline energy", "%"],
  ["rollingResistanceAdjustmentPercent", "Rolling-resistance energy change", "%"],
  ["aerodynamicEnergySharePercent", "Aerodynamic share of baseline energy", "%"],
  ["aerodynamicAdjustmentPercent", "Aerodynamic energy change", "%"],
  ["drivetrainEnergySharePercent", "Drivetrain share of baseline energy", "%"],
  ["referenceMotorEfficiencyPercent", "Reference motor efficiency", "%"],
  ["motorEfficiencyPercent", "Configured motor efficiency", "%"],
  ["referenceInverterEfficiencyPercent", "Reference inverter efficiency", "%"],
  ["inverterEfficiencyPercent", "Configured inverter efficiency", "%"],
  ["hvacAccessoryKWhPerMile", "HVAC and accessory energy", "kWh/mile"],
  ["temperatureAdjustmentPercent", "Temperature-related consumption change", "%"],
  ["conservativeConsumptionIncreasePercent", "Conservative consumption increase", "%"],
  ["optimisticConsumptionDecreasePercent", "Optimistic consumption decrease", "%"],
];

export default function RangeCalculator({ battery, inputs, onChange, estimate, legacyEstimate, performanceTargets }) {
  const result = estimate ?? calculateRangeScenarios(battery, inputs);
  return (
    <section aria-labelledby="range-calculator-heading">
      <h3 id="range-calculator-heading">Improved Range Calculator</h3>
      {Number.isFinite(Number(performanceTargets?.targetRangeMiles)) && Number(performanceTargets.targetRangeMiles) > 0 && Number.isFinite(result?.scenarios?.expected?.rangeMiles) && (
        <p className="field-note" style={{ fontWeight: 600 }}>
          Build Desired Range Target: {Number(performanceTargets.targetRangeMiles)} mi · Expected Simulated Range: {Math.round(result.scenarios.expected.rangeMiles)} mi
          {" "}({Math.round(result.scenarios.expected.rangeMiles) >= Number(performanceTargets.targetRangeMiles)
            ? `+${Math.round(result.scenarios.expected.rangeMiles) - Number(performanceTargets.targetRangeMiles)} mi above target`
            : `${Math.round(result.scenarios.expected.rangeMiles) - Number(performanceTargets.targetRangeMiles)} mi vs. target`})
        </p>
      )}
      <p>
        Estimated range = usable battery energy (kWh) / energy consumption (kWh/mile).
        Enter measured or estimated consumption and adjust only the assumptions you can support.
        This is a planning estimate, not guaranteed real-world range.
      </p>
      <label>
        Energy consumption data type
        <select
          aria-label="Energy consumption data type"
          value={inputs.efficiencySource}
          onChange={(event) => onChange("efficiencySource", event.target.value)}
        >
          <option value="estimated">Estimated</option>
          <option value="measured">Measured</option>
        </select>
      </label>
      <label>
        Energy consumption source notes
        <textarea
          aria-label="Energy consumption source notes"
          value={inputs.efficiencySourceNotes}
          onChange={(event) => onChange("efficiencySourceNotes", event.target.value)}
        />
      </label>
      <label>
        Energy consumption source URL (HTTPS)
        <input
          aria-label="Energy consumption source URL"
          type="url"
          value={inputs.efficiencySourceUrl}
          onChange={(event) => onChange("efficiencySourceUrl", event.target.value)}
        />
      </label>

      <details>
        <summary>Consumption assumptions and scenario sensitivity</summary>
        <p>
          Weight/rolling and drivetrain effects apply only when their required reference and current
          values are entered. Aerodynamic, HVAC/accessory, and temperature effects are separately
          editable. Blank adjustment inputs are not inferred.
        </p>
        <div className="battery-configuration-grid">
          {fields.map(([key, label, unit]) => (
            <label key={key}>
              {label} ({unit})
              <input
                aria-label={`${label} (${unit})`}
                type="number"
                min={key.endsWith("AdjustmentPercent") || key === "temperatureAdjustmentPercent" ? "-99.9" : "0"}
                step="any"
                value={inputs[key] ?? ""}
                onChange={(event) => onChange(
                  key,
                  event.target.value === "" ? null : Number(event.target.value),
                )}
              />
            </label>
          ))}
        </div>
      </details>

      <div aria-label="Range scenario estimates">
        <h4>Scenario estimates</h4>
        {result.status === "calculated" ? (
          <ul>
            {["conservative", "expected", "optimistic"].map((scenario) => (
              <li key={scenario}>
                <strong>{scenario[0].toUpperCase() + scenario.slice(1)}:</strong>{" "}
                {result.scenarios[scenario].rangeMiles} miles at{" "}
                {result.scenarios[scenario].consumptionKWhPerMile.toFixed(3)} kWh/mile
              </li>
            ))}
          </ul>
        ) : (
          <ul>{result.errors.map((error) => <li key={error} role="alert">{error}</li>)}</ul>
        )}
        {result.status === "calculated" && result.rangeGoal && (
          <div aria-label="Target range goal assessment">
            <p>
              <strong>Target Range Window ({result.rangeGoal.minMiles}–{result.rangeGoal.maxMiles} mi):</strong>{" "}
              {result.rangeGoal.status === "below-minimum"
                ? `Below minimum by ${result.rangeGoal.shortfallMiles} miles`
                : result.rangeGoal.status === "above-target"
                  ? "Exceeds target ceiling"
                  : "Within target window"}
            </p>
            <p>
              Minimum usable battery required for {result.rangeGoal.minMiles} mi:{" "}
              <strong>{result.rangeGoal.requiredUsableKWhForMin} kWh</strong> (expected) /{" "}
              <strong>{result.rangeGoal.requiredUsableKWhConservative} kWh</strong> (conservative)
            </p>
          </div>
        )}
        {result.status === "calculated" && <ul aria-label="Applied range assumptions">
          {result.assumptions.map((assumption) => <li key={assumption}>{assumption}</li>)}
          {inputs.efficiencySourceNotes && <li>Source notes: {inputs.efficiencySourceNotes}</li>}
          {inputs.efficiencySourceUrl
            && <li>Source URL (user-provided; not independently verified): {inputs.efficiencySourceUrl}</li>}
        </ul>}
      </div>

      {legacyEstimate?.miles !== null && legacyEstimate?.miles !== undefined && (
        <p>
          Legacy reference only: {legacyEstimate.miles} miles using {legacyEstimate.basis}
          {" "}(not used by the improved calculator).
        </p>
      )}
    </section>
  );
}
