import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

export const PROVENANCE_STATUSES = [
  "verified",
  "estimated",
  "user-provided",
  "legacy-unverified",
  "unknown",
];

const requiredSpecifications = [
  "vehicleType",
  "bodyStyle",
  "drivetrain",
  "wheelbaseIn",
  "lengthIn",
  "widthIn",
  "heightIn",
  "curbWeightLbs",
  "gvwrLbs",
  "frontAxleRatingLbs",
  "rearAxleRatingLbs",
  "seatingCapacity",
  "doorCount",
  "cargoVolumeFt3",
  "horsepower",
  "torqueLbFt",
  "fuelTankGallons",
  "recommendedBatteryKWh",
  "recommendedMotorKW",
  "estimatedRangeMiles",
  "confidenceScore",
  "motorLocation",
  "batteryLocation",
  "electronicsLocation",
  "thermalSystemLocation",
];

const isValidDate = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

const isValidSourceUrl = (value) => {
  if (value === null) return true;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
};
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

export const validateVehicleCatalog = (vehicles) => {
  const errors = [];
  if (!Array.isArray(vehicles)) return ["Catalog root must be an array."];

  const canonicalIds = new Set();
  const legacyIds = new Set();
  const aliases = new Set();
  const aliasRecords = [];
  const variants = new Set();

  const validateProvenance = (provenance, label) => {
    if (!provenance || !PROVENANCE_STATUSES.includes(provenance.provenanceStatus)) {
      errors.push(`${label}: invalid or missing provenanceStatus.`);
      return;
    }
    for (const key of ["sourceUrl", "sourceDescription", "retrievedAt", "notes"]) {
      if (!Object.hasOwn(provenance, key)) errors.push(`${label}: ${key} is required.`);
    }
    if (provenance.sourceUrl !== null && !isValidSourceUrl(provenance.sourceUrl)) {
      errors.push(`${label}: sourceUrl must be an HTTPS URL or null.`);
    }
    if (provenance.retrievedAt !== null && !isValidDate(provenance.retrievedAt)) {
      errors.push(`${label}: retrievedAt must be an ISO date or null.`);
    }
    if (Object.hasOwn(provenance, "value")
        && provenance.provenanceStatus === "unknown"
        && provenance.value !== null) {
      errors.push(`${label}: unknown specifications must have a null value.`);
    }
    if (provenance.provenanceStatus === "verified"
        && (!provenance.sourceUrl || !provenance.sourceDescription || !provenance.retrievedAt)) {
      errors.push(`${label}: verified specifications require a source URL, description, and retrieval date.`);
    }
    if (provenance.provenanceStatus !== "unknown" && !provenance.sourceDescription) {
      errors.push(`${label}: sourceDescription is required unless provenanceStatus is unknown.`);
    }
    if (provenance.sourceDescription !== null && typeof provenance.sourceDescription !== "string") {
      errors.push(`${label}: sourceDescription must be a string or null.`);
    }
    if (provenance.notes !== null && typeof provenance.notes !== "string") {
      errors.push(`${label}: notes must be a string or null.`);
    }
  };

  vehicles.forEach((vehicle, index) => {
    const label = `vehicles[${index}]`;
    if (!vehicle || typeof vehicle !== "object") {
      errors.push(`${label}: record must be an object.`);
      return;
    }
    if (typeof vehicle.id !== "string" || !vehicle.id.trim()) errors.push(`${label}: id is required.`);
    const canonicalIdKey = typeof vehicle.id === "string" ? vehicle.id.toLowerCase() : "";
    if (canonicalIds.has(canonicalIdKey)) errors.push(`${label}: duplicate canonical id "${vehicle.id}".`);
    canonicalIds.add(canonicalIdKey);
    if (!Object.hasOwn(vehicle, "legacyApiId")) {
      errors.push(`${label}: legacyApiId must be present as an integer or null.`);
    } else if (vehicle.legacyApiId !== null) {
      if (!Number.isInteger(vehicle.legacyApiId) || vehicle.legacyApiId <= 0) {
        errors.push(`${label}: legacyApiId must be a positive integer or null.`);
      } else if (legacyIds.has(vehicle.legacyApiId)) {
        errors.push(`${label}: duplicate legacyApiId "${vehicle.legacyApiId}".`);
      }
      legacyIds.add(vehicle.legacyApiId);
    }
    if (typeof vehicle.make !== "string" || !vehicle.make.trim()) errors.push(`${label}: make is required.`);
    if (typeof vehicle.model !== "string" || !vehicle.model.trim()) errors.push(`${label}: model is required.`);
    if (vehicle.trim !== null && typeof vehicle.trim !== "string") {
      errors.push(`${label}: trim must be a string or null.`);
    }
    if (!Number.isInteger(vehicle.year) || vehicle.year < 1886 || vehicle.year > 2100) {
      errors.push(`${label}: year must be an integer between 1886 and 2100.`);
    }
    const variantKey = `${vehicle.make}|${vehicle.model}|${vehicle.year}|${vehicle.trim || ""}`.toLowerCase();
    if (variants.has(variantKey)) errors.push(`${label}: duplicate make/model/year/trim variant.`);
    variants.add(variantKey);
    if (!Array.isArray(vehicle.aliases)) errors.push(`${label}: aliases must be an array.`);
    else {
      for (const alias of vehicle.aliases) {
        if (typeof alias !== "string" || !alias.trim()) {
          errors.push(`${label}: aliases must be non-empty strings.`);
        } else if (aliases.has(alias.toLowerCase())) {
          errors.push(`${label}: duplicate alias "${alias}".`);
        } else {
          aliases.add(alias.toLowerCase());
          aliasRecords.push({ alias, label });
        }
      }
    }
    if (!Array.isArray(vehicle.migrationNotes)
        || vehicle.migrationNotes.some((note) => typeof note !== "string")) {
      errors.push(`${label}: migrationNotes must be an array of strings.`);
    }
    validateProvenance(vehicle.identityProvenance, `${label}.identityProvenance`);

    if (!isRecord(vehicle.specifications)) {
      errors.push(`${label}.specifications must be an object.`);
    }
    for (const key of requiredSpecifications) {
      if (!vehicle.specifications?.[key]) {
        errors.push(`${label}.specifications.${key}: specification record is required.`);
      }
    }
    for (const [key, specification] of Object.entries(isRecord(vehicle.specifications)
      ? vehicle.specifications
      : {})) {
      if (!isRecord(specification)) {
        errors.push(`${label}.specifications.${key}: specification must be an object.`);
        continue;
      }
      if (!Object.hasOwn(specification, "value")) {
        errors.push(`${label}.specifications.${key}: value is required.`);
      }
      if (specification.value !== null && typeof specification.value !== "string"
          && (typeof specification.value !== "number" || !Number.isFinite(specification.value))) {
        errors.push(`${label}.specifications.${key}: value must be a finite number, string, or null.`);
      }
      if (!Object.hasOwn(specification, "unit")
          || (specification.unit !== null && typeof specification.unit !== "string")) {
        errors.push(`${label}.specifications.${key}: unit must be a string or null.`);
      }
      validateProvenance(specification, `${label}.specifications.${key}`);
    }
    if (!isRecord(vehicle.plannerHints)) {
      errors.push(`${label}.plannerHints must be an object.`);
    } else {
      for (const [key, hint] of Object.entries(vehicle.plannerHints)) {
        validateProvenance(hint, `${label}.plannerHints.${key}`);
      }
    }
  });

  for (const { alias, label } of aliasRecords) {
    if (canonicalIds.has(alias.toLowerCase())) {
      errors.push(`${label}: alias "${alias}" collides with a canonical id.`);
    }
  }

  return errors;
};

const scriptUrl = pathToFileURL(process.argv[1] || "");
if (import.meta.url === scriptUrl.href) {
  const file = process.argv[2] || new URL("../../data/vehicles.json", import.meta.url);
  const vehicles = JSON.parse(await readFile(file, "utf8"));
  const errors = validateVehicleCatalog(vehicles);
  if (errors.length) {
    console.error(errors.join("\n"));
    process.exitCode = 1;
  } else {
    console.log(`Validated ${vehicles.length} vehicle variants.`);
  }
}
