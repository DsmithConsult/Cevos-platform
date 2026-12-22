import BatteryPackagingReadiness from "./BatteryPackagingReadiness";
import ComponentProvenanceFields from "./ComponentProvenanceFields";
import { useEffect, useState } from "react";
import {
  BATTERY_CHEMISTRIES,
  BATTERY_ENTRY_STATUSES,
  validateBatteryConfiguration,
} from "../services/batteryConfiguration";

const envelopeFields = [
  ["lengthMm", "Length (mm)"],
  ["widthMm", "Width (mm)"],
  ["heightMm", "Height (mm)"],
];

const packageFields = [
  ["usableCapacityKWh", "Usable capacity", "kWh"],
  ["weightLb", "Entered pack weight", "lb"],
  ["packSpecificEnergyWhKg", "Pack specific energy assumption", "Wh/kg"],
  ["dimensions.lengthMm", "Pack length", "mm"],
  ["dimensions.widthMm", "Pack width", "mm"],
  ["dimensions.heightMm", "Pack height", "mm"],
  ["costs.completePackPrice", "Complete-pack price", "USD"],
];

const provenanceKeyForPath = (path) => ({
  usableCapacityKWh: "usableCapacityKWh",
  weightLb: "packWeightLb",
  packSpecificEnergyWhKg: "packSpecificEnergyWhKg",
  "dimensions.lengthMm": "lengthMm",
  "dimensions.widthMm": "widthMm",
  "dimensions.heightMm": "heightMm",
  "costs.completePackPrice": "completePackPrice",
})[path] || path;

const getValue = (object, path) => path.split(".").reduce((value, key) => value?.[key], object);

function NumberInput({ label, value, onChange, unit }) {
  return (
    <label>
      {label}{unit ? ` (${unit})` : ""}
      <input
        aria-label={unit ? `${label} (${unit})` : label}
        type="number"
        min="0"
        step="any"
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value === "" ? null : Number(event.target.value))}
      />
    </label>
  );
}

export default function WorkhorsePackageComparison({
  packages,
  comparisonInputs,
  comparisons,
  selectedBatteryId,
  onPackageChange,
  onComparisonInputChange,
  onSelectPackage,
}) {
  const [expandedPackageId, setExpandedPackageId] = useState(null);
  useEffect(() => {
    setExpandedPackageId(null);
  }, [selectedBatteryId]);
  const packageById = new Map(comparisons.map((result) => [result.battery.id, result]));
  return (
    <section aria-labelledby="workhorse-heading">
      <h2 id="workhorse-heading">Workhorse Reference Packages</h2>
      <details>
        <summary>Engineering details</summary>
        <p>
          Workhorse packages are nominal-capacity references, not fitment guarantees. Chemistry,
          usable capacity, pack mass, dimensions, and price are not assumed. This preliminary
          screening does not establish safety, roadworthiness, or regulatory compliance.
        </p>
        <p>
          User-entered envelope values are also used by vehicle-specific compatibility screening
          when a package is selected. They are not donor measurements unless supported by a
          vehicle-specific measurement record. Dimension screening allows reorientation of
          rectangular dimensions and does not establish fitment, mounting, or service access.
        </p>
      </details>
      <div className="battery-configuration-grid">
        <NumberInput
          label="Vehicle efficiency"
          unit="miles / usable kWh"
          value={comparisonInputs.vehicleEfficiencyMilesPerKWh}
          onChange={(value) => onComparisonInputChange("vehicleEfficiencyMilesPerKWh", value)}
        />
        {envelopeFields.map(([key, label]) => (
          <NumberInput
            key={key}
            label={`Available pack envelope (user-entered, unverified): ${label}`}
            unit=""
            value={comparisonInputs.availablePackEnvelope[key]}
            onChange={(value) => onComparisonInputChange(`availablePackEnvelope.${key}`, value)}
          />
        ))}
        {envelopeFields.map(([key, label]) => (
          <NumberInput
            key={`clearance-${key}`}
            label={`Required packaging clearance: ${label}`}
            unit=""
            value={comparisonInputs.clearanceMm?.[key]}
            onChange={(value) => onComparisonInputChange(`clearanceMm.${key}`, value)}
          />
        ))}
        <NumberInput
          label="Allowable battery mass budget"
          unit="lb"
          value={comparisonInputs.batteryWeightBudgetLb}
          onChange={(value) => onComparisonInputChange("batteryWeightBudgetLb", value)}
        />
        <label>
          Mounting interface status
          <select
            aria-label="Mounting interface status"
            value={comparisonInputs.mountingStatus ?? "unknown"}
            onChange={(event) => onComparisonInputChange("mountingStatus", event.target.value)}
          >
            <option value="unknown">Unknown</option>
            <option value="not-reviewed">Not reviewed</option>
            <option value="preliminary">Preliminary</option>
            <option value="reviewed">Reviewed</option>
          </select>
        </label>
        <label>
          Mounting notes
          <textarea
            aria-label="Mounting notes"
            value={comparisonInputs.mountingNotes ?? ""}
            onChange={(event) => onComparisonInputChange("mountingNotes", event.target.value || null)}
          />
        </label>
        <label>
          Service-access status
          <select
            aria-label="Service-access status"
            value={comparisonInputs.serviceAccessStatus ?? "unknown"}
            onChange={(event) => onComparisonInputChange("serviceAccessStatus", event.target.value)}
          >
            <option value="unknown">Unknown</option>
            <option value="not-reviewed">Not reviewed</option>
            <option value="preliminary">Preliminary</option>
            <option value="reviewed">Reviewed</option>
          </select>
        </label>
        <label>
          Service-access notes
          <textarea
            aria-label="Service-access notes"
            value={comparisonInputs.serviceAccessNotes ?? ""}
            onChange={(event) => onComparisonInputChange("serviceAccessNotes", event.target.value || null)}
          />
        </label>
      </div>

      <div className="battery-configuration-grid">
        {packages.map((battery) => {
          const result = packageById.get(battery.id);
          const errors = validateBatteryConfiguration(battery);
          const override = battery.measurementOverride ?? {};
          const isSelected = battery.id === selectedBatteryId;
          const requiredInputs = [
            result?.estimatedRangeMiles == null && "Usable capacity and vehicle efficiency",
            result?.packagingStatus === "unknown" && "Pack and measured envelope dimensions",
            result?.estimatedWeightLb == null && "Pack mass or a documented mass assumption",
            result?.weightStatus === "unknown"
              && result?.estimatedWeightLb != null
              && "Vehicle mass budget",
            battery.costs.completePackPrice == null && "Complete-pack price",
          ].filter(Boolean);
          return (
            <article key={battery.id} aria-label={`${battery.workhorseTier} package`}>
              <h3>{battery.workhorseTier} — {battery.capacity} kWh nominal</h3>
              <p>{battery.packageDescription} Intended for: {battery.intendedVehicleSegment}.</p>
              {isSelected ? (
                <p className="workhorse-selected-note">
                  Selected package inputs are shown in Configure Battery Pack below.
                </p>
              ) : (
                <details open={expandedPackageId === battery.id}>
                  <summary
                    onClick={(event) => {
                      event.preventDefault();
                      setExpandedPackageId((current) => current === battery.id ? null : battery.id);
                    }}
                  >
                    Configure {battery.workhorseTier} specifications and pricing
                  </summary>
                  {expandedPackageId === battery.id && <>
              <label>
                Classify new entries as
                <select
                  aria-label={`${battery.workhorseTier} classify new entries as`}
                  value={battery.entryStatus ?? "user-provided"}
                  onChange={(event) => onPackageChange(battery.id, "entryStatus", event.target.value)}
                >
                  {BATTERY_ENTRY_STATUSES.map((status) => (
                    <option key={status} value={status}>{status}</option>
                  ))}
                </select>
              </label>
              <ComponentProvenanceFields
                label={`${battery.workhorseTier} component record`}
                provenance={battery}
                onChange={(field, value) => onPackageChange(battery.id, field, value)}
              />
              <label>
                {battery.workhorseTier} battery chemistry
                <select
                  aria-label={`${battery.workhorseTier} battery chemistry`}
                  value={battery.chemistry ?? ""}
                  onChange={(event) => onPackageChange(battery.id, "chemistry", event.target.value || null)}
                >
                  <option value="">Not specified</option>
                  {BATTERY_CHEMISTRIES.map((chemistry) => (
                    <option key={chemistry} value={chemistry}>{chemistry}</option>
                  ))}
                </select>
              </label>
              <ComponentProvenanceFields
                label={`${battery.workhorseTier} chemistry`}
                provenance={battery.specificationProvenance?.chemistry}
                onChange={(field, value) => onPackageChange(battery.id, `specificationProvenance.chemistry.${field}`, value)}
              />
              <div className="battery-configuration-grid">
                {packageFields.map(([path, label, unit]) => {
                  const provenanceKey = provenanceKeyForPath(path);
                  return (
                    <div className="battery-specification-field" key={path}>
                      <NumberInput
                        label={`${battery.workhorseTier} ${label}`}
                        unit={unit}
                        value={getValue(battery, path)}
                        onChange={(value) => onPackageChange(battery.id, path, value)}
                      />
                      <ComponentProvenanceFields
                        label={`${battery.workhorseTier} ${label}`}
                        provenance={battery.specificationProvenance?.[provenanceKey]}
                        onChange={(field, value) => onPackageChange(battery.id, `specificationProvenance.${provenanceKey}.${field}`, value)}
                      />
                    </div>
                  );
                })}
              </div>
              <label>
                Supplier name
                <input
                  aria-label={`${battery.workhorseTier} supplier name`}
                  value={battery.supplier?.name ?? ""}
                  onChange={(event) => onPackageChange(battery.id, "supplier.name", event.target.value || null)}
                />
              </label>
              <label>
                Supplier URL (HTTPS)
                <input
                  aria-label={`${battery.workhorseTier} supplier URL`}
                  type="url"
                  value={battery.supplier?.url ?? ""}
                  onChange={(event) => onPackageChange(battery.id, "supplier.url", event.target.value || null)}
                />
              </label>

              <details>
                <summary>Documented engineer measurement override</summary>
                <p>
                  Attribution and documentation are user-entered and are not credential-verified.
                  An override is applied to screening only when all documentation fields are complete.
                </p>
                <NumberInput
                  label="Override measured pack weight"
                  unit="lb"
                  value={override.packWeightLb}
                  onChange={(value) => onPackageChange(battery.id, "measurementOverride.packWeightLb", value)}
                />
                {[
                  ["engineerName", "Engineer name"],
                  ["engineerCredential", "Qualification / credential claimed"],
                  ["measuredAt", "Measurement date"],
                  ["evidenceUrl", "Supporting documentation URL (HTTPS)"],
                  ["notes", "Measurement / assumption notes"],
                ].map(([key, label]) => (
                  <label key={key}>
                    {label}
                    {key === "notes"
                      ? <textarea
                        aria-label={`${battery.workhorseTier} ${label}`}
                        value={override[key] ?? ""}
                        onChange={(event) => onPackageChange(battery.id, `measurementOverride.${key}`, event.target.value)}
                      />
                      : <input
                        aria-label={`${battery.workhorseTier} ${label}`}
                        type={key === "measuredAt" ? "date" : key === "evidenceUrl" ? "url" : "text"}
                        value={override[key] ?? ""}
                        onChange={(event) => onPackageChange(battery.id, `measurementOverride.${key}`, event.target.value)}
                      />}
                  </label>
                ))}
              </details>
                  </>}
                </details>
              )}

              {!isSelected && (
                <BatteryPackagingReadiness
                  battery={battery}
                  availablePackEnvelope={comparisonInputs.availablePackEnvelope}
                  massBudgetLb={comparisonInputs.batteryWeightBudgetLb}
                  clearanceMm={comparisonInputs.clearanceMm}
                  mountingStatus={comparisonInputs.mountingStatus}
                  mountingNotes={comparisonInputs.mountingNotes}
                  serviceAccessStatus={comparisonInputs.serviceAccessStatus}
                  serviceAccessNotes={comparisonInputs.serviceAccessNotes}
                  enclosureLayout={comparisonInputs.enclosureLayout}
                  installationZones={comparisonInputs.installationZones}
                />
              )}

              <dl>
                <dt>Capacity</dt>
                <dd>{battery.capacity} kWh nominal</dd>
                <dt>Estimated range</dt>
                <dd>{result?.estimatedRangeMiles == null
                  ? "Additional inputs required"
                  : `${result.estimatedRangeMiles} miles`}</dd>
                <dt>Packaging status</dt>
                <dd>{result?.packagingStatus === "unknown"
                  ? "Awaiting dimensions"
                  : result?.packagingStatus || "Awaiting dimensions"}</dd>
                <dt>Weight status</dt>
                <dd>{result?.weightStatus === "unknown"
                  ? "Awaiting vehicle data"
                  : result?.weightStatus || "Awaiting vehicle data"}</dd>
                <dt>Cost status</dt>
                <dd>{battery.costs.completePackPrice == null
                  ? "Additional inputs required"
                  : `Price entered — $${battery.costs.completePackPrice.toLocaleString("en-US")}`}</dd>
              </dl>
              <h4>Next Required Inputs</h4>
              {requiredInputs.length
                ? <ul>{requiredInputs.map((input) => <li key={input}>{input}</li>)}</ul>
                : <p>No additional inputs for these estimates.</p>}
              <details>
                <summary>Details</summary>
                <p>{battery.packageDescription} Intended for: {battery.intendedVehicleSegment}.</p>
                <p>
                  Range uses entered usable capacity and vehicle efficiency. Entered and estimated
                  pack weights are preliminary. Price is not a supplier quote unless documented as one.
                </p>
                <dl>
                  <dt>Pack weight</dt>
                  <dd>{result?.estimatedWeightLb == null
                    ? "Awaiting pack data"
                    : `${result.estimatedWeightLb} lb — ${result.weightBasis}`}</dd>
                  <dt>Complete-pack price provenance</dt>
                  <dd>{battery.specificationProvenance?.completePackPrice?.status === "unknown"
                    ? "Not recorded"
                    : battery.specificationProvenance?.completePackPrice?.status || "Not recorded"}</dd>
                </dl>
              </details>
              {errors.length > 0 && <ul aria-label={`${battery.workhorseTier} validation`}>
                {errors.map((error) => <li key={error} role="alert">{error}</li>)}
              </ul>}
              <button
                type="button"
                disabled={Boolean(result?.blocked) || errors.length > 0}
                onClick={() => {
                  onSelectPackage(battery);
                  setExpandedPackageId(null);
                }}
              >
                Use this reference configuration
              </button>
              {result?.blocked
                ? <p role="alert">Not selectable: entered measurements indicate a potential packaging or mass-budget limitation.</p>
                : <p>Selection does not confirm fitment. See Details before relying on these screening results.</p>}
            </article>
          );
        })}
      </div>
    </section>
  );
}
