import assert from "node:assert/strict";
import test from "node:test";
import { applyBatteryInstallationLayout, getWeightBalanceEstimate, updateCadPlacementOffset } from "./weightBalance.js";

const completeInputs = {
  vehicleWeightLb: "4000",
  frontAxleWeightLb: "2400",
  wheelbaseIn: "120",
  removedDrivetrainWeightLb: "500",
  removedDrivetrainPositionIn: "20",
  batteryWeightLb: "900",
  batteryPositionIn: "60",
  motorWeightLb: "200",
  motorPositionIn: "20",
};

test("CAD longitudinal offsets shift axle loads without changing total weight", () => {
  const baseline = getWeightBalanceEstimate(completeInputs);
  const shifted = updateCadPlacementOffset(completeInputs, "battery", "x", 254);
  const result = getWeightBalanceEstimate(shifted);
  assert.equal(shifted.batteryPositionIn, 50);
  assert.equal(result.frontAxleLoadLb - baseline.frontAxleLoadLb, 75);
  assert.equal(result.rearAxleLoadLb - baseline.rearAxleLoadLb, -75);
  assert.equal(result.estimatedVehicleWeightLb, baseline.estimatedVehicleWeightLb);
  const returned = updateCadPlacementOffset(shifted, "battery", "x", 0);
  assert.equal(returned.batteryPositionIn, 60);
  const motor = updateCadPlacementOffset(returned, "motor", "x", -254);
  assert.equal(motor.motorPositionIn, 30);
  assert.ok(Math.abs(getWeightBalanceEstimate(motor).rearAxleLoadLb - baseline.rearAxleLoadLb - 200 / 12) < 1e-9);
  assert.equal(updateCadPlacementOffset(motor, "motor", "y", 100).motorPositionIn, 30);
  assert.equal(updateCadPlacementOffset({ ...completeInputs, batteryPositionIn: "" }, "battery", "x", 100).batteryPositionIn, "");
});

test("calculates static axle loads from removed and added component positions", () => {
  const result = getWeightBalanceEstimate(completeInputs);

  assert.equal(result.status, "calculated");
  assert.ok(Math.abs(result.frontAxleLoadLb - 2600) < 1e-9);
  assert.ok(Math.abs(result.rearAxleLoadLb - 2000) < 1e-9);
  assert.equal(result.estimatedVehicleWeightLb, 4600);
  assert.ok(Math.abs(result.frontAxlePercent - 2600 / 4600 * 100) < 1e-9);
});

test("allows a zero removed mass without requiring a position", () => {
  const inputs = {
    ...completeInputs,
    removedDrivetrainWeightLb: "0",
    removedDrivetrainPositionIn: "",
  };
  const result = getWeightBalanceEstimate(inputs);

  assert.equal(result.status, "calculated");
  assert.equal(result.estimatedVehicleWeightLb, 5100);
});

test("reports missing inputs without treating blank fields as zero", () => {
  const result = getWeightBalanceEstimate({ ...completeInputs, batteryWeightLb: "" });

  assert.equal(result.status, "incomplete");
  assert.deepEqual(result.missing, ["Battery weight"]);
});

test("rejects axle positions outside the wheelbase", () => {
  const result = getWeightBalanceEstimate({ ...completeInputs, motorPositionIn: "121" });

  assert.equal(result.status, "invalid");
  assert.ok(result.errors.includes("Motor position must be between 0 and the wheelbase."));
});

test("rejects invalid baseline axle weights", () => {
  const result = getWeightBalanceEstimate({ ...completeInputs, frontAxleWeightLb: "4000" });

  assert.equal(result.status, "invalid");
  assert.ok(result.errors.includes(
    "Front axle scale weight must be greater than zero and less than vehicle curb weight."
  ));
});

test("compares estimated axle loads only with positive user-entered ratings", () => {
  const result = getWeightBalanceEstimate({
    ...completeInputs,
    frontAxleRatingLb: "2500",
    rearAxleRatingLb: "2500",
  });
  const invalid = getWeightBalanceEstimate({
    ...completeInputs,
    frontAxleRatingLb: "0",
  });
  const malformed = getWeightBalanceEstimate({
    ...completeInputs,
    rearAxleRatingLb: "unknown",
  });
  const invalidGrossRating = getWeightBalanceEstimate({
    ...completeInputs,
    grossVehicleWeightRatingLb: "0",
  });

  assert.equal(result.status, "calculated");
  assert.equal(result.axleRatings.front.exceedsRating, true);
  assert.ok(Math.abs(result.axleRatings.front.differenceLb - (-100)) < 1e-9);
  assert.equal(result.axleRatings.rear.exceedsRating, false);
  assert.ok(Math.abs(result.axleRatings.rear.differenceLb - 500) < 1e-9);
  assert.equal(invalid.status, "invalid");
  assert.ok(invalid.errors.includes("Front axle rating must be a positive number when provided."));
  assert.equal(malformed.status, "invalid");
  assert.ok(malformed.errors.includes("Rear axle rating must be a positive number when provided."));
  assert.equal(invalidGrossRating.status, "invalid");
  assert.ok(invalidGrossRating.errors.includes(
    "Gross vehicle weight rating must be a positive number when provided."
  ));
});

test("compares estimated vehicle weight with an optional user-entered GVWR", () => {
  const result = getWeightBalanceEstimate({
    ...completeInputs,
    grossVehicleWeightRatingLb: "4500",
  });

  assert.equal(result.status, "calculated");
  assert.equal(result.grossVehicleWeightRating.exceedsRating, true);
  assert.equal(result.grossVehicleWeightRating.loadPercent, 4600 / 4500 * 100);
  assert.equal(result.grossVehicleWeightRating.differenceLb, -100);
});

test("includes optional occupants and cargo weight at its entered position", () => {
  const result = getWeightBalanceEstimate({
    ...completeInputs,
    occupantsCargoWeightLb: "200",
    occupantsCargoPositionIn: "120",
    grossVehicleWeightRatingLb: "4700",
  });
  const missingPosition = getWeightBalanceEstimate({
    ...completeInputs,
    occupantsCargoWeightLb: "200",
  });
  const invalidPosition = getWeightBalanceEstimate({
    ...completeInputs,
    occupantsCargoWeightLb: "200",
    occupantsCargoPositionIn: "121",
  });
  const positionWithoutWeight = getWeightBalanceEstimate({
    ...completeInputs,
    occupantsCargoPositionIn: "50",
  });

  assert.equal(result.status, "calculated");
  assert.ok(Math.abs(result.frontAxleLoadLb - 2600) < 1e-9);
  assert.ok(Math.abs(result.rearAxleLoadLb - 2200) < 1e-9);
  assert.ok(Math.abs(result.estimatedVehicleWeightLb - 4800) < 1e-9);
  assert.equal(result.grossVehicleWeightRating.exceedsRating, true);
  assert.equal(result.grossVehicleWeightRating.differenceLb, -100);
  assert.equal(missingPosition.status, "incomplete");
  assert.deepEqual(missingPosition.missing, ["Occupants and cargo position"]);
  assert.equal(invalidPosition.status, "invalid");
  assert.ok(invalidPosition.errors.includes(
    "Occupants and cargo position must be between 0 and the wheelbase."
  ));
  assert.equal(positionWithoutWeight.status, "invalid");
  assert.ok(positionWithoutWeight.errors.includes(
    "Enter occupants and cargo weight when a position is provided."
  ));
});

test("includes added components at their entered longitudinal positions", () => {
  const result = getWeightBalanceEstimate({
    ...completeInputs,
    additionalComponents: [{
      name: "Inverter",
      direction: "added",
      weightLb: "100",
      positionIn: "100",
    }],
  });

  assert.equal(result.status, "calculated");
  assert.ok(Math.abs(result.frontAxleLoadLb - (2600 + 100 * 20 / 120)) < 1e-9);
  assert.ok(Math.abs(result.rearAxleLoadLb - (2000 + 100 * 100 / 120)) < 1e-9);
  assert.equal(result.estimatedVehicleWeightLb, 4700);
});

test("subtracts removed components and rejects invalid component input", () => {
  const removed = getWeightBalanceEstimate({
    ...completeInputs,
    additionalComponents: [{
      name: "Fuel tank",
      direction: "removed",
      weightLb: "40",
      positionIn: "20",
    }],
  });
  const invalid = getWeightBalanceEstimate({
    ...completeInputs,
    additionalComponents: [{
      name: "Inverter",
      direction: "added",
      weightLb: "100",
      positionIn: "121",
    }],
  });
  const incomplete = getWeightBalanceEstimate({
    ...completeInputs,
    additionalComponents: [{
      name: "",
      direction: "added",
      weightLb: "",
      positionIn: "",
    }],
  });

  assert.equal(removed.status, "calculated");
  assert.ok(Math.abs(removed.estimatedVehicleWeightLb - 4560) < 1e-9);
  assert.equal(invalid.status, "invalid");
  assert.ok(invalid.errors.includes("Additional component 1 position must be between 0 and the wheelbase."));
  assert.equal(incomplete.status, "incomplete");
  assert.deepEqual(incomplete.missing, [
    "Additional component 1 name",
    "Additional component 1 weight",
    "Additional component 1 position",
  ]);
});

test("applies 1-zone, 2-zone, and 3-zone battery installation presets across wheelbase zones", () => {
  const threeZone = applyBatteryInstallationLayout(
    { ...completeInputs, batteryWeightLb: "1040", batteryPositionIn: "72" },
    "3-zone-front-tunnel-rear",
    1040,
    120,
  );
  assert.equal(threeZone.batteryInstallationPreset, "3-zone-front-tunnel-rear");
  assert.equal(threeZone.additionalComponents.length, 2);
  const totalZoneMass = Number(threeZone.batteryWeightLb) + threeZone.additionalComponents.reduce((sum, c) => sum + Number(c.weightLb), 0);
  assert.equal(Math.round(totalZoneMass), 1040);

  const estimate = getWeightBalanceEstimate(threeZone);
  assert.equal(estimate.status, "calculated");
  assert.equal(Math.round(estimate.estimatedVehicleWeightLb), 4740);
});
