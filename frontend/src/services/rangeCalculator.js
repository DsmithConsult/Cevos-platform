export const DEFAULT_RANGE_INPUTS = Object.freeze({
  energyConsumptionKWhPerMile: null,
  efficiencySource: "estimated",
  efficiencySourceNotes: "",
  efficiencySourceUrl: "",
  vehicleWeightLb: null,
  batteryWeightLb: null,
  referenceVehicleWeightLb: null,
  rollingResistanceSharePercent: null,
  rollingResistanceAdjustmentPercent: null,
  aerodynamicEnergySharePercent: null,
  aerodynamicAdjustmentPercent: null,
  drivetrainEnergySharePercent: null,
  referenceMotorEfficiencyPercent: null,
  motorEfficiencyPercent: null,
  referenceInverterEfficiencyPercent: null,
  inverterEfficiencyPercent: null,
  hvacAccessoryKWhPerMile: null,
  temperatureAdjustmentPercent: null,
  targetMinRangeMiles: 200,
  targetMaxRangeMiles: 300,
  conservativeConsumptionIncreasePercent: 15,
  optimisticConsumptionDecreasePercent: 10,
});

const isEntered = (value) => Number.isFinite(value);
const percentValue = (value) => isEntered(value) ? value / 100 : null;

const validateInputs = (inputs) => {
  const errors = [];
  if (!isEntered(inputs.energyConsumptionKWhPerMile)
      || inputs.energyConsumptionKWhPerMile <= 0) {
    errors.push("Enter expected energy consumption greater than zero kWh per mile.");
  }
  if (!["estimated", "measured"].includes(inputs.efficiencySource)) {
    errors.push("Classify energy consumption as estimated or measured.");
  }

  const sharePercentFields = [
    ["rollingResistanceSharePercent", 100],
    ["aerodynamicEnergySharePercent", 100],
    ["drivetrainEnergySharePercent", 100],
  ];
  for (const [field, maximum] of sharePercentFields) {
    const value = inputs[field];
    if (value !== null && (!isEntered(value) || value < 0 || value > maximum)) {
      errors.push(`${field} must be between zero and ${maximum} when provided.`);
    }
  }
  const efficiencyPercentFields = [
    ["referenceMotorEfficiencyPercent", 100],
    ["motorEfficiencyPercent", 100],
    ["referenceInverterEfficiencyPercent", 100],
    ["inverterEfficiencyPercent", 100],
  ];
  for (const [field, maximum] of efficiencyPercentFields) {
    const value = inputs[field];
    if (value !== null && (!isEntered(value) || value <= 0 || value > maximum)) {
      errors.push(`${field} must be greater than zero and no more than ${maximum} when provided.`);
    }
  }

  const nonNegativeFields = [
    "vehicleWeightLb",
    "batteryWeightLb",
    "referenceVehicleWeightLb",
    "hvacAccessoryKWhPerMile",
    "conservativeConsumptionIncreasePercent",
    "optimisticConsumptionDecreasePercent",
  ];
  for (const field of nonNegativeFields) {
    const value = inputs[field];
    if (value !== null && (!isEntered(value) || value < 0)) {
      errors.push(`${field} must be a non-negative number when provided.`);
    }
  }
  if (inputs.targetMinRangeMiles !== null && (!isEntered(inputs.targetMinRangeMiles) || inputs.targetMinRangeMiles <= 0)) {
    errors.push("targetMinRangeMiles must be greater than zero when provided.");
  }
  if (inputs.targetMaxRangeMiles !== null && (!isEntered(inputs.targetMaxRangeMiles) || inputs.targetMaxRangeMiles <= 0)) {
    errors.push("targetMaxRangeMiles must be greater than zero when provided.");
  }
  if (isEntered(inputs.targetMinRangeMiles) && isEntered(inputs.targetMaxRangeMiles) && inputs.targetMinRangeMiles > inputs.targetMaxRangeMiles) {
    errors.push("targetMinRangeMiles cannot exceed targetMaxRangeMiles.");
  }
  if (inputs.conservativeConsumptionIncreasePercent > 100
      || inputs.optimisticConsumptionDecreasePercent > 100) {
    errors.push("Scenario consumption adjustments cannot exceed 100%.");
  }
  for (const field of ["rollingResistanceAdjustmentPercent", "aerodynamicAdjustmentPercent", "temperatureAdjustmentPercent"]) {
    const value = inputs[field];
    if (value !== null && (!isEntered(value) || value <= -100)) {
      errors.push(`${field} must be greater than -100% when provided.`);
    }
  }
  if (inputs.efficiencySourceUrl) {
    try {
      if (new URL(inputs.efficiencySourceUrl).protocol !== "https:") {
        errors.push("Energy consumption source URL must use HTTPS.");
      }
    } catch {
      errors.push("Energy consumption source URL must be a valid HTTPS URL.");
    }
  }
  return errors;
};

const getAdjustedConsumption = (inputs) => {
  let consumption = inputs.energyConsumptionKWhPerMile;
  const assumptions = [];

  const massInputsAvailable = isEntered(inputs.vehicleWeightLb)
    && isEntered(inputs.batteryWeightLb)
    && isEntered(inputs.referenceVehicleWeightLb)
    && inputs.referenceVehicleWeightLb > 0;
  if (massInputsAvailable && isEntered(inputs.rollingResistanceSharePercent)
      && isEntered(inputs.rollingResistanceAdjustmentPercent)) {
    const rollingShare = percentValue(inputs.rollingResistanceSharePercent);
    const massRatio = (inputs.vehicleWeightLb + inputs.batteryWeightLb)
      / inputs.referenceVehicleWeightLb;
    const rollingFactor = 1 + percentValue(inputs.rollingResistanceAdjustmentPercent);
    const multiplier = 1 + rollingShare * (massRatio * rollingFactor - 1);
    consumption *= multiplier;
    assumptions.push(
      `Rolling-resistance mass adjustment uses ${inputs.vehicleWeightLb} lb vehicle mass + ${inputs.batteryWeightLb} lb battery mass versus ${inputs.referenceVehicleWeightLb} lb reference mass; rolling share ${inputs.rollingResistanceSharePercent}% and rolling-resistance change ${inputs.rollingResistanceAdjustmentPercent}%.`,
    );
  } else {
    assumptions.push("Vehicle-mass / rolling-resistance adjustment not applied; required reference mass, vehicle mass, battery mass, rolling share, and resistance change were not all entered.");
  }

  if (isEntered(inputs.aerodynamicEnergySharePercent)
      && isEntered(inputs.aerodynamicAdjustmentPercent)) {
    const multiplier = 1
      + percentValue(inputs.aerodynamicEnergySharePercent)
      * percentValue(inputs.aerodynamicAdjustmentPercent);
    consumption *= multiplier;
    assumptions.push(
      `Aerodynamic adjustment uses ${inputs.aerodynamicEnergySharePercent}% of baseline consumption and a ${inputs.aerodynamicAdjustmentPercent}% aerodynamic-energy change.`,
    );
  } else {
    assumptions.push("Aerodynamic adjustment not applied; aerodynamic energy share and change were not both entered.");
  }

  const drivetrainInputsAvailable = [
    inputs.drivetrainEnergySharePercent,
    inputs.referenceMotorEfficiencyPercent,
    inputs.motorEfficiencyPercent,
    inputs.referenceInverterEfficiencyPercent,
    inputs.inverterEfficiencyPercent,
  ].every(isEntered);
  if (drivetrainInputsAvailable) {
    const referenceDrivetrain = percentValue(inputs.referenceMotorEfficiencyPercent)
      * percentValue(inputs.referenceInverterEfficiencyPercent);
    const configuredDrivetrain = percentValue(inputs.motorEfficiencyPercent)
      * percentValue(inputs.inverterEfficiencyPercent);
    const drivetrainShare = percentValue(inputs.drivetrainEnergySharePercent);
    consumption *= 1 + drivetrainShare * (referenceDrivetrain / configuredDrivetrain - 1);
    assumptions.push(
      `Drivetrain adjustment uses ${inputs.drivetrainEnergySharePercent}% traction share; motor efficiency ${inputs.motorEfficiencyPercent}% (reference ${inputs.referenceMotorEfficiencyPercent}%) and inverter efficiency ${inputs.inverterEfficiencyPercent}% (reference ${inputs.referenceInverterEfficiencyPercent}%).`,
    );
  } else {
    assumptions.push("Motor/inverter efficiency adjustment not applied; traction share and both reference/current efficiency pairs were not all entered.");
  }

  if (isEntered(inputs.hvacAccessoryKWhPerMile)) {
    consumption += inputs.hvacAccessoryKWhPerMile;
    assumptions.push(`HVAC and accessory energy added: ${inputs.hvacAccessoryKWhPerMile} kWh/mile.`);
  } else {
    assumptions.push("HVAC/accessory energy not included; no value was entered.");
  }

  if (isEntered(inputs.temperatureAdjustmentPercent)) {
    consumption *= 1 + percentValue(inputs.temperatureAdjustmentPercent);
    assumptions.push(`Temperature-related consumption adjustment: ${inputs.temperatureAdjustmentPercent}%.`);
  } else {
    assumptions.push("Temperature-related adjustment not applied; no value was entered.");
  }

  return { consumptionKWhPerMile: consumption, assumptions };
};

export const calculateRangeScenarios = (battery, providedInputs = {}) => {
  const inputs = { ...DEFAULT_RANGE_INPUTS, ...providedInputs };
  const validationErrors = validateInputs(inputs);
  const usableCapacity = battery?.usableCapacityKWh;
  if (!Number.isFinite(usableCapacity) || usableCapacity <= 0) {
    validationErrors.push("Usable battery capacity is required; gross capacity is not substituted.");
  } else if (Number.isFinite(battery?.capacity) && usableCapacity > battery.capacity) {
    validationErrors.push("Usable battery capacity cannot exceed gross battery capacity.");
  }
  const errors = [...new Set(validationErrors)];
  if (errors.length) {
    return {
      status: "incomplete",
      errors,
      scenarios: { conservative: null, expected: null, optimistic: null },
      assumptions: [],
    };
  }

  const adjusted = getAdjustedConsumption(inputs);
  if (!Number.isFinite(adjusted.consumptionKWhPerMile) || adjusted.consumptionKWhPerMile <= 0) {
    return {
      status: "invalid",
      errors: ["Adjusted energy consumption must be greater than zero."],
      scenarios: { conservative: null, expected: null, optimistic: null },
      assumptions: adjusted.assumptions,
    };
  }

  const conservativeConsumption = adjusted.consumptionKWhPerMile
    * (1 + inputs.conservativeConsumptionIncreasePercent / 100);
  const optimisticConsumption = adjusted.consumptionKWhPerMile
    * (1 - inputs.optimisticConsumptionDecreasePercent / 100);
  if (optimisticConsumption <= 0) {
    return {
      status: "invalid",
      errors: ["Optimistic scenario energy consumption must be greater than zero."],
      scenarios: { conservative: null, expected: null, optimistic: null },
      assumptions: adjusted.assumptions,
    };
  }
  const range = (consumption) => Math.round(usableCapacity / consumption);
  const expectedRangeMiles = range(adjusted.consumptionKWhPerMile);
  const conservativeRangeMiles = range(conservativeConsumption);
  const minGoal = isEntered(inputs.targetMinRangeMiles) ? inputs.targetMinRangeMiles : 200;
  const maxGoal = isEntered(inputs.targetMaxRangeMiles) ? inputs.targetMaxRangeMiles : 300;
  const requiredUsableKWhForMin = Number((minGoal * adjusted.consumptionKWhPerMile).toFixed(1));
  const requiredUsableKWhConservative = Number((minGoal * conservativeConsumption).toFixed(1));
  const shortfallMiles = Math.max(0, minGoal - expectedRangeMiles);
  let goalStatus = "meets-target";
  if (expectedRangeMiles < minGoal) goalStatus = "below-minimum";
  else if (expectedRangeMiles > maxGoal) goalStatus = "above-target";
  return {
    rangeGoal: {
      minMiles: minGoal,
      maxMiles: maxGoal,
      status: goalStatus,
      meetsMinimumExpected: expectedRangeMiles >= minGoal,
      meetsMinimumConservative: conservativeRangeMiles >= minGoal,
      shortfallMiles,
      requiredUsableKWhForMin,
      requiredUsableKWhConservative,
    },
    status: "calculated",
    energyConsumptionKWhPerMile: adjusted.consumptionKWhPerMile,
    efficiencySource: inputs.efficiencySource,
    usableCapacityKWh: usableCapacity,
    scenarios: {
      conservative: {
        rangeMiles: range(conservativeConsumption),
        consumptionKWhPerMile: conservativeConsumption,
      },
      expected: {
        rangeMiles: range(adjusted.consumptionKWhPerMile),
        consumptionKWhPerMile: adjusted.consumptionKWhPerMile,
      },
      optimistic: {
        rangeMiles: range(optimisticConsumption),
        consumptionKWhPerMile: optimisticConsumption,
      },
    },
    assumptions: [
      `Base consumption is classified as ${inputs.efficiencySource}; entered value ${inputs.energyConsumptionKWhPerMile} kWh/mile.`,
      ...adjusted.assumptions,
      `Conservative scenario increases adjusted consumption by ${inputs.conservativeConsumptionIncreasePercent}%.`,
      `Optimistic scenario decreases adjusted consumption by ${inputs.optimisticConsumptionDecreasePercent}%.`,
      "Range is usable battery energy divided by adjusted energy consumption; scenarios are planning estimates, not guaranteed real-world range.",
    ],
  };
};
