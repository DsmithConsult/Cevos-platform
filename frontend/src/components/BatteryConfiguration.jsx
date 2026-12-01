import {
  BATTERY_CHEMISTRIES,
  BATTERY_ENTRY_STATUSES,
  validateBatteryConfiguration,
} from "../services/batteryConfiguration";

const numericInputs = [
  ["capacity", "Gross battery capacity", "kWh"],
  ["usableCapacityKWh", "Usable battery capacity", "kWh"],
  ["weightLb", "Estimated pack weight", "lb"],
  ["dimensions.lengthMm", "Pack length", "mm"],
  ["dimensions.widthMm", "Pack width", "mm"],
  ["dimensions.heightMm", "Pack height", "mm"],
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

function NumericField({ battery, path, label, unit, onChange }) {
  const value = getValue(battery, path);
  const provenanceKey = path === "capacity" ? "grossCapacityKWh"
    : path === "weightLb" ? "packWeightLb"
      : path.startsWith("dimensions.") ? path.split(".")[1]
        : path.startsWith("charging.") ? path.split(".")[1]
          : path.startsWith("costs.") ? path.split(".")[1]
            : path;
  const status = battery.specificationProvenance?.[provenanceKey]?.status ?? "unknown";
  return (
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
      <small>{status === "unknown" ? "Unknown—not specified" : `${status} (not independently verified)`}</small>
    </label>
  );
}

export default function BatteryConfiguration({ battery, onChange }) {
  if (!battery) return null;
  const errors = validateBatteryConfiguration(battery);
  const updateText = (path, value) => onChange(path, value || null);

  return (
    <section aria-labelledby="battery-configuration-heading">
      <h3 id="battery-configuration-heading">Configure Battery Pack</h3>
      <p>Blank values remain unknown. User-entered and legacy values are not independently verified.</p>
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
        <small>{battery.specificationProvenance?.chemistry?.status ?? "unknown"} (not independently verified)</small>
      </label>

      <div className="battery-configuration-grid">
        {numericInputs.map(([path, label, unit]) => (
          <NumericField
            key={path}
            battery={battery}
            path={path}
            label={label}
            unit={unit}
            onChange={onChange}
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
        <label>
          Supplier information URL (HTTPS)
          <input
            aria-label="Battery supplier URL"
            type="url"
            value={battery.supplier?.url ?? ""}
            onChange={(event) => updateText("supplier.url", event.target.value)}
          />
        </label>
        <label>
          Battery management system requirements
          <textarea
            aria-label="Battery management system requirements"
            value={battery.requirements?.bms ?? ""}
            onChange={(event) => updateText("requirements.bms", event.target.value)}
          />
        </label>
        <label>
          Thermal management requirements
          <textarea
            aria-label="Thermal management requirements"
            value={battery.requirements?.thermalManagement ?? ""}
            onChange={(event) => updateText("requirements.thermalManagement", event.target.value)}
          />
        </label>
        <label>
          Warranty assumptions / supplier terms
          <textarea
            aria-label="Warranty assumptions"
            value={battery.warranty?.assumptions ?? ""}
            onChange={(event) => updateText("warranty.assumptions", event.target.value)}
          />
        </label>
      </div>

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
