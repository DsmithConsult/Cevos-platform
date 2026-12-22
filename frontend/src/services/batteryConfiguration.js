import { COMPONENT_ENTRY_STATUSES } from "../data/componentProvenance.js";

export const BATTERY_CHEMISTRIES = ["LFP", "NMC", "Sodium-ion"];
export const BATTERY_ENTRY_STATUSES = COMPONENT_ENTRY_STATUSES;

const numericFields = [
  ["capacity", "Gross capacity"],
  ["usableCapacityKWh", "Usable capacity"],
  ["weightLb", "Pack weight"],
  ["packSpecificEnergyWhKg", "Pack specific energy"],
  ["volumetricEnergyDensityWhL", "Volumetric energy density"],
  ["dimensions.lengthMm", "Pack length"],
  ["dimensions.widthMm", "Pack width"],
  ["dimensions.heightMm", "Pack height"],
  ["voltageV", "Nominal voltage"],
  ["maxDischargePowerKw", "Maximum discharge power"],
  ["charging.acPowerKw", "AC charging power"],
  ["charging.dcPowerKw", "DC charging power"],
  ["charging.maxChargeRateC", "Maximum charge rate"],
  ["costs.cellPrice", "Cell price"],
  ["costs.completePackPrice", "Complete-pack price"],
  ["costs.installedConversionSystemPrice", "Installed conversion-system price"],
  ["warranty.years", "Warranty years"],
  ["warranty.miles", "Warranty miles"],
];

const getAtPath = (object, path) => path.split(".").reduce((value, key) => value?.[key], object);

const setAtPath = (object, path, value) => {
  const keys = path.split(".");
  const result = structuredClone(object);
  let target = result;
  for (const key of keys.slice(0, -1)) target = target[key];
  target[keys.at(-1)] = value;
  return result;
};

const provenanceKeyByPath = {
  capacity: "grossCapacityKWh",
  usableCapacityKWh: "usableCapacityKWh",
  weightLb: "packWeightLb",
  "dimensions.lengthMm": "lengthMm",
  "dimensions.widthMm": "widthMm",
  "dimensions.heightMm": "heightMm",
  voltageV: "voltageV",
  maxDischargePowerKw: "maxDischargePowerKw",
  "charging.acPowerKw": "acPowerKw",
  "charging.dcPowerKw": "dcPowerKw",
  "charging.maxChargeRateC": "maxChargeRateC",
  packSpecificEnergyWhKg: "packSpecificEnergyWhKg",
  volumetricEnergyDensityWhL: "volumetricEnergyDensityWhL",
  "costs.cellPrice": "cellPrice",
  "costs.completePackPrice": "completePackPrice",
  "costs.installedConversionSystemPrice": "installedConversionSystemPrice",
  chemistry: "chemistry",
  "supplier.name": "supplierName",
  "supplier.url": "supplierUrl",
  "exactIdentity.manufacturer": "exactIdentityManufacturer",
  "exactIdentity.modelSku": "exactIdentityModelSku",
  "exactIdentity.datasheetTitle": "exactIdentityDatasheetTitle",
  "exactIdentity.documentRevision": "exactIdentityDocumentRevision",
  "exactIdentity.documentUrl": "exactIdentityDocumentUrl",
  "requirements.bms": "bmsRequirements",
  "requirements.thermalManagement": "thermalRequirements",
  "warranty.years": "warrantyYears",
  "warranty.miles": "warrantyMiles",
};

export const updateBatteryConfiguration = (battery, path, value) => {
  const updated = setAtPath(battery, path, value);
  const provenanceKey = provenanceKeyByPath[path];
  const entryStatus = BATTERY_ENTRY_STATUSES.includes(updated.entryStatus)
    ? updated.entryStatus
    : "user-provided";
  const inputNotes = entryStatus === "estimated"
    ? "User-entered estimate; not independently verified."
    : "Entered by the user; not independently verified.";

  if (provenanceKey) {
    const previous = updated.specificationProvenance[provenanceKey] ?? {};
    updated.specificationProvenance[provenanceKey] = value === null
      ? { ...previous, status: "unknown", notes: null, verificationStatus: "Unreviewed", lastReviewedDate: null }
      : {
        ...previous,
        status: entryStatus,
        notes: inputNotes,
        verificationStatus: "Unreviewed",
        lastReviewedDate: null,
      };
  }
  if (path === "weightLb" && updated.workhorseTier && updated.measurementOverride) {
    updated.measurementOverride = {
      ...updated.measurementOverride,
      packWeightLb: null,
      engineerName: null,
      engineerCredential: null,
      measuredAt: null,
      evidenceUrl: null,
      notes: null,
      applied: false,
      previousPackWeightLb: null,
      previousPackWeightProvenance: null,
    };
  }
  if (path === "capacity") {
    updated.capacity = value;
  } else if (path === "costs.completePackPrice") {
    updated.cost = value;
  } else if (path === "supplier.name" || path === "supplier.url") {
    const hasSupplierDetails = Boolean(updated.supplier.name || updated.supplier.url);
    updated.specificationProvenance.supplier = hasSupplierDetails
      ? { status: entryStatus, notes: inputNotes }
      : { status: "unknown", notes: null };
  } else if (path === "requirements.bms" || path === "requirements.thermalManagement") {
    const requirement = path.endsWith(".bms") ? "bms" : "thermalManagement";
    updated.specificationProvenance[requirement] = value
      ? { status: entryStatus, notes: inputNotes }
      : { status: "unknown", notes: null };
  } else if (path.startsWith("warranty.")) {
    updated.specificationProvenance.warranty = value === null || value === ""
      ? { status: "unknown", notes: null }
      : {
        status: entryStatus,
        notes: entryStatus === "estimated"
          ? "User-entered warranty estimate; not supplier-confirmed."
          : "Warranty terms are user-entered assumptions, not supplier-confirmed terms.",
      };
  }
  return updated;
};

export const invalidateBatteryPackPrice = (battery) => {
  const updated = structuredClone(battery);
  updated.cost = null;
  updated.costs.completePackPrice = null;
  updated.specificationProvenance.completePackPrice = { status: "unknown", notes: null };
  return updated;
};

export const validateBatteryConfiguration = (battery) => {
  const errors = [];
  if (!battery || typeof battery !== "object") return ["Battery configuration is required."];
  if (!BATTERY_CHEMISTRIES.includes(battery.chemistry) && battery.chemistry !== null) {
    errors.push("Chemistry must be LFP, NMC, Sodium-ion, or unknown.");
  }
  if (!BATTERY_ENTRY_STATUSES.includes(battery.entryStatus)) {
    errors.push("New battery values must be classified as user-provided or estimated.");
  }
  if (!Number.isFinite(battery.capacity) || battery.capacity <= 0) {
    errors.push("Gross capacity must be greater than zero.");
  }
  if (battery.usableCapacityKWh !== null
      && (!Number.isFinite(battery.usableCapacityKWh)
        || battery.usableCapacityKWh <= 0
        || battery.usableCapacityKWh > battery.capacity)) {
    errors.push("Usable capacity must be greater than zero and no greater than gross capacity.");
  }
  if (battery.packSpecificEnergyWhKg !== null
      && (!Number.isFinite(battery.packSpecificEnergyWhKg) || battery.packSpecificEnergyWhKg <= 0)) {
    errors.push("Pack specific energy must be greater than zero when provided.");
  }

  for (const [path, label] of numericFields.slice(2)) {
    const value = getAtPath(battery, path);
    if (value !== null && (!Number.isFinite(value) || value < 0)) {
      errors.push(`${label} must be a non-negative number or unknown.`);
    }
  }
  if (battery.weightLb !== null && battery.weightLb <= 0) {
    errors.push("Pack weight must be greater than zero when provided.");
  }
  if (battery.supplier?.url) {
    try {
      if (new URL(battery.supplier.url).protocol !== "https:") {
        errors.push("Supplier URL must use HTTPS.");
      }
    } catch {
      errors.push("Supplier URL must be a valid HTTPS URL.");
    }
  }
  const override = battery.measurementOverride;
  const hasOverrideDetails = override && [
    override.packWeightLb,
    override.engineerName,
    override.engineerCredential,
    override.measuredAt,
    override.evidenceUrl,
    override.notes,
  ].some((value) => value !== null && value !== "");
  if (hasOverrideDetails) {
    if (!override.engineerName?.trim()) errors.push("Documented measurement override requires an engineer name.");
    if (!override.engineerCredential?.trim()) errors.push("Documented measurement override requires an engineer credential.");
    if (!isIsoDate(override.measuredAt)) errors.push("Documented measurement override requires a valid measurement date.");
    if (!isHttpsUrl(override.evidenceUrl)) errors.push("Documented measurement override requires an HTTPS evidence URL.");
    if (!override.notes?.trim()) errors.push("Documented measurement override requires measurement notes.");
  }
  return errors;
};

const isIsoDate = (value) => typeof value === "string"
  && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
  && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;

const isHttpsUrl = (value) => {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
};

export const getBatteryWeightEstimateLb = (battery) => {
  if (Number.isFinite(battery?.weightLb) && battery.weightLb > 0) {
    const provenance = battery.specificationProvenance?.packWeightLb?.status;
    const basis = provenance === "estimated"
      ? "estimated pack weight (not independently verified)"
      : provenance === "legacy-unverified"
        ? "legacy catalog pack weight (unverified)"
        : provenance === "user-provided"
          ? "user-entered pack weight (not independently verified)"
          : "entered pack weight (not independently verified)";
    return { weightLb: battery.weightLb, basis };
  }
  const specificEnergy = battery?.packSpecificEnergyWhKg;
  if (!Number.isFinite(specificEnergy) || specificEnergy <= 0
      || !Number.isFinite(battery?.capacity) || battery.capacity <= 0) {
    return { weightLb: null, basis: "unknown" };
  }
  const weightLb = (battery.capacity * 1000 / specificEnergy) * 2.2046226218;
  return {
    weightLb: Math.round(weightLb * 10) / 10,
    basis: "estimated from user-entered pack specific energy",
  };
};

export const getBatteryRangeEstimate = (battery, milesPerKWh = 3) => {
  const errors = validateBatteryConfiguration(battery);
  if (errors.length || !Number.isFinite(milesPerKWh) || milesPerKWh <= 0) {
    return { miles: null, basis: "invalid", assumptions: errors };
  }
  if (battery.usableCapacityKWh !== null) {
    const estimated = battery.specificationProvenance?.usableCapacityKWh?.status === "estimated";
    return {
      miles: Math.round(battery.usableCapacityKWh * milesPerKWh),
      basis: estimated ? "estimated usable capacity" : "usable capacity",
      assumptions: [
        ...(estimated ? ["Usable capacity is an estimate and is not independently verified."] : []),
        `${milesPerKWh} miles per usable kWh; planning estimate only.`,
      ],
    };
  }
  return {
    miles: Math.round(battery.capacity * milesPerKWh),
    basis: "gross-capacity proxy",
    assumptions: [
      "Usable capacity is unknown; gross capacity is used as a temporary proxy.",
      `${milesPerKWh} miles per kWh is a legacy planning assumption, not measured vehicle efficiency.`,
    ],
  };
};

const fitResult = ({ label, value, limit, unit, provenance }) => {
  if (!Number.isFinite(value) || value <= 0 || !Number.isFinite(limit) || limit <= 0) {
    return {
      label,
      value: Number.isFinite(value) ? value : null,
      limit: Number.isFinite(limit) ? limit : null,
      unit,
      status: "NOT ASSESSED",
      provenance: provenance || "Unknown",
      detail: !Number.isFinite(value) || value <= 0
        ? "Battery value is missing."
        : "Entered available envelope or mass budget is missing.",
    };
  }
  const status = value > limit ? "FAIL" : value === limit ? "MARGINAL" : "PASS";
  return {
    label,
    value,
    limit,
    unit,
    status,
    provenance: provenance || "Unclassified",
    detail: status === "FAIL"
      ? `Battery value exceeds the entered limit by ${(value - limit).toFixed(1)} ${unit}.`
      : status === "MARGINAL"
        ? "Battery value equals the entered limit; no clearance margin is modeled."
        : `Battery value is ${(limit - value).toFixed(1)} ${unit} below the entered limit.`,
  };
};

const getEffectiveEnvelope = (availablePackEnvelope = {}, clearanceMm = {}) => ({
  lengthMm: Number.isFinite(availablePackEnvelope.lengthMm) && Number.isFinite(clearanceMm.lengthMm)
    ? availablePackEnvelope.lengthMm - clearanceMm.lengthMm
    : availablePackEnvelope.lengthMm,
  widthMm: Number.isFinite(availablePackEnvelope.widthMm) && Number.isFinite(clearanceMm.widthMm)
    ? availablePackEnvelope.widthMm - clearanceMm.widthMm
    : availablePackEnvelope.widthMm,
  heightMm: Number.isFinite(availablePackEnvelope.heightMm) && Number.isFinite(clearanceMm.heightMm)
    ? availablePackEnvelope.heightMm - clearanceMm.heightMm
    : availablePackEnvelope.heightMm,
});

export const validatePackagingInputs = (packagingInputs = {}) => {
  const errors = [];
  const clearance = packagingInputs.clearanceMm || {};
  for (const [key, label] of [
    ["lengthMm", "Length clearance"],
    ["widthMm", "Width clearance"],
    ["heightMm", "Height clearance"],
  ]) {
    const value = clearance[key];
    if (value !== null && value !== undefined && (!Number.isFinite(value) || value < 0)) {
      errors.push(`${label} must be a non-negative number or unknown.`);
    }
  }
  if (packagingInputs.mountingStatus && !["unknown", "not-reviewed", "preliminary", "reviewed"].includes(packagingInputs.mountingStatus)) {
    errors.push("Mounting status must be unknown, not-reviewed, preliminary, or reviewed.");
  }
  if (packagingInputs.serviceAccessStatus && !["unknown", "not-reviewed", "preliminary", "reviewed"].includes(packagingInputs.serviceAccessStatus)) {
    errors.push("Service-access status must be unknown, not-reviewed, preliminary, or reviewed.");
  }
  return errors;
};

export const getBatteryPackagingChecks = (battery, availablePackEnvelope = {}, massBudgetLb = null, packagingInputs = {}) => {
  const provenance = battery?.specificationProvenance ?? {};
  const effectiveEnvelope = getEffectiveEnvelope(availablePackEnvelope, packagingInputs.clearanceMm);
  if (packagingInputs?.enclosureLayout === "split-multi-zone") {
    const zones = Array.isArray(packagingInputs.installationZones) ? packagingInputs.installationZones : [];
    const zoneVolumeL = zones.reduce((sum, z) => {
      const l = Number(z?.lengthMm), w = Number(z?.widthMm), h = Number(z?.heightMm);
      return sum + (Number.isFinite(l) && l > 0 && Number.isFinite(w) && w > 0 && Number.isFinite(h) && h > 0 ? (l * w * h) / 1e6 : 0);
    }, 0);
    const pl = Number(battery?.dimensions?.lengthMm);
    const pw = Number(battery?.dimensions?.widthMm);
    const ph = Number(battery?.dimensions?.heightMm);
    const packVolumeL = Number.isFinite(pl) && pl > 0 && Number.isFinite(pw) && pw > 0 && Number.isFinite(ph) && ph > 0
      ? Number(((pl * pw * ph) / 1e6).toFixed(1))
      : null;
    const netVolumeL = zoneVolumeL > 0 ? Number((zoneVolumeL * 0.85).toFixed(1)) : null;
    const dimProvenance = provenance.lengthMm?.status || provenance.widthMm?.status || provenance.heightMm?.status || "estimated";
    return [
      fitResult({
        label: "Split-Zone Volume Fit",
        value: packVolumeL,
        limit: netVolumeL,
        unit: "L",
        provenance: dimProvenance,
      }),
      fitResult({
        label: "Height Fit",
        value: battery?.dimensions?.heightMm,
        limit: effectiveEnvelope.heightMm,
        unit: "mm",
        provenance: provenance.heightMm?.status,
      }),
      fitResult({
        label: "Mass Fit",
        value: battery?.weightLb,
        limit: massBudgetLb,
        unit: "lb",
        provenance: provenance.packWeightLb?.status,
      }),
    ];
  }
  return [
    fitResult({
      label: "Length Fit",
      value: battery?.dimensions?.lengthMm,
      limit: effectiveEnvelope.lengthMm,
      unit: "mm",
      provenance: provenance.lengthMm?.status,
    }),
    fitResult({
      label: "Width Fit",
      value: battery?.dimensions?.widthMm,
      limit: effectiveEnvelope.widthMm,
      unit: "mm",
      provenance: provenance.widthMm?.status,
    }),
    fitResult({
      label: "Height Fit",
      value: battery?.dimensions?.heightMm,
      limit: effectiveEnvelope.heightMm,
      unit: "mm",
      provenance: provenance.heightMm?.status,
    }),
    fitResult({
      label: "Mass Fit",
      value: battery?.weightLb,
      limit: massBudgetLb,
      unit: "lb",
      provenance: provenance.packWeightLb?.status,
    }),
  ];
};

const dimensionsFit = (packDimensions, availableDimensions) => {
  const pack = [packDimensions?.lengthMm, packDimensions?.widthMm, packDimensions?.heightMm];
  const available = [availableDimensions?.lengthMm, availableDimensions?.widthMm, availableDimensions?.heightMm];
  if ([...pack, ...available].some((value) => !Number.isFinite(value) || value <= 0)) return "unknown";
  pack.sort((a, b) => a - b);
  available.sort((a, b) => a - b);
  return pack.every((value, index) => value <= available[index]) ? "within entered envelope" : "potential limitation";
};

export const compareWorkhorsePackages = ({
  packages,
  vehicleEfficiencyMilesPerKWh,
  availablePackEnvelope,
  clearanceMm,
  batteryWeightBudgetLb,
}) => packages.map((battery) => {
  const weight = getBatteryWeightEstimateLb(battery);
  const range = Number.isFinite(battery.usableCapacityKWh)
      && Number.isFinite(vehicleEfficiencyMilesPerKWh)
      && vehicleEfficiencyMilesPerKWh > 0
    ? {
      miles: Math.round(battery.usableCapacityKWh * vehicleEfficiencyMilesPerKWh),
      basis: "usable energy × entered vehicle efficiency",
    }
    : { miles: null, basis: "unknown—enter usable capacity and vehicle efficiency" };
  const packaging = dimensionsFit(battery.dimensions, getEffectiveEnvelope(availablePackEnvelope, clearanceMm));
  const weightStatus = weight.weightLb === null || !Number.isFinite(batteryWeightBudgetLb)
      || batteryWeightBudgetLb <= 0
    ? "unknown"
    : weight.weightLb > batteryWeightBudgetLb
      ? "potential limitation"
      : "within entered budget";
  return {
    battery,
    estimatedWeightLb: weight.weightLb,
    weightBasis: weight.basis,
    estimatedRangeMiles: range.miles,
    rangeBasis: range.basis,
    packagingStatus: packaging,
    weightStatus,
    blocked: packaging === "potential limitation" || weightStatus === "potential limitation",
  };
});

export const updateMeasurementOverride = (battery, path, value) => {
  const updated = setAtPath(battery, `measurementOverride.${path}`, value || null);
  const override = updated.measurementOverride;
  const wasApplied = override.applied === true;
  const isDocumented = Boolean(
    override.engineerName?.trim()
      && override.engineerCredential?.trim()
      && isIsoDate(override.measuredAt)
      && isHttpsUrl(override.evidenceUrl)
      && override.notes?.trim()
  );
  if (isDocumented && override.packWeightLb > 0) {
    if (!wasApplied) {
      override.previousPackWeightLb = battery.weightLb;
      override.previousPackWeightProvenance = structuredClone(
        battery.specificationProvenance.packWeightLb,
      );
    }
    override.applied = true;
    updated.weightLb = override.packWeightLb;
    updated.specificationProvenance.packWeightLb = {
      status: "user-provided",
      notes: `Measured override recorded by ${override.engineerName} (${override.engineerCredential}) on ${override.measuredAt}; documentation: ${override.evidenceUrl}. ${override.notes}`,
    };
  } else if (wasApplied) {
    updated.weightLb = override.previousPackWeightLb;
    updated.specificationProvenance.packWeightLb = structuredClone(
      override.previousPackWeightProvenance,
    );
    override.applied = false;
    override.previousPackWeightLb = null;
    override.previousPackWeightProvenance = null;
  }
  return updated;
};

export const calculateConversionCost = ({
  battery,
  motorCost,
  laborRate,
  laborHours,
  engineeringCost,
  miscellaneousCost,
}) => {
  const packPrice = battery?.costs && Object.hasOwn(battery.costs, "completePackPrice")
    ? battery.costs.completePackPrice
    : battery?.cost ?? null;
  const values = [motorCost, laborRate, laborHours, engineeringCost, miscellaneousCost];
  if (packPrice === null
      || (packPrice !== null && (!Number.isFinite(packPrice) || packPrice < 0))
      || values.some((value) => !Number.isFinite(value) || value < 0)) {
    return {
      completePackPrice: packPrice,
      cellPrice: battery?.costs?.cellPrice ?? null,
      installedConversionSystemPrice: battery?.costs?.installedConversionSystemPrice ?? null,
      conversionEstimate: null,
    };
  }
  return {
    completePackPrice: packPrice,
    cellPrice: battery?.costs?.cellPrice ?? null,
    installedConversionSystemPrice: battery?.costs?.installedConversionSystemPrice ?? null,
    conversionEstimate: packPrice + motorCost + laborRate * laborHours + engineeringCost + miscellaneousCost,
  };
};

export const BATTERY_NUMERIC_FIELDS = numericFields;
