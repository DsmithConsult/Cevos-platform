import assert from "node:assert/strict";
import test from "node:test";
import motors from "../data/motors.js";
import {
  mergeMotorConfiguration,
  updateMotorConfiguration,
  updateMotorProvenance,
} from "./motorConfiguration.js";

test("canonical Phoenix motor records retain IDs and unreviewed catalog provenance", () => {
  assert.deepEqual(motors.map((motor) => [motor.id, motor.name]), [
    ["hyperdrive250", "Phoenix HyperDrive 250"],
    ["hyperdrive180", "Phoenix HyperDrive 180"],
    ["hyperdrive300", "Phoenix HyperDrive 300"],
  ]);
  for (const motor of motors) {
    assert.equal(motor.verificationStatus, "Unreviewed");
    assert.equal(motor.lastReviewedDate, null);
    assert.equal(motor.sourceUrl, null);
    assert.equal(motor.specificationProvenance.power.verificationStatus, "Unreviewed");
    assert.equal(motor.specificationProvenance.torque.verificationStatus, "Unreviewed");
  }
});

test("motor edits are immutable and reset review state without inventing verification", () => {
  const original = motors.find((motor) => motor.id === "hyperdrive250");
  const reviewed = updateMotorProvenance(original, "power", "verificationStatus", "Reviewed");
  const updated = updateMotorConfiguration(reviewed, "voltageV", 400);

  assert.equal(original.voltageV, null);
  assert.equal(updated.voltageV, 400);
  assert.equal(updated.specificationProvenance.voltageV.status, "user-provided");
  assert.equal(updated.specificationProvenance.voltageV.verificationStatus, "Unreviewed");
  assert.equal(updated.specificationProvenance.power.verificationStatus, "Reviewed");
  assert.throws(() => updateMotorProvenance(original, "power", "verificationStatus", "Verified-ish"), /not supported/);
});

test("exact motor identity merges without changing verification", () => {
  const catalogMotor = motors.find((motor) => motor.id === "hyperdrive250");
  const configured = updateMotorConfiguration(catalogMotor, "exactIdentity.modelSku", "HD250-R1");

  assert.equal(catalogMotor.exactIdentity.modelSku, null);
  assert.equal(configured.exactIdentity.modelSku, "HD250-R1");
  assert.equal(configured.specificationProvenance.exactIdentityModelSku.status, "user-provided");
  assert.equal(configured.specificationProvenance.exactIdentityModelSku.verificationStatus, "Unreviewed");
});

test("saved motor fields and provenance override catalog defaults without dropping other provenance", () => {
  const catalogMotor = motors.find((motor) => motor.id === "hyperdrive250");
  const savedMotor = updateMotorConfiguration(catalogMotor, "voltageV", 400);
  const merged = mergeMotorConfiguration(catalogMotor, savedMotor);

  assert.equal(merged.voltageV, 400);
  assert.equal(merged.specificationProvenance.voltageV.status, "user-provided");
  assert.equal(merged.specificationProvenance.power.status, "legacy-unverified");
  assert.notEqual(merged.specificationProvenance, catalogMotor.specificationProvenance);
});