import {
  BATTERY_CHEMISTRIES,
  BATTERY_ENTRY_STATUSES,
  validateBatteryConfiguration,
} from "../services/batteryConfiguration";
import ComponentProvenanceFields from "./ComponentProvenanceFields";
import BatteryPackagingReadiness from "./BatteryPackagingReadiness";

const numericInputs = [
  ["capacity", "Gross battery capacity", "kWh"],
  ["usableCapacityKWh", "Usable battery capacity", "kWh"],
  ["weightLb", "Estimated pack weight", "lb"],
  ["dimensions.lengthMm", "Pack length", "mm"],
  ["dimensions.widthMm", "Pack width", "mm"],
  ["dimensions.heightMm", "Pack height", "mm"],
  ["volumetricEnergyDensityWhL", "Volumetric energy density", "Wh/L"],
  ["voltageV", "Nominal voltage", "V"],
  ["maxDischargePowerKw", "Maximum discharge power", "kW"],
  ["charging.acPowerKw", "Maximum AC charging power", "kW"],
  ["charging.dcPowerKw", "Maximum DC charging power", "kW"],
  ["charging.maxChargeRateC", "Maximum charge rate", "C"],
  ["costs.cellPrice", "Cell-only price", "USD"],
  ["costs.completePackPrice", "Complete battery-pack price", "USD"],
  ["costs.installedConversionSystemPrice", "Installed conversion-system price", "USD"],
  ["warranty.years", "Warranty duration", "years"],
  ["warranty.miles", "Warranty mileage", "miles"],
];

const getValue = (object, path) => path.split(".").reduce((value, key) => value?.[key], object);

const provenanceKeyByPath = {
  capacity: "grossCapacityKWh",
  usableCapacityKWh: "usableCapacityKWh",
  weightLb: "packWeightLb",
  packSpecificEnergyWhKg: "packSpecificEnergyWhKg",
  volumetricEnergyDensityWhL: "volumetricEnergyDensityWhL",
  "dimensions.lengthMm": "lengthMm",
  "dimensions.widthMm": "widthMm",
  "dimensions.heightMm": "heightMm",
  voltageV: "voltageV",
  maxDischargePowerKw: "maxDischargePowerKw",
  "charging.acPowerKw": "acPowerKw",
  "charging.dcPowerKw": "dcPowerKw",
  "charging.maxChargeRateC": "maxChargeRateC",
  "costs.cellPrice": "cellPrice",
  "costs.completePackPrice": "completePackPrice",
  "costs.installedConversionSystemPrice": "installedConversionSystemPrice",
  "warranty.years": "warrantyYears",
  "warranty.miles": "warrantyMiles",
};

function NumericField({ battery, path, label, unit, onChange, isDemoBuild }) {
  const value = getValue(battery, path);
  const provenanceKey = provenanceKeyByPath[path] ?? path;
  const status = battery.specificationProvenance?.[provenanceKey]?.status ?? "unknown";
  const provenanceNotes = battery.specificationProvenance?.[provenanceKey]?.notes;
  return (
    <div className="battery-specification-field">
      <label>
        {label} ({unit})
        <input
          aria-label={`${label} (${unit})`}
          type="number"
          min="0"
          step="any"
          disabled={Boolean(battery.workhorseTier && path === "capacity")}
          value={value ?? ""}
          onChange={(event) => {
            const next = event.target.value === "" ? null : Number(event.target.value);
            onChange(path, next);
          }}
        />
        {battery.workhorseTier && path === "capacity"
          && <small>Nominal capacity is fixed for this reference tier.</small>}
        <small>
          {isDemoBuild ? "Sample Baseline" : status === "unknown" ? "Unknown—not specified" : `${status} (not independently verified)`}
          {provenanceNotes ? ` — ${provenanceNotes}` : ""}
        </small>
      </label>
      <ComponentProvenanceFields
        label={label}
        provenance={battery.specificationProvenance?.[provenanceKey]}
        onChange={(field, nextValue) => onChange(`specificationProvenance.${provenanceKey}.${field}`, nextValue)}
      />
    </div>
  );
}

export default function BatteryConfiguration({
  battery,
  evidenceRecords = [],
  packagingInputs = {},
  onChange,
  onNavigate,
  isDemoBuild = false,
}) {
  if (!battery) return null;
  const errors = validateBatteryConfiguration(battery);
  const updateText = (path, value) => onChange(path, value || null);
  const provenanceEditor = (label, key) => (
    <ComponentProvenanceFields
      label={label}
      provenance={battery.specificationProvenance?.[key]}
      onChange={(field, value) => onChange(`specificationProvenance.${key}.${field}`, value)}
    />
  );
  const linkedEvidence = evidenceRecords.filter((record) => (
    record.subject?.system === "Battery"
    && (!record.subject?.componentId || String(record.subject.componentId) === String(battery.id))
  ));

  return (
    <section aria-labelledby="battery-configuration-heading">
      <h3 id="battery-configuration-heading">Configure Battery Pack</h3>
      <p>Blank values remain unknown. User-entered and legacy values are not independently verified.</p>
      <ComponentProvenanceFields
        label="Battery record"
        provenance={battery}
        onChange={(field, value) => onChange(field, value)}
      />
      <BatteryPackagingReadiness
        battery={battery}
        availablePackEnvelope={packagingInputs.availablePackEnvelope}
        massBudgetLb={packagingInputs.batteryWeightBudgetLb}
        clearanceMm={packagingInputs.clearanceMm}
        mountingStatus={packagingInputs.mountingStatus}
        mountingNotes={packagingInputs.mountingNotes}
        serviceAccessStatus={packagingInputs.serviceAccessStatus}
        serviceAccessNotes={packagingInputs.serviceAccessNotes}
        enclosureLayout={packagingInputs.enclosureLayout}
        installationZones={packagingInputs.installationZones}
      />
      <label>
        Classify new entries as
        <select
          aria-label="Classify new battery entries as"
          value={battery.entryStatus ?? "user-provided"}
          onChange={(event) => onChange("entryStatus", event.target.value)}
        >
          {BATTERY_ENTRY_STATUSES.map((status) => (
            <option key={status} value={status}>{status}</option>
          ))}
        </select>
      </label>

      <label>
        Battery chemistry
        <select
          aria-label="Battery chemistry"
          value={battery.chemistry ?? ""}
          onChange={(event) => onChange("chemistry", event.target.value || null)}
        >
          <option value="">Unknown / not specified</option>
          {BATTERY_CHEMISTRIES.map((chemistry) => (
            <option key={chemistry} value={chemistry}>{chemistry}</option>
          ))}
        </select>
        <small>
          {battery.specificationProvenance?.chemistry?.status ?? "unknown"} (not independently verified)
          {battery.specificationProvenance?.chemistry?.notes ? ` — ${battery.specificationProvenance.chemistry.notes}` : ""}
        </small>
      </label>
      {provenanceEditor("Battery chemistry", "chemistry")}

      <div className="battery-configuration-grid">
        {numericInputs.map(([path, label, unit]) => (
          <NumericField
            key={path}
            battery={battery}
            path={path}
            label={label}
            unit={unit}
            onChange={onChange}
            isDemoBuild={isDemoBuild}
          />
        ))}
      </div>

      <h4>Supplier and requirements</h4>
      <div className="battery-configuration-grid">
        <label>
          Supplier name
          <input
            aria-label="Battery supplier name"
            value={battery.supplier?.name ?? ""}
            onChange={(event) => updateText("supplier.name", event.target.value)}
          />
        </label>
        {provenanceEditor("Supplier name", "supplierName")}
        <label>
          Supplier information URL (HTTPS)
          <input
            aria-label="Battery supplier URL"
            type="url"
            value={battery.supplier?.url ?? ""}
            onChange={(event) => updateText("supplier.url", event.target.value)}
          />
        </label>
        {provenanceEditor("Supplier URL", "supplierUrl")}
        <h4>Exact component identity</h4>
        <label>
          Manufacturer
          <input aria-label="Battery manufacturer" value={battery.exactIdentity?.manufacturer ?? ""} onChange={(event) => updateText("exactIdentity.manufacturer", event.target.value)} />
        </label>
        {provenanceEditor("Battery manufacturer", "exactIdentityManufacturer")}
        <label>
          Exact model / SKU
          <input aria-label="Battery exact model or SKU" value={battery.exactIdentity?.modelSku ?? ""} onChange={(event) => updateText("exactIdentity.modelSku", event.target.value)} />
        </label>
        {provenanceEditor("Battery exact model or SKU", "exactIdentityModelSku")}
        <label>
          Datasheet title
          <input aria-label="Battery datasheet title" value={battery.exactIdentity?.datasheetTitle ?? ""} onChange={(event) => updateText("exactIdentity.datasheetTitle", event.target.value)} />
        </label>
        {provenanceEditor("Battery datasheet title", "exactIdentityDatasheetTitle")}
        <label>
          Document revision
          <input aria-label="Battery document revision" value={battery.exactIdentity?.documentRevision ?? ""} onChange={(event) => updateText("exactIdentity.documentRevision", event.target.value)} />
        </label>
        {provenanceEditor("Battery document revision", "exactIdentityDocumentRevision")}
        <label>
          Datasheet URL (HTTPS)
          <input aria-label="Battery datasheet URL" type="url" value={battery.exactIdentity?.documentUrl ?? ""} onChange={(event) => updateText("exactIdentity.documentUrl", event.target.value)} />
        </label>
        {provenanceEditor("Battery datasheet URL", "exactIdentityDocumentUrl")}
        <label>
          Battery management system requirements
          <textarea
            aria-label="Battery management system requirements"
            value={battery.requirements?.bms ?? ""}
            onChange={(event) => updateText("requirements.bms", event.target.value)}
          />
        </label>
        {provenanceEditor("BMS requirements", "bmsRequirements")}
        <label>
          Thermal management requirements
          <textarea
            aria-label="Thermal management requirements"
            value={battery.requirements?.thermalManagement ?? ""}
            onChange={(event) => updateText("requirements.thermalManagement", event.target.value)}
          />
        </label>
        {provenanceEditor("Thermal requirements", "thermalRequirements")}
        <label>
          Warranty assumptions / supplier terms
          <textarea
            aria-label="Warranty assumptions"
            value={battery.warranty?.assumptions ?? ""}
            onChange={(event) => updateText("warranty.assumptions", event.target.value)}
          />
        </label>
      </div>

      <section className="component-evidence-links" aria-labelledby="battery-evidence-links-heading">
        <h4 id="battery-evidence-links-heading">Evidence Links</h4>
        {linkedEvidence.length ? (
          <ul>{linkedEvidence.map((record) => (
            <li key={record.evidenceId}>
              <strong>{record.requirementId}</strong> · {record.verificationStatus} · {record.source?.locator || "No locator"}
            </li>
          ))}</ul>
        ) : <p>No evidence records are linked to this battery.</p>}
        {onNavigate && <button type="button" onClick={() => onNavigate("evidence")}>Review Evidence</button>}
      </section>

      <ul aria-label="Battery configuration validation">
        {errors.length
          ? errors.map((error) => <li key={error} role="alert">{error}</li>)
          : <li>Battery configuration values are valid; unspecified values remain unknown.</li>}
      </ul>
      <p>
        Pricing scopes are separate. Cell price is not a pack price; complete-pack price is used in the
        component estimate; installed conversion-system price is shown separately.
      </p>
    </section>
  );
}
