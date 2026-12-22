import assert from "node:assert/strict";
import test from "node:test";
import batteries from "../data/batteries.js";
import {
  calculateRangeScenarios,
  DEFAULT_RANGE_INPUTS,
} from "./rangeCalculator.js";

const makeInputs = (overrides = {}) => ({
  ...DEFAULT_RANGE_INPUTS,
  energyConsumptionKWhPerMile: 0.3,
  ...overrides,
});

test("range formula produces known conservative, expected, and optimistic examples", () => {
  const battery = {
    ...batteries.find((item) => item.id === "75kwh"),
    usableCapacityKWh: 60,
  };
  const result = calculateRangeScenarios(battery, makeInputs());
  assert.equal(result.status, "calculated");
  assert.deepEqual(result.scenarios, {
    conservative: { rangeMiles: 174, consumptionKWhPerMile: 0.345 },
    expected: { rangeMiles: 200, consumptionKWhPerMile: 0.3 },
    optimistic: { rangeMiles: 222, consumptionKWhPerMile: 0.27 },
  });
  assert.equal(result.efficiencySource, "estimated");
  assert.match(result.assumptions[0], /classified as estimated/);
});

test("range requires usable energy and never substitutes gross capacity", () => {
  const catalogBattery = batteries.find((item) => item.id === "75kwh");
  const battery = {
    ...catalogBattery,
    usableCapacityKWh: null,
    specificationProvenance: {
      ...catalogBattery.specificationProvenance,
      usableCapacityKWh: { status: "unknown", notes: null },
    },
  };
  const result = calculateRangeScenarios(battery, makeInputs({ efficiencySource: "measured" }));
  assert.equal(result.status, "incomplete");
  assert.ok(result.errors.some((error) => error.includes("gross capacity is not substituted")));
  const impossibleCapacity = calculateRangeScenarios(
    { capacity: 75, usableCapacityKWh: 80 },
    makeInputs(),
  );
  assert.ok(impossibleCapacity.errors.some((error) => error.includes("cannot exceed gross")));
});

test("adjustable mass, aerodynamic, drivetrain, HVAC, and temperature assumptions affect consumption", () => {
  const battery = { usableCapacityKWh: 60 };
  const result = calculateRangeScenarios(battery, makeInputs({
    vehicleWeightLb: 4000,
    batteryWeightLb: 1000,
    referenceVehicleWeightLb: 5000,
    rollingResistanceSharePercent: 40,
    rollingResistanceAdjustmentPercent: 25,
    aerodynamicEnergySharePercent: 20,
    aerodynamicAdjustmentPercent: 50,
    drivetrainEnergySharePercent: 50,
    referenceMotorEfficiencyPercent: 90,
    motorEfficiencyPercent: 90,
    referenceInverterEfficiencyPercent: 95,
    inverterEfficiencyPercent: 90,
    hvacAccessoryKWhPerMile: 0.02,
    temperatureAdjustmentPercent: 10,
  }));
  assert.equal(result.status, "calculated");
  assert.ok(Math.abs(result.energyConsumptionKWhPerMile - 0.43239166666666667) < 1e-12);
  assert.equal(result.scenarios.expected.rangeMiles, 139);
  assert.ok(result.assumptions.some((assumption) => assumption.includes("Rolling-resistance mass adjustment")));
  assert.ok(result.assumptions.some((assumption) => assumption.includes("Drivetrain adjustment")));
  assert.ok(result.assumptions.some((assumption) => assumption.includes("HVAC and accessory energy added")));
  assert.ok(result.assumptions.some((assumption) => assumption.includes("Temperature-related consumption adjustment")));
});

test("measured efficiency and source are retained and unsupported optional adjustments stay unapplied", () => {
  const result = calculateRangeScenarios(
    { usableCapacityKWh: 50 },
    makeInputs({
      efficiencySource: "measured",
      efficiencySourceNotes: "Battery energy logged during a controlled route.",
      efficiencySourceUrl: "https://example.test/drive-log",
    }),
  );
  assert.equal(result.efficiencySource, "measured");
  assert.equal(result.scenarios.expected.rangeMiles, 167);
  assert.ok(result.assumptions.some((assumption) => assumption.includes("adjustment not applied")));
});

test("invalid efficiencies, scenario modifiers, and source URLs are reported", () => {
  const result = calculateRangeScenarios(
    { usableCapacityKWh: 50 },
    makeInputs({
      motorEfficiencyPercent: 120,
      conservativeConsumptionIncreasePercent: 110,
      efficiencySourceUrl: "http://example.test/log",
    }),
  );
  assert.equal(result.status, "incomplete");
  assert.ok(result.errors.some((error) => error.includes("motorEfficiencyPercent")));
  assert.ok(result.errors.some((error) => error.includes("cannot exceed 100%")));
  assert.ok(result.errors.some((error) => error.includes("must use HTTPS")));
});

test("evaluates the 200-300 mile target window and required usable energy", () => {
  const inTarget = calculateRangeScenarios(
    { usableCapacityKWh: 76.8 },
    makeInputs({ energyConsumptionKWhPerMile: 0.32 }),
  );
  assert.equal(inTarget.scenarios.expected.rangeMiles, 240);
  const goal = Object.values(inTarget).find((v) => v && typeof v === "object" && "minMiles" in v);
  assert.equal(goal.minMiles, 200);
  assert.equal(goal.maxMiles, 300);
  assert.equal(goal.meetsMinimumExpected, true);
  assert.equal(goal.requiredUsableKWhForMin, 64);

  const belowTarget = calculateRangeScenarios(
    { usableCapacityKWh: 54 },
    makeInputs({ energyConsumptionKWhPerMile: 0.38 }),
  );
  assert.equal(belowTarget.scenarios.expected.rangeMiles, 142);
  const belowGoal = Object.values(belowTarget).find((v) => v && typeof v === "object" && "minMiles" in v);
  assert.equal(belowGoal.meetsMinimumExpected, false);
});
