import React, { useState } from "react";
import { DEFAULT_PERFORMANCE_ASSUMPTIONS, simulatePerformance } from "../services/performanceSimulator";

const scenarioFields = [
  ["driveCyclePercent", "Drive cycle speed", 50, 150, 5, "%"],
  ["gradePercent", "Road grade", -20, 20, 1, "%"],
  ["ambientC", "Ambient temperature", -30, 50, 1, "°C"],
  ["payloadLb", "Additional payload", 0, 3000, 50, "lb"],
];

const assumptionFields = [
  ["finalDriveRatio", "Final drive ratio", 0.1, 30, 0.1],
  ["tireRadiusMm", "Tire rolling radius (mm)", 100, 1000, 1],
  ["drivetrainEfficiency", "Drivetrain efficiency (fraction)", 0.1, 1, 0.01],
  ["continuousTorqueFraction", "Continuous torque / peak torque", 0.01, 1, 0.01],
  ["dragCoefficient", "Drag coefficient", 0.05, 2, 0.01],
  ["frontalAreaM2", "Frontal area (m²)", 0.5, 10, 0.1],
  ["rollingResistance", "Rolling resistance coefficient", 0, 0.1, 0.001],
  ["regenEfficiency", "Regeneration efficiency (fraction)", 0, 1, 0.01],
  ["accessoryKw", "Base accessory power (kW)", 0, 20, 0.1],
];

function Chart({ title, points, xKey, series, xLabel, yLabel }) {
  const width = 620;
  const height = 220;
  const padding = { left: 58, right: 18, top: 16, bottom: 36 };
  const xMax = Math.max(1, ...points.map((point) => point[xKey]));
  const yMax = Math.max(1, ...points.flatMap((point) => series.map((item) => point[item.key])));
  const x = (value) => padding.left + value / xMax * (width - padding.left - padding.right);
  const y = (value) => height - padding.bottom - value / yMax * (height - padding.top - padding.bottom);
  return <section className="performance-chart" aria-label={title}>
    <h3>{title}</h3>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${title}: ${yLabel} by ${xLabel}`}>
      {[0, 0.5, 1].map((fraction) => <g key={fraction}>
        <line x1={padding.left} x2={width - padding.right} y1={y(yMax * fraction)} y2={y(yMax * fraction)} className="performance-gridline" />
        <text x={padding.left - 8} y={y(yMax * fraction) + 4} textAnchor="end">{Math.round(yMax * fraction).toLocaleString()}</text>
      </g>)}
      {series.map((item) => <polyline key={item.key} fill="none" stroke={item.color} strokeWidth="3" points={points.map((point) => `${x(point[xKey])},${y(point[item.key])}`).join(" ")} />)}
      <text x={padding.left} y={height - 10}>0</text>
      <text x={width - padding.right} y={height - 10} textAnchor="end">{Math.round(xMax)} {xLabel}</text>
    </svg>
    <div className="performance-legend">{series.map((item) => <span key={item.key}><i style={{ backgroundColor: item.color }} />{item.label} ({yLabel})</span>)}</div>
  </section>;
}

const format = (value, digits = 1) => Number.isFinite(value) ? value.toFixed(digits) : "Unavailable";

export default function PerformanceSimulatorWorkspace({ vehicle, battery, motor, weightBalanceEstimate, rangeInputs, performanceTargets, onUpdatePerformanceTarget }) {
  const [assumptions, setAssumptions] = useState({ ...DEFAULT_PERFORMANCE_ASSUMPTIONS });
  const [localTargets, setLocalTargets] = useState({ targetRangeMiles: 240, targetZeroToSixtySec: 7.0 });
  const targetRangeMiles = performanceTargets?.targetRangeMiles ?? localTargets.targetRangeMiles;
  const targetZeroToSixtySec = performanceTargets?.targetZeroToSixtySec ?? localTargets.targetZeroToSixtySec;
  const setTargetRangeMiles = (val) => {
    setLocalTargets((cur) => ({ ...cur, targetRangeMiles: val }));
    onUpdatePerformanceTarget?.("targetRangeMiles", val);
  };
  const setTargetZeroToSixtySec = (val) => {
    setLocalTargets((cur) => ({ ...cur, targetZeroToSixtySec: val }));
    onUpdatePerformanceTarget?.("targetZeroToSixtySec", val);
  };
  const result = simulatePerformance({ vehicle, battery, motor, weightBalanceEstimate, rangeInputs, assumptions });
  const change = (field, value) => setAssumptions((current) => ({ ...current, [field]: value === "" ? "" : Number(value) }));
  return <section className="performance-workspace" aria-labelledby="performance-heading">
    <header className="performance-header">
      <div><p className="vehicle-details-eyebrow">Engineering scenario</p><h2 id="performance-heading">Performance Simulator</h2></div>
      <strong className="cad-viewport-badge cad-viewport-badge-planning">Unverified planning projection</strong>
    </header>
    <p className="performance-context">{vehicle ? `${vehicle.year ?? ""} ${vehicle.make ?? ""} ${vehicle.model ?? ""}` : "No vehicle selected"} · {battery?.name || "No battery selected"} · {motor?.name || "No motor selected"}</p>
    <div className="performance-layout">
      <div className="performance-main">
        {result.status === "calculated" ? <>
          <div className="performance-targets" aria-label="Desired range and performance targets" style={{ border: "1px solid #334155", borderRadius: "8px", padding: "0.75rem", marginBottom: "0.75rem", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "0.75rem" }}>
            <label>
              Desired range target (miles)
              <input
                type="number"
                aria-label="Desired range target (miles)"
                min="50"
                max="600"
                step="10"
                value={targetRangeMiles}
                onChange={(e) => setTargetRangeMiles(e.target.value === "" ? "" : Number(e.target.value))}
              />
            </label>
            <label>
              Desired 0–60 mph target (seconds)
              <input
                type="number"
                aria-label="Desired 0–60 mph target (seconds)"
                min="2"
                max="25"
                step="0.1"
                value={targetZeroToSixtySec}
                onChange={(e) => setTargetZeroToSixtySec(e.target.value === "" ? "" : Number(e.target.value))}
              />
            </label>
            <div>
              <span>0–60 mph target check</span>
              <strong>
                {Number.isFinite(result.zeroToSixtySeconds) && Number(targetZeroToSixtySec) > 0
                  ? result.zeroToSixtySeconds <= Number(targetZeroToSixtySec)
                    ? `Meets target (${result.zeroToSixtySeconds.toFixed(1)}s ≤ ${Number(targetZeroToSixtySec).toFixed(1)}s)`
                    : `+${(result.zeroToSixtySeconds - Number(targetZeroToSixtySec)).toFixed(1)}s slower than target`
                  : "Enter target 0–60 s"}
              </strong>
            </div>
            <div>
              <span>Simulated range vs. target</span>
              <strong>
                {(() => {
                  const usableKwh = Number(battery?.usableCapacityKwh ?? battery?.capacityKwh);
                  const avgWhPerMi = (Number(result.energyWhPerMile?.city) + Number(result.energyWhPerMile?.highway)) / 2;
                  if (!Number.isFinite(usableKwh) || usableKwh <= 0 || !Number.isFinite(avgWhPerMi) || avgWhPerMi <= 0) {
                    return "Select battery to compare";
                  }
                  const simRange = Math.round((usableKwh * 1000) / avgWhPerMi);
                  const tgt = Number(targetRangeMiles);
                  if (!Number.isFinite(tgt) || tgt <= 0) return `~${simRange} mi projected`;
                  return simRange >= tgt
                    ? `Meets target (~${simRange} mi ≥ ${tgt} mi)`
                    : `${tgt - simRange} mi short of ${tgt} mi target (~${simRange} mi)`;
                })()}
              </strong>
            </div>
          </div>

          <div className="performance-metrics">
            <div><span>0–60 mph</span><strong>{format(result.zeroToSixtySeconds)}{result.zeroToSixtySeconds == null ? "" : " s"}</strong></div>
            <div><span>Quarter mile</span><strong>{result.quarterMile ? `${format(result.quarterMile.seconds)} s · ${format(result.quarterMile.trapSpeedMph)} mph` : "Unavailable"}</strong></div>
            <div><span>Max gradeability</span><strong>{result.gradeabilityPercent == null ? "Beyond model range" : `${format(result.peakGradeabilityPercent ?? result.gradeabilityPercent)}% peak · ${format(result.gradeabilityPercent)}% cont.`}</strong><small>Peak launch vs. continuous torque; no traction limit</small></div>
            <div><span>City / Highway</span><strong>{format(result.energyWhPerMile.city, 0)} / {format(result.energyWhPerMile.highway, 0)} Wh/mi</strong></div>
          </div>
          <div className="performance-charts">
            <Chart title="Wheel torque vs. speed" points={result.curve} xKey="speedMph" xLabel="mph" yLabel="Nm" series={[{ key: "peakWheelTorqueNm", label: "Peak", color: "#38bdf8" }, { key: "continuousWheelTorqueNm", label: "Continuous", color: "#4ade80" }]} />
            <Chart title="Tractive force vs. speed" points={result.curve} xKey="speedMph" xLabel="mph" yLabel="N" series={[{ key: "tractiveForceN", label: "Peak force", color: "#facc15" }]} />
            <Chart title="Acceleration curve" points={result.acceleration} xKey="seconds" xLabel="s" yLabel="mph" series={[{ key: "speedMph", label: "Speed", color: "#fb923c" }]} />
          </div>
        </> : <div className="performance-empty" role="status"><strong>Projection unavailable</strong><ul>{result.errors.map((error) => <li key={error}>{error}</li>)}</ul></div>}
        <section className="performance-provenance" aria-label="Simulation provenance and limitations">
          <h3>Provenance &amp; limitations</h3>
          <ul>{result.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
          <p>City: repeated 0–30 mph stop-and-go cycle. Highway: steady 65 mph. Drive cycle speed scales both. Temperature adds 0.08 kW per °C from 20 °C; grade applies throughout. Payload is additional to the selected mass basis.</p>
        </section>
      </div>
      <aside className="performance-controls" aria-label="Performance scenario and assumptions">
        <h3>Scenario</h3>
        {scenarioFields.map(([field, label, min, max, step, unit]) => <label key={field}>
          <span>{label} <output>{assumptions[field]} {unit}</output></span>
          <input type="range" aria-label={label} min={min} max={max} step={step} value={assumptions[field]} onChange={(event) => change(field, event.target.value)} />
        </label>)}
        <details open><summary>Model assumptions · unverified</summary>
          {assumptionFields.map(([field, label, min, max, step]) => <label key={field}>{label}
            <input type="number" min={min} max={max} step={step} value={assumptions[field]} onChange={(event) => change(field, event.target.value)} />
          </label>)}
        </details>
      </aside>
    </div>
  </section>;
}