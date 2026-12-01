import assert from "node:assert/strict";
import test from "node:test";
import batteries from "../data/batteries.js";
import motors from "../data/motors.js";
import {
  calculateConversionCostScenarios,
  COST_CATEGORIES,
  createDefaultConversionCostInputs,
  mergeConversionCostInputs,
  resetSelectedComponentCostLine,
  updateConversionCostInput,
} from "./conversionCostCalculator.js";

const fillAllCosts = (inputs) => {
  const updated = structuredClone(inputs);
  for (const category of COST_CATEGORIES.filter((item) => !item.laborProfile)) {
    updated.lineItems[category.id] = {
      ...updated.lineItems[category.id],
      low: category.id === "batteryPack" ? 7000 : category.id === "motor" ? 2000 : 100,
      expected: category.id === "batteryPack" ? 8000 : category.id === "motor" ? 3000 : 200,
      high: category.id === "batteryPack" ? 9000 : category.id === "motor" ? 4000 : 300,
    };
  }
  updated.vehicleClass = "sedan";
  updated.laborRates = { low: 80, expected: 100, high: 120 };
  updated.classProfiles.sedan.installationHours = { low: 10, expected: 20, high: 30 };
  updated.classProfiles.sedan.controlIntegrationHours = { low: 5, expected: 10, high: 15 };
  return updated;
};

test("calculator covers the requested conversion cost categories and starts unknown values blank", () => {
  const inputs = createDefaultConversionCostInputs(
    batteries.find((item) => item.id === "workhorse-60kwh"),
    motors.find((item) => item.id === "hyperdrive250"),
  );
  assert.deepEqual(COST_CATEGORIES.map((item) => item.label), [
    "Battery pack",
    "Battery management system",
    "Motor",
    "Inverter",
    "Drivetrain components",
    "Mounting and enclosure",
    "Thermal management",
    "High-voltage wiring",
    "Low-voltage electronics",
    "Vehicle control integration",
    "Fabrication",
    "Installation labor",
    "Testing and validation",
    "Shipping",
    "Warranty reserve",
    "Other parts and consumables",
  ]);
  assert.equal(inputs.lineItems.batteryPack.expected, null);
  assert.equal(inputs.lineItems.motor.expected, motors.find((item) => item.id === "hyperdrive250").cost);
  const estimate = calculateConversionCostScenarios(inputs, { usableCapacityKWh: 60 });
  assert.equal(estimate.status, "incomplete");
  assert.equal(estimate.scenarios.expected.total, null);
  assert.ok(estimate.missing.some((item) => item.includes("Battery management system")));
});

test("low, expected, high scenario totals and cost per usable kWh calculate from editable rows and class labor", () => {
  const inputs = fillAllCosts(createDefaultConversionCostInputs(null, null));
  const estimate = calculateConversionCostScenarios(inputs, { usableCapacityKWh: 60 });
  assert.equal(estimate.status, "complete");
  assert.equal(estimate.scenarios.low.total, 11400);
  assert.equal(estimate.scenarios.expected.total, 16400);
  assert.equal(estimate.scenarios.high.total, 22000);
  assert.equal(estimate.scenarios.expected.costPerUsableKWh, 16400 / 60);
  assert.equal(estimate.targetComparison.underTarget, false);
  assert.equal(estimate.targetComparison.differenceUsd, 1400);
  assert.equal(estimate.largestCostDrivers[0].id, "batteryPack");
  assert.equal(estimate.largestCostDrivers[1].id, "motor");
});

test("vehicle-class labor profiles remain independent across classes", () => {
  const inputs = fillAllCosts(createDefaultConversionCostInputs(null, null));
  inputs.classProfiles["truck-van"].installationHours = { low: 30, expected: 40, high: 50 };
  inputs.classProfiles["truck-van"].controlIntegrationHours = { low: 10, expected: 15, high: 20 };
  inputs.vehicleClass = "truck-van";
  const truckEstimate = calculateConversionCostScenarios(inputs, { usableCapacityKWh: 80 });
  assert.equal(truckEstimate.scenarios.expected.total, 18900);
  inputs.vehicleClass = "sedan";
  const sedanEstimate = calculateConversionCostScenarios(inputs, { usableCapacityKWh: 60 });
  assert.equal(sedanEstimate.scenarios.expected.total, 16400);
});

test("supplier quotation requires supplier, reference, valid date, HTTPS source, and expected amount", () => {
  let inputs = createDefaultConversionCostInputs(null, null);
  inputs = updateConversionCostInput(inputs, "lineItems.batteryManagementSystem.pricingStatus", "supplier-quote");
  let result = calculateConversionCostScenarios(inputs);
  assert.equal(result.status, "invalid");
  assert.equal(result.targetComparison.complete, false);
  assert.ok(result.errors.some((error) => error.includes("supplier name")));
  assert.ok(result.errors.some((error) => error.includes("quote reference")));
  assert.ok(result.errors.some((error) => error.includes("valid quote date")));
  assert.ok(result.errors.some((error) => error.includes("HTTPS source URL")));

  inputs = {
    ...inputs,
    lineItems: {
      ...inputs.lineItems,
      batteryManagementSystem: {
        ...inputs.lineItems.batteryManagementSystem,
        expected: 1200,
        supplierName: "Example supplier",
        quoteReference: "Q-101",
        quotedAt: "2026-11-07",
        sourceUrl: "https://supplier.example/quote/Q-101",
      },
    },
  };
  result = calculateConversionCostScenarios(inputs);
  assert.equal(result.errors.length, 0);
  assert.ok(!result.errors.some((error) => error.includes("Battery management system supplier quote")));
  assert.equal(result.scenarios.expected.lineItems.find((line) => line.id === "batteryManagementSystem").pricingStatus, "supplier-quote");
  assert.match(result.quoteDisclaimer, /not independently verified/);
});

test("saved estimates merge with missing future fields and retain individual class profiles", () => {
  const saved = createDefaultConversionCostInputs(null, null);
  saved.classProfiles.compact.installationHours.expected = 18;
  saved.lineItems.inverter.expected = 750;
  const loaded = mergeConversionCostInputs(null, null, saved);
  assert.equal(loaded.classProfiles.compact.installationHours.expected, 18);
  assert.equal(loaded.classProfiles.sedan.installationHours.expected, null);
  assert.equal(loaded.lineItems.inverter.expected, 750);
  assert.ok(loaded.lineItems.otherConsumables);
});

test("reselecting a battery or motor clears stale price and quote details", () => {
  const firstBattery = batteries.find((item) => item.id === "95kwh");
  const secondBattery = batteries.find((item) => item.id === "75kwh");
  const firstMotor = motors.find((item) => item.id === "hyperdrive250");
  const secondMotor = motors.find((item) => item.id === "hyperdrive180");
  const original = createDefaultConversionCostInputs(firstBattery, firstMotor);
  original.lineItems.batteryPack.supplierName = "Old battery quote";
  original.lineItems.motor.supplierName = "Old motor quote";

  const withNewBattery = resetSelectedComponentCostLine(
    original,
    "batteryPack",
    secondBattery,
    firstMotor,
  );
  assert.equal(
    withNewBattery.lineItems.batteryPack.expected,
    createDefaultConversionCostInputs(secondBattery, firstMotor).lineItems.batteryPack.expected,
  );
  assert.equal(withNewBattery.lineItems.batteryPack.supplierName, "");
  const withNewMotor = resetSelectedComponentCostLine(
    withNewBattery,
    "motor",
    secondBattery,
    secondMotor,
  );
  assert.equal(
    withNewMotor.lineItems.motor.expected,
    createDefaultConversionCostInputs(secondBattery, secondMotor).lineItems.motor.expected,
  );
  assert.equal(withNewMotor.lineItems.motor.supplierName, "");
});
