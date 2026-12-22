import assert from "node:assert/strict";
import test from "node:test";
import { simulatePerformance } from "./performanceSimulator.js";

const configuration = {
  vehicle: { curbWeightLbs: 4000 },
  battery: { voltageV: 400, maxDischargePowerKw: 150 },
  motor: { torque: 350, power: 180 },
  weightBalanceEstimate: { status: "calculated", estimatedVehicleWeightLb: 4600 },
};

test("calculates power-limited curves and acceleration with a battery cap", () => {
  const result = simulatePerformance(configuration);
  assert.equal(result.status, "calculated");
  assert.equal(result.curve[0].peakWheelTorqueNm, 350 * 9 * 0.9);
  assert.ok(result.curve[20].peakWheelTorqueNm < result.curve[0].peakWheelTorqueNm);
  assert.ok(result.zeroToSixtySeconds > 0 && result.quarterMile.seconds > result.zeroToSixtySeconds);
  assert.ok(result.energyWhPerMile.city > 0 && result.energyWhPerMile.highway > 0);
  assert.ok(result.gradeabilityPercent > 0);
});

test("payload and grade slow acceleration and change energy consumption", () => {
  const baseline = simulatePerformance(configuration);
  const loaded = simulatePerformance({ ...configuration, assumptions: { payloadLb: 800, gradePercent: 5, ambientC: 0 } });
  assert.ok(loaded.zeroToSixtySeconds > baseline.zeroToSixtySeconds);
  assert.ok(loaded.energyWhPerMile.highway > baseline.energyWhPerMile.highway);
  assert.ok(loaded.gradeabilityPercent < baseline.gradeabilityPercent);
});

test("flags missing power limits, mass basis, voltage and invalid inputs", () => {
  const result = simulatePerformance({ ...configuration, battery: {}, weightBalanceEstimate: null });
  assert.ok(result.warnings.some((warning) => warning.includes("voltage is unknown")));
  assert.ok(result.warnings.some((warning) => warning.includes("discharge power is unknown")));
  assert.ok(result.warnings.some((warning) => warning.includes("catalog curb weight")));
  assert.equal(simulatePerformance({ ...configuration, motor: {} }).status, "incomplete");
  assert.equal(simulatePerformance({ ...configuration, assumptions: { tireRadiusMm: 0 } }).status, "incomplete");
});

test("does not report energy for an unattainable drive cycle", () => {
  const result = simulatePerformance({ ...configuration, motor: { torque: 10, power: 5 } });
  assert.equal(result.energyWhPerMile.city, null);
  assert.ok(result.warnings.some((warning) => warning.includes("more tractive force")));
  assert.equal(result.zeroToSixtySeconds, null);
  assert.equal(result.quarterMile, null);
});

test("power and torque curves use the lower battery limit and explicit ratio and radius", () => {
  const result = simulatePerformance({ ...configuration, assumptions: { finalDriveRatio: 8, tireRadiusMm: 400 } });
  assert.equal(result.curve[0].tractiveForceN, 350 * 8 * 0.9 / 0.4);
  const speed = 100 / 2.2369362920544;
  assert.ok(Math.abs(result.curve[20].tractiveForceN - 150000 * 0.9 / speed) < 1e-8);
  assert.equal(result.curve[0].continuousWheelTorqueNm, result.curve[0].peakWheelTorqueNm * 0.65);
});

test("rejects missing battery or mass and labels a motor power-limited planning projection", () => {
  const missing = simulatePerformance({ ...configuration, battery: null, vehicle: {}, weightBalanceEstimate: null });
  assert.equal(missing.status, "incomplete");
  assert.ok(missing.errors.includes("Select a battery."));
  assert.ok(missing.errors.some((error) => error.includes("weight-balance")));
  const uncapped = simulatePerformance({ ...configuration, battery: {} });
  const capped = simulatePerformance(configuration);
  assert.ok(uncapped.curve[20].tractiveForceN > capped.curve[20].tractiveForceN);
});
test("calibrates city/highway Wh/mi to rangeInputs and computes peak vs continuous gradeability", () => {
  const result = simulatePerformance({
    ...configuration,
    rangeInputs: { energyConsumptionKWhPerMile: 0.32 },
  });
  assert.equal(result.status, "calculated");
  const weightedWhPerMile = 0.55 * result.energyWhPerMile.city + 0.45 * result.energyWhPerMile.highway;
  assert.ok(Math.abs(weightedWhPerMile - 320) < 10);
  assert.ok(result.peakGradeabilityPercent > result.gradeabilityPercent);
});
