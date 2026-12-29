
import test from "node:test";
import assert from "node:assert/strict";

import {
  GROUND_REFERENCE_ORIGIN,
  GROUND_REFERENCE_UNITS,
  createGroundReferencedMeasurementRegister,
} from "./groundReferencedMeasurements.js";

test("defines the ground plane as Z zero", () => {
  assert.equal(GROUND_REFERENCE_ORIGIN.zMm, 0);
  assert.equal(GROUND_REFERENCE_UNITS, "mm");
});

test("creates the expected QX60 measurement register", () => {
  const register = createGroundReferencedMeasurementRegister();

  assert.equal(register.targetVehicle, "2017 Infiniti QX60 AWD");
  assert.equal(register.measurementPoints.length, 9);
});

test("defines the front axle ground projection as the origin", () => {
  const register = createGroundReferencedMeasurementRegister();
  const origin = register.measurementPoints.find(
    (point) => point.id === "front-axle-centerline",
  );

  assert.deepEqual(origin.coordinates, {
    xMm: 0,
    yMm: 0,
    zMm: 0,
  });

  assert.equal(origin.originReference, true);
});

test("leaves unmeasured coordinates null", () => {
  const register = createGroundReferencedMeasurementRegister();

  const unmeasured = register.measurementPoints.filter(
    (point) => !point.originReference,
  );

  assert.equal(unmeasured.length, 8);

  for (const point of unmeasured) {
    assert.equal(point.coordinates.xMm, null);
    assert.equal(point.coordinates.yMm, null);
    assert.equal(point.coordinates.zMm, null);
    assert.equal(point.verificationStatus, "Awaiting physical measurement");
  }
});

test("provides measurement traceability fields", () => {
  const register = createGroundReferencedMeasurementRegister();

  for (const point of register.measurementPoints) {
    assert.ok("measurementMethod" in point);
    assert.ok("source" in point);
    assert.ok("uncertaintyMm" in point);
    assert.ok("verificationStatus" in point);
  }
});

test("does not claim physical donor measurements", () => {
  const register = createGroundReferencedMeasurementRegister();

  assert.equal(register.physicalMeasurementStatus, "Not yet measured");
  assert.ok(
    register.limitations.some((item) =>
      item.includes("No physical donor measurements"),
    ),
  );
});
