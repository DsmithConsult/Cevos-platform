import canonicalVehicles from "../../../data/vehicles.json" with { type: "json" };

const valueOf = (specifications, key) => specifications?.[key]?.value ?? null;

const plannerHintValue = (plannerHints, key) => plannerHints?.[key]?.value ?? null;

const vehicles = canonicalVehicles.map((vehicle) => {
  const { specifications, plannerHints } = vehicle;
  const compactId = vehicle.aliases[0] ?? vehicle.id;

  return {
    id: compactId,
    canonicalId: vehicle.id,
    legacyApiId: vehicle.legacyApiId,
    aliases: vehicle.aliases,
    year: vehicle.year,
    make: vehicle.make,
    model: vehicle.model,
    trim: vehicle.trim,
    drivetrain: valueOf(specifications, "drivetrain"),
    bodyStyle: plannerHintValue(plannerHints, "bodyStyle")
      ?? valueOf(specifications, "bodyStyle"),
    vehicleType: valueOf(specifications, "vehicleType"),
    curbWeightLbs: valueOf(specifications, "curbWeightLbs"),
    payloadCapacityLbs: valueOf(specifications, "payloadCapacityLbs"),
    wheelbaseIn: valueOf(specifications, "wheelbaseIn"),
    lengthIn: valueOf(specifications, "lengthIn"),
    widthIn: valueOf(specifications, "widthIn"),
    heightIn: valueOf(specifications, "heightIn"),
    gvwrLbs: valueOf(specifications, "gvwrLbs"),
    cargoVolumeFt3: valueOf(specifications, "cargoVolumeFt3"),
    doorCount: valueOf(specifications, "doorCount"),
    seatingCapacity: valueOf(specifications, "seatingCapacity"),
    batteryLocation: valueOf(specifications, "batteryLocation"),
    motorLocation: valueOf(specifications, "motorLocation"),
    electronicsLocation: valueOf(specifications, "electronicsLocation"),
    thermalSystemLocation: valueOf(specifications, "thermalSystemLocation"),
    batteryPackagingScore: plannerHintValue(plannerHints, "batteryPackagingScore"),
    motorPackagingScore: plannerHintValue(plannerHints, "motorPackagingScore"),
    conversionDifficulty: plannerHintValue(plannerHints, "conversionDifficulty"),
    recommendedBattery: plannerHintValue(plannerHints, "recommendedBattery"),
    recommendedMotor: plannerHintValue(plannerHints, "recommendedMotor"),
    estimatedRange: plannerHintValue(plannerHints, "estimatedRange"),
    suitabilityScore: plannerHintValue(plannerHints, "suitabilityScore"),
    specifications,
    plannerHints,
    identityProvenance: vehicle.identityProvenance,
    migrationNotes: vehicle.migrationNotes,
  };
});

export default vehicles;
