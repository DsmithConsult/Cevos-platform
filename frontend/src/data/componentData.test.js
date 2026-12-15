import assert from "node:assert/strict";
import test from "node:test";
import batteries from "./batteries.js";
import motors from "./motors.js";
import { getVerifiedComponentWeightLb } from "../services/componentData.js";

test("battery spreadsheet estimates are classified and never qualify as verified mass", () => {
  for (const component of batteries) {
    assert.equal(component.entryStatus, "estimated");
    assert.ok(Number.isFinite(component.weightLb), `${component.id} should expose the supplied estimate`);
    assert.equal(component.specificationProvenance.packWeightLb.status, "estimated");
    assert.match(component.specificationProvenance.packWeightLb.notes, /not independently verified/);
    assert.equal(component.weightSourceUrl, null);
    assert.equal(getVerifiedComponentWeightLb(component), null);
  }
  for (const component of motors) {
    assert.equal(component.weightLb, null, `${component.id} weight should remain unknown`);
    assert.equal(component.weightSourceUrl, null, `${component.id} source should remain unknown`);
    assert.equal(getVerifiedComponentWeightLb(component), null);
  }
});

test("Workhorse capacity tiers use the existing battery record shape", () => {
  const expectedTiers = [
    ["workhorse-50kwh", "Workhorse 50 kWh Pack", 50],
    ["workhorse-60kwh", "Workhorse 60 kWh Pack", 60],
    ["workhorse-80kwh", "Workhorse 80 kWh Pack", 80],
  ];

  for (const [id, name, capacity] of expectedTiers) {
    const battery = batteries.find((item) => item.id === id);

    assert.ok(battery, `${id} should exist`);
    assert.ok(Object.hasOwn(battery, "capacity"));
    assert.ok(Object.hasOwn(battery, "cost"));
    assert.ok(Object.hasOwn(battery, "weightLb"));
    assert.ok(Object.hasOwn(battery, "weightSourceUrl"));
    assert.equal(battery.name, name);
    assert.equal(battery.capacity, capacity);
    assert.equal(battery.cost, null);
    assert.equal(battery.entryStatus, "estimated");
    assert.ok(Number.isFinite(battery.weightLb));
    assert.equal(battery.weightSourceUrl, null);
    assert.equal(battery.specificationProvenance.packWeightLb.status, "estimated");
    assert.equal(battery.usableCapacityKWh, capacity === 50 ? 48 : capacity === 60 ? 57 : 76);
    assert.equal(battery.costs.completePackPrice, null);
    assert.ok(Number.isFinite(battery.costs.cellPrice));
  }
});

test("cell-only estimate stays separate from pack price and spreadsheet chemistry remains estimated", () => {
  const qx60Pack = batteries.find((item) => item.id === "95kwh");
  const workhorse60 = batteries.find((item) => item.id === "workhorse-60kwh");

  assert.equal(qx60Pack.costs.cellPrice, 9000);
  assert.equal(qx60Pack.costs.cellPrice === qx60Pack.costs.completePackPrice, false);
  assert.equal(qx60Pack.costs.completePackPrice, 11500);
  assert.equal(qx60Pack.specificationProvenance.cellPrice.status, "estimated");
  assert.equal(workhorse60.chemistry, "NMC");
  assert.equal(workhorse60.specificationProvenance.chemistry.status, "estimated");
  assert.match(workhorse60.specificationProvenance.chemistry.notes, /spreadsheet image/);
});

test("accepts a positive mass only when an HTTPS source is provided", () => {
  const sourcedComponent = {
    weightLb: 850,
    weightSourceUrl: "https://manufacturer.example/specifications",
  };

  assert.equal(getVerifiedComponentWeightLb(sourcedComponent), 850);
  assert.equal(getVerifiedComponentWeightLb({ ...sourcedComponent, weightSourceUrl: null }), null);
  assert.equal(getVerifiedComponentWeightLb({ ...sourcedComponent, weightSourceUrl: "http://example.com" }), null);
  assert.equal(getVerifiedComponentWeightLb({ ...sourcedComponent, weightLb: 0 }), null);
});
