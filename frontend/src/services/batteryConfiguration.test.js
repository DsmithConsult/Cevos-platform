import assert from "node:assert/strict";
import test from "node:test";
import batteries from "../data/batteries.js";
import {
  BATTERY_CHEMISTRIES,
  BATTERY_ENTRY_STATUSES,
  calculateConversionCost,
  compareWorkhorsePackages,
  getBatteryWeightEstimateLb,
  getBatteryRangeEstimate,
  updateBatteryConfiguration,
  updateMeasurementOverride,
  validateBatteryConfiguration,
} from "./batteryConfiguration.js";

test("battery catalog supports future chemistry options without assigning unknown Workhorse chemistry", () => {
  assert.deepEqual(BATTERY_CHEMISTRIES, ["LFP", "NMC", "Sodium-ion"]);
  const workhorse = batteries.find((item) => item.id === "workhorse-50kwh");
  assert.equal(workhorse.chemistry, null);
  assert.equal(workhorse.usableCapacityKWh, null);
  assert.deepEqual(validateBatteryConfiguration(workhorse), []);
});

test("usable capacity drives range; unknown usable capacity is explicitly a gross-capacity proxy", () => {
  const battery = batteries.find((item) => item.id === "75kwh");
  const configured = updateBatteryConfiguration(battery, "usableCapacityKWh", 60);
  assert.equal(getBatteryRangeEstimate(configured).miles, 180);
  assert.equal(getBatteryRangeEstimate(configured).basis, "usable capacity");
  assert.equal(getBatteryRangeEstimate(battery).miles, 225);
  assert.equal(getBatteryRangeEstimate(battery).basis, "gross-capacity proxy");
});

test("editing specifications records their user-provided status and null clears to unknown", () => {
  const original = batteries.find((item) => item.id === "workhorse-60kwh");
  const configured = updateBatteryConfiguration(original, "voltageV", 400);
  assert.equal(configured.specificationProvenance.voltageV.status, "user-provided");
  assert.equal(original.voltageV, null);

  const cleared = updateBatteryConfiguration(configured, "voltageV", null);
  assert.equal(cleared.specificationProvenance.voltageV.status, "unknown");
});

test("users can classify new entries as estimates instead of verified facts", () => {
  const original = batteries.find((item) => item.id === "workhorse-60kwh");
  assert.deepEqual(BATTERY_ENTRY_STATUSES, ["user-provided", "estimated"]);
  const estimatedEntry = updateBatteryConfiguration(
    updateBatteryConfiguration(original, "entryStatus", "estimated"),
    "voltageV",
    400,
  );
  assert.equal(estimatedEntry.specificationProvenance.voltageV.status, "estimated");
  assert.match(estimatedEntry.specificationProvenance.voltageV.notes, /not independently verified/);
});

test("validation rejects usable capacity above gross and non-HTTPS supplier URLs", () => {
  const battery = batteries.find((item) => item.id === "75kwh");
  const invalid = {
    ...battery,
    usableCapacityKWh: 80,
    supplier: { name: "Example", url: "http://example.test/pack" },
  };
  const errors = validateBatteryConfiguration(invalid);
  assert.ok(errors.some((error) => error.includes("no greater than gross")));
  assert.ok(errors.some((error) => error.includes("HTTPS")));
});

test("cell-only and installed-system prices never substitute for complete pack price", () => {
  const battery = {
    ...batteries.find((item) => item.id === "workhorse-80kwh"),
    costs: {
      currency: "USD",
      cellPrice: 5000,
      completePackPrice: null,
      installedConversionSystemPrice: 25000,
    },
  };
  const incomplete = calculateConversionCost({
    battery,
    motorCost: 5000,
    laborRate: 100,
    laborHours: 10,
    engineeringCost: 1000,
    miscellaneousCost: 500,
  });
  assert.equal(incomplete.completePackPrice, null);
  assert.equal(incomplete.conversionEstimate, null);
  assert.equal(incomplete.cellPrice, 5000);
  assert.equal(incomplete.installedConversionSystemPrice, 25000);

  const pricedPack = {
    ...battery,
    cost: 12000,
    costs: { ...battery.costs, completePackPrice: 12000 },
  };
  const complete = calculateConversionCost({
    battery: pricedPack,
    motorCost: 5000,
    laborRate: 100,
    laborHours: 10,
    engineeringCost: 1000,
    miscellaneousCost: 500,
  });
  assert.equal(complete.conversionEstimate, 19500);
});

test("Workhorse tiers keep their IDs and nominal capacities without invented specifications", () => {
  const packages = batteries.filter((item) => item.workhorseTier);
  assert.deepEqual(packages.map((item) => [item.id, item.capacity]), [
    ["workhorse-50kwh", 50],
    ["workhorse-60kwh", 60],
    ["workhorse-80kwh", 80],
  ]);
  assert.ok(packages.every((item) => item.chemistry === null
    && item.usableCapacityKWh === null
    && item.weightLb === null
    && item.packSpecificEnergyWhKg === null
    && Object.values(item.dimensions).every((value) => value === null)
    && item.costs.completePackPrice === null));
});

test("Workhorse comparison estimates range only with explicit usable capacity and vehicle efficiency", () => {
  const packages = batteries.filter((item) => item.workhorseTier);
  const baseline = compareWorkhorsePackages({
    packages,
    vehicleEfficiencyMilesPerKWh: null,
    availablePackEnvelope: {},
    batteryWeightBudgetLb: null,
  });
  assert.ok(baseline.every((result) => result.estimatedRangeMiles === null));
  assert.ok(baseline.every((result) => result.packagingStatus === "unknown"));
  assert.ok(baseline.every((result) => result.weightStatus === "unknown"));

  const configured = packages.map((item, index) => ({
    ...item,
    chemistry: ["LFP", "NMC", "Sodium-ion"][index],
    usableCapacityKWh: item.capacity - 5,
  }));
  const estimates = compareWorkhorsePackages({
    packages: configured,
    vehicleEfficiencyMilesPerKWh: 4,
    availablePackEnvelope: {},
    batteryWeightBudgetLb: null,
  });
  assert.deepEqual(estimates.map((result) => result.estimatedRangeMiles), [180, 220, 300]);
  assert.deepEqual(configured.map((item) => item.chemistry), ["LFP", "NMC", "Sodium-ion"]);
});

test("package mass uses only an entered weight or explicit pack-specific-energy assumption", () => {
  const base = batteries.find((item) => item.id === "workhorse-50kwh");
  assert.deepEqual(getBatteryWeightEstimateLb(base), { weightLb: null, basis: "unknown" });
  const enteredAssumption = { ...base, packSpecificEnergyWhKg: 150 };
  const estimate = getBatteryWeightEstimateLb(enteredAssumption);
  assert.equal(estimate.weightLb, 734.9);
  assert.match(estimate.basis, /user-entered/);
  assert.deepEqual(getBatteryWeightEstimateLb({ ...enteredAssumption, weightLb: 900 }), {
    weightLb: 900,
    basis: "entered pack weight",
  });
});

test("known dimension and mass-budget exceedances block reference-package selection", () => {
  const battery = {
    ...batteries.find((item) => item.id === "workhorse-60kwh"),
    dimensions: { lengthMm: 1000, widthMm: 500, heightMm: 300 },
    weightLb: 800,
  };
  const [result] = compareWorkhorsePackages({
    packages: [battery],
    vehicleEfficiencyMilesPerKWh: null,
    availablePackEnvelope: { lengthMm: 900, widthMm: 500, heightMm: 300 },
    batteryWeightBudgetLb: 750,
  });
  assert.equal(result.packagingStatus, "potential limitation");
  assert.equal(result.weightStatus, "potential limitation");
  assert.equal(result.blocked, true);

  const within = compareWorkhorsePackages({
    packages: [{ ...battery, dimensions: { lengthMm: 400, widthMm: 500, heightMm: 300 }, weightLb: 700 }],
    vehicleEfficiencyMilesPerKWh: null,
    availablePackEnvelope: { lengthMm: 900, widthMm: 500, heightMm: 300 },
    batteryWeightBudgetLb: 750,
  })[0];
  assert.equal(within.packagingStatus, "within entered envelope");
  assert.equal(within.weightStatus, "within entered budget");
  assert.equal(within.blocked, false);
});

test("engineer weight override requires complete attribution and HTTPS evidence", () => {
  const base = batteries.find((item) => item.id === "workhorse-80kwh");
  const incomplete = updateMeasurementOverride(base, "packWeightLb", 1200);
  assert.equal(incomplete.weightLb, null);
  assert.ok(validateBatteryConfiguration(incomplete).some((error) => error.includes("engineer name")));

  const details = {
    engineerName: "A. Engineer",
    engineerCredential: "PE (user-entered)",
    measuredAt: "2025-03-04",
    evidenceUrl: "https://example.test/measurements",
    notes: "Measured complete pack on calibrated platform scale.",
  };
  let documented = updateMeasurementOverride(base, "packWeightLb", 1200);
  for (const [field, value] of Object.entries(details)) {
    documented = updateMeasurementOverride(documented, field, value);
  }
  assert.equal(documented.weightLb, 1200);
  assert.match(documented.specificationProvenance.packWeightLb.notes, /A\. Engineer/);
  assert.deepEqual(validateBatteryConfiguration(documented), []);

  const invalid = updateMeasurementOverride(documented, "evidenceUrl", "http://example.test/evidence");
  assert.equal(invalid.weightLb, null);
  assert.ok(validateBatteryConfiguration(invalid).some((error) => error.includes("HTTPS evidence URL")));

  const measuredBase = {
    ...base,
    weightLb: 900,
    specificationProvenance: {
      ...base.specificationProvenance,
      packWeightLb: { status: "user-provided", notes: "Prior entered measurement." },
    },
  };
  let override = updateMeasurementOverride(measuredBase, "packWeightLb", 1200);
  for (const [field, value] of Object.entries(details)) {
    override = updateMeasurementOverride(override, field, value);
  }
  const restored = updateMeasurementOverride(override, "evidenceUrl", "http://example.test/evidence");
  assert.equal(restored.weightLb, 900);
  assert.deepEqual(restored.specificationProvenance.packWeightLb, {
    status: "user-provided",
    notes: "Prior entered measurement.",
  });
});
