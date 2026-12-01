import assert from "node:assert/strict";
import test from "node:test";
import vehicles from "../data/vehicles.js";
import batteries from "../data/batteries.js";
import motors from "../data/motors.js";
import { calculateEngineeringCompletion } from "./engineeringCompletion.js";
import { getEngineeringCompletionSuggestedEvidence } from "./engineeringCompletionEvidence.js";

const qx60 = vehicles.find(({ canonicalId }) => canonicalId === "infiniti-qx60-2017");
const battery = batteries.find(({ id }) => id === "95kwh");
const motor = motors.find(({ id }) => id === "hyperdrive250");
const context = { vehicle: qx60, battery, motor };
const values = (evidence, group) => evidence[group].map(({ value }) => value);

test("QX60 catalog values include provenance, source type, and surface the curb-weight conflict", () => {
  const curbWeight = getEngineeringCompletionSuggestedEvidence("curb-weight", context);
  assert.deepEqual(values(curbWeight, "catalog"), ["4,385 lb", "4,420 lb"]);
  assert.ok(curbWeight.catalog.every(({ status }) => status === "legacy-unverified"));
  assert.match(curbWeight.catalog[0].sourceType, /Canonical vehicle catalog/);
  assert.match(curbWeight.discrepancies[0], /different curb weights/);

  for (const [id, value] of [["gvwr", "5,986 lb"], ["wheelbase", "114.2 in"]]) {
    const evidence = getEngineeringCompletionSuggestedEvidence(id, context);
    assert.equal(evidence.catalog[0].value, value);
    assert.equal(evidence.catalog[0].status, "legacy-unverified");
    assert.ok(evidence.catalog[0].sourceType);
  }
});

test("battery capacity and price show unverified catalog values without changing checklist status", () => {
  const capacity = getEngineeringCompletionSuggestedEvidence("battery-capacity", context);
  assert.deepEqual(values(capacity, "catalog"), ["95 kWh nominal"]);
  assert.equal(capacity.catalog[0].status, "legacy-unverified");
  assert.equal(capacity.verified.length, 0);

  const costEvidence = getEngineeringCompletionSuggestedEvidence("component-costs", context);
  assert.ok(costEvidence.catalog.some((record) => record.label === "Battery pack catalog price"
    && record.value === "$11,500" && record.status === "legacy-unverified"));

  const before = calculateEngineeringCompletion();
  getEngineeringCompletionSuggestedEvidence("battery-capacity", context);
  const after = calculateEngineeringCompletion();
  assert.equal(after.percentage, before.percentage);
  assert.equal(after.readiness, before.readiness);
  assert.equal(after.categories.find(({ id }) => id === "battery").counts.unknown, 7);
});

test("motor values are displayed as catalog-level legacy-unverified, not verified", () => {
  const power = getEngineeringCompletionSuggestedEvidence("motor-power", context);
  const torque = getEngineeringCompletionSuggestedEvidence("motor-torque", context);
  assert.equal(power.catalog[0].value, "250 kW");
  assert.equal(power.catalog[0].status, "legacy-unverified");
  assert.equal(torque.catalog[0].value, "450 Nm");
  assert.match(torque.catalog[0].sourceType, /unit and rating conditions/);
  assert.equal(torque.verified.length, 0);
});

test("separates calculator-entered and checklist-marked values without mutating tracker state", () => {
  const completionEntry = { status: "verified", notes: "Checked against a label." };
  const evidence = getEngineeringCompletionSuggestedEvidence("gvwr", {
    ...context,
    weightBalanceInputs: { grossVehicleWeightRatingLb: "6000" },
    completionEntry,
  });
  assert.equal(evidence.catalog[0].value, "5,986 lb");
  assert.equal(evidence.userEntered[0].value, "6,000 lb");
  assert.equal(evidence.verified[0].value, "6,000 lb");
  assert.match(evidence.verified[0].sourceType, /marked Verified by user/);
  assert.deepEqual(completionEntry, { status: "verified", notes: "Checked against a label." });
});

test("changed battery values and manual cost lines are shown separately from catalog evidence", () => {
  const modifiedBattery = structuredClone(battery);
  modifiedBattery.capacity = 90;
  modifiedBattery.specificationProvenance.grossCapacityKWh = {
    status: "user-provided", notes: "User entered.",
  };
  const capacity = getEngineeringCompletionSuggestedEvidence("battery-capacity", {
    ...context, battery: modifiedBattery,
  });
  assert.deepEqual(values(capacity, "catalog"), ["95 kWh nominal"]);
  assert.deepEqual(values(capacity, "userEntered"), ["90 kWh nominal"]);

  const costEvidence = getEngineeringCompletionSuggestedEvidence("component-costs", {
    ...context,
    conversionCostInputs: { lineItems: { batteryPack: { origin: "user", expected: 12000 } } },
  });
  assert.ok(costEvidence.userEntered.some(({ value }) => value === "$12,000"));
});
