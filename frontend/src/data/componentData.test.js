import assert from "node:assert/strict";
import test from "node:test";
import batteries from "./batteries.js";
import motors from "./motors.js";
import { getVerifiedComponentWeightLb } from "../services/componentData.js";

test("catalog components declare unknown mass instead of implying a specification", () => {
  for (const component of [...batteries, ...motors]) {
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
    assert.equal(battery.weightLb, null);
    assert.equal(battery.weightSourceUrl, null);
    assert.equal(battery.chemistry, null);
    assert.equal(battery.usableCapacityKWh, null);
    assert.equal(battery.costs.completePackPrice, null);
    assert.equal(battery.costs.cellPrice, null);
  }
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
