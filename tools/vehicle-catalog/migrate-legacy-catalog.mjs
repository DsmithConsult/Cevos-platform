import { readFile, writeFile } from "node:fs/promises";
import { validateVehicleCatalog } from "./validate-vehicles.mjs";

const root = new URL("../../", import.meta.url);
const readJson = async (path) => JSON.parse(await readFile(new URL(path, root), "utf8"));
const existingCatalog = await readJson("data/vehicles.json");
if (existingCatalog.length > 0 && existingCatalog[0].specifications) {
  const errors = validateVehicleCatalog(existingCatalog);
  if (errors.length) throw new Error(`Canonical catalog validation failed:\n${errors.join("\n")}`);
  console.log(`${process.argv.includes("--write") ? "Already canonical" : "Dry run: already canonical"}: validated ${existingCatalog.length} vehicle variants.`);
  process.exit(0);
}
const parseLiteral = (literal) => {
  const value = literal.trim().replace(/,$/, "");
  if (value.startsWith('"')) return JSON.parse(value);
  if (value === "null") return null;
  if (/^-?\d+(?:\.\d+)?m?$/.test(value)) return Number(value.replace(/m$/, ""));
  return value;
};

const parseLegacyBackendVehicles = (source) => [...source.matchAll(/new Vehicle\s*\{([\s\S]*?)\n\s{8}\}/g)]
  .map(([, block]) => {
    const values = {};
    for (const [, key, literal] of block.matchAll(/^\s{12}(\w+)\s*=\s*(.+?),?\s*$/gm)) {
      values[key] = parseLiteral(literal);
    }
    return {
      ...values,
      make: values.Make,
      model: values.Model,
      year: values.Year,
    };
  });

const specificationDefinitions = {
  vehicleType: ["text", "vehicle type"],
  bodyStyle: ["text", "body style"],
  drivetrain: ["text", "drivetrain"],
  wheelbaseIn: ["in", "wheelbase"],
  lengthIn: ["in", "length"],
  widthIn: ["in", "width"],
  heightIn: ["in", "height"],
  curbWeightLbs: ["lb", "curb weight"],
  gvwrLbs: ["lb", "gross vehicle weight rating"],
  frontAxleRatingLbs: ["lb", "front axle rating"],
  rearAxleRatingLbs: ["lb", "rear axle rating"],
  seatingCapacity: ["seats", "seating capacity"],
  doorCount: ["doors", "door count"],
  cargoVolumeFt3: ["ft3", "cargo volume"],
  horsepower: ["hp", "horsepower"],
  torqueLbFt: ["lb-ft", "torque"],
  fuelTankGallons: ["gal", "fuel tank capacity"],
  recommendedBatteryKWh: ["kWh", "legacy recommended battery capacity"],
  recommendedMotorKW: ["kW", "legacy recommended motor power"],
  estimatedRangeMiles: ["mi", "legacy estimated range"],
  confidenceScore: ["score", "legacy confidence score"],
  motorLocation: ["text", "motor location"],
  batteryLocation: ["text", "battery location"],
  electronicsLocation: ["text", "electronics location"],
  thermalSystemLocation: ["text", "thermal system location"],
};

const legacySpecification = (value, description, notes = null) => ({
  value: value ?? null,
  unit: description[0],
  provenanceStatus: value === null || value === undefined ? "unknown" : "legacy-unverified",
  sourceUrl: null,
  sourceDescription: value === null || value === undefined
    ? "No value was available in the legacy catalogs."
    : "Migrated from an existing C-EVOS catalog; the original source was not recorded.",
  retrievedAt: null,
  notes: notes || (value === null || value === undefined
    ? null
    : "Legacy catalog value retained for compatibility; verify against a vehicle-specific source before relying on it."),
});

const legacyIdentity = () => ({
  provenanceStatus: "legacy-unverified",
  sourceUrl: null,
  sourceDescription: "Migrated from existing C-EVOS catalogs; the original source was not recorded.",
  retrievedAt: null,
  notes: "Identity retained for ID and workflow compatibility; verify year and trim against vehicle documentation.",
});

const getByIdentity = (records, identity) => records.find((record) => (
  record.make.toLowerCase() === identity.make.toLowerCase()
  && record.model.toLowerCase() === identity.model.toLowerCase()
  && Number(record.year) === Number(identity.year)
));

const frontendVehiclesModule = await import(new URL("frontend/src/data/vehicles.js", root));
const frontendVehicles = frontendVehiclesModule.default;
const legacyJsonVehicles = await readJson("data/vehicles.json");
const qx60Reference = await readJson("data/infiniti-qx60-2017.json");
const backendSource = await readFile(
  new URL("backend/Cevos.Api/Data/CatalogDataStore.cs", root),
  "utf8"
);
const backendVehicles = parseLegacyBackendVehicles(backendSource);
const sourceDescriptionByKey = new Map([
  ["backend", "Existing .NET API vehicle catalog; original specification sources were not recorded."],
  ["planner", "Existing frontend planner catalog; original specification sources were not recorded."],
  ["reference", "Existing QX60 reference file; source URL and retrieval date were not recorded."],
]);

const canonicalVehicles = legacyJsonVehicles.map((legacyJson) => {
  const planner = getByIdentity(frontendVehicles, legacyJson);
  const backend = getByIdentity(backendVehicles, legacyJson);
  if (!planner || !backend) {
    throw new Error(`Could not reconcile all legacy catalogs for ${legacyJson.make} ${legacyJson.model} ${legacyJson.year}.`);
  }

  const values = {
    vehicleType: backend.VehicleType,
    bodyStyle: backend.BodyStyle,
    drivetrain: backend.DriveType,
    wheelbaseIn: backend.WheelbaseIn,
    lengthIn: backend.LengthIn,
    widthIn: backend.WidthIn,
    heightIn: backend.HeightIn,
    curbWeightLbs: backend.CurbWeightLbs,
    gvwrLbs: backend.GVWRLbs,
    frontAxleRatingLbs: null,
    rearAxleRatingLbs: null,
    seatingCapacity: backend.SeatingCapacity,
    doorCount: backend.DoorCount,
    cargoVolumeFt3: backend.CargoVolumeFt3,
    horsepower: backend.Horsepower,
    torqueLbFt: backend.TorqueLbFt,
    fuelTankGallons: backend.FuelTankGallons,
    recommendedBatteryKWh: backend.RecommendedBatteryKWh,
    recommendedMotorKW: backend.RecommendedMotorKW,
    estimatedRangeMiles: backend.EstimatedRangeMiles,
    confidenceScore: backend.ConfidenceScore,
    motorLocation: backend.MotorLocation,
    batteryLocation: backend.BatteryLocation,
    electronicsLocation: backend.ElectronicsLocation,
    thermalSystemLocation: backend.ThermalSystemLocation,
  };
  const plannerHints = {
    bodyStyle: planner.bodyStyle,
    batteryPackagingScore: planner.batteryPackagingScore,
    motorPackagingScore: planner.motorPackagingScore,
    conversionDifficulty: planner.conversionDifficulty,
    recommendedBattery: planner.recommendedBattery,
    recommendedMotor: planner.recommendedMotor,
    estimatedRange: planner.estimatedRange,
    suitabilityScore: planner.suitabilityScore,
  };
  const qxReferenceMatches = legacyJson.id === qx60Reference.id;
  const bodyStyleConflict = planner.bodyStyle !== backend.BodyStyle;

  const specifications = Object.fromEntries(
    Object.entries(specificationDefinitions).map(([key, description]) => {
      let note = null;
      if (key === "bodyStyle" && bodyStyleConflict) {
        note = `Legacy planner catalog records "${planner.bodyStyle}" while the API catalog records "${backend.BodyStyle}"; neither value has a recorded source. The API value is retained here.`;
      }
      if (qxReferenceMatches && key === "curbWeightLbs"
          && qx60Reference.curbWeightLbs !== values.curbWeightLbs) {
        note = `Legacy sources disagree: API catalog has ${values.curbWeightLbs} lb and QX60 reference file has ${qx60Reference.curbWeightLbs} lb; neither source URL was recorded.`;
      }
      if (qxReferenceMatches && key === "wheelbaseIn"
          && qx60Reference.wheelbaseIn !== values.wheelbaseIn) {
        note = `Legacy sources disagree on wheelbase (${values.wheelbaseIn} vs ${qx60Reference.wheelbaseIn} in); neither source URL was recorded.`;
      }
      return [key, legacySpecification(values[key], description, note)];
    })
  );
  const plannerHintSpecifications = Object.fromEntries(
    Object.entries(plannerHints).map(([key, value]) => [
      key,
      legacySpecification(value, ["text", key], key === "bodyStyle" && bodyStyleConflict
        ? `Legacy planner value retained separately from API value "${backend.BodyStyle}" to preserve the existing planner display.`
        : null),
    ])
  );

  return {
    id: legacyJson.id,
    legacyApiId: backend.Id,
    aliases: [...new Set([planner.id, legacyJson.id].filter((alias) => alias !== legacyJson.id))],
    make: backend.Make,
    model: backend.Model,
    year: backend.Year,
    trim: backend.Trim,
    identityProvenance: legacyIdentity(),
    specifications,
    plannerHints: plannerHintSpecifications,
    migrationNotes: [
      sourceDescriptionByKey.get("backend"),
      sourceDescriptionByKey.get("planner"),
      ...(bodyStyleConflict ? [`Legacy body-style conflict: planner="${planner.bodyStyle}", API="${backend.BodyStyle}".`] : []),
      ...(qxReferenceMatches ? [sourceDescriptionByKey.get("reference")] : []),
    ],
  };
});

const outputUrl = new URL("data/vehicles.json", root);
if (process.argv.includes("--write")) {
  await writeFile(outputUrl, `${JSON.stringify(canonicalVehicles, null, 2)}\n`);
  console.log(`Migrated ${canonicalVehicles.length} vehicle variants to ${outputUrl.pathname}.`);
} else {
  console.log(`Dry run: reconciled ${canonicalVehicles.length} vehicle variants.`);
  console.log("Run with --write to replace data/vehicles.json after reviewing this migration.");
}
