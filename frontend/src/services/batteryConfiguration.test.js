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

test("battery catalog supports chemistry options and preserves estimated Workhorse specifications", () => {
  assert.deepEqual(BATTERY_CHEMISTRIES, ["LFP", "NMC", "Sodium-ion"]);
  const workhorse = batteries.find((item) => item.id === "workhorse-50kwh");
  assert.equal(workhorse.chemistry, "NMC");
  assert.equal(workhorse.specificationProvenance.chemistry.status, "estimated");
  assert.equal(workhorse.usableCapacityKWh, 48);
  assert.equal(workhorse.specificationProvenance.usableCapacityKWh.status, "estimated");
  assert.deepEqual(validateBatteryConfiguration(workhorse), []);
});

test("usable capacity drives range and spreadsheet estimates remain explicitly estimated", () => {
  const battery = batteries.find((item) => item.id === "75kwh");
  const configured = updateBatteryConfiguration(battery, "usableCapacityKWh", 60);
  assert.equal(getBatteryRangeEstimate(configured).miles, 180);
  assert.equal(getBatteryRangeEstimate(configured).basis, "estimated usable capacity");
  assert.ok(getBatteryRangeEstimate(configured).assumptions.some((item) => /not independently verified/.test(item)));
  assert.equal(getBatteryRangeEstimate(battery).miles, 216);
  assert.equal(getBatteryRangeEstimate(battery).basis, "estimated usable capacity");
  assert.ok(getBatteryRangeEstimate(battery).assumptions.some((item) => /not independently verified/.test(item)));
});

test("editing estimated specifications preserves estimate status and null clears to unknown", () => {
  const original = batteries.find((item) => item.id === "workhorse-60kwh");
  const configured = updateBatteryConfiguration(original, "voltageV", 400);
  assert.equal(configured.specificationProvenance.voltageV.status, "estimated");
  assert.equal(original.voltageV, 360);

  const cleared = updateBatteryConfiguration(configured, "voltageV", null);
  assert.equal(cleared.specificationProvenance.voltageV.status, "unknown");
});

test("exact battery identity remains separate and resets review state after editing", () => {
  const original = batteries.find((item) => item.id === "75kwh");
  const configured = updateBatteryConfiguration(original, "exactIdentity.modelSku", "PACK-75-R2");

  assert.equal(original.exactIdentity.modelSku, null);
  assert.equal(configured.exactIdentity.modelSku, "PACK-75-R2");
  assert.equal(configured.specificationProvenance.exactIdentityModelSku.status, "estimated");
  assert.equal(configured.specificationProvenance.exactIdentityModelSku.verificationStatus, "Unreviewed");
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

test("Workhorse tiers keep their IDs and nominal capacities with estimated spreadsheet specifications", () => {
  const packages = batteries.filter((item) => item.workhorseTier);
  assert.deepEqual(packages.map((item) => [item.id, item.capacity]), [
    ["workhorse-50kwh", 50],
    ["workhorse-60kwh", 60],
    ["workhorse-80kwh", 80],
  ]);
  assert.ok(packages.every((item) => item.chemistry === "NMC"
    && item.specificationProvenance.chemistry.status === "estimated"
    && Number.isFinite(item.usableCapacityKWh)
    && item.specificationProvenance.usableCapacityKWh.status === "estimated"
    && Number.isFinite(item.weightLb)
    && item.specificationProvenance.packWeightLb.status === "estimated"
    && Object.values(item.dimensions).every(Number.isFinite)
    && Object.values(item.specificationProvenance).some((entry) => entry.status === "estimated")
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
  assert.deepEqual(getBatteryWeightEstimateLb(base), {
    weightLb: 700,
    basis: "estimated pack weight (not independently verified)",
  });
  const enteredAssumption = {
    ...base,
    weightLb: null,
    packSpecificEnergyWhKg: 150,
    specificationProvenance: {
      ...base.specificationProvenance,
      packWeightLb: { status: "unknown", notes: null },
    },
  };
  const estimate = getBatteryWeightEstimateLb(enteredAssumption);
  assert.equal(estimate.weightLb, 734.9);
  assert.match(estimate.basis, /user-entered/);
  assert.deepEqual(getBatteryWeightEstimateLb({ ...enteredAssumption, weightLb: 900 }), {
    weightLb: 900,
    basis: "entered pack weight (not independently verified)",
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
  assert.equal(incomplete.weightLb, 1125);
  assert.equal(incomplete.specificationProvenance.packWeightLb.status, "estimated");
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
  assert.equal(invalid.weightLb, 1125);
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
