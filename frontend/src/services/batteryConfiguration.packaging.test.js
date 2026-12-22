import assert from "node:assert/strict";
import test from "node:test";
import { getBatteryPackagingChecks, validatePackagingInputs } from "./batteryConfiguration.js";

const battery = {
  dimensions: { lengthMm: 900, widthMm: 700, heightMm: 300 },
  weightLb: 700,
  specificationProvenance: {
    lengthMm: { status: "estimated" },
    widthMm: { status: "user-provided" },
    heightMm: { status: "verified" },
    packWeightLb: { status: "estimated" },
  },
};

test("packaging checks distinguish pass, marginal, fail, and unknown from entered limits", () => {
  const checks = getBatteryPackagingChecks(battery, {
    lengthMm: 1000,
    widthMm: 700,
    heightMm: 250,
  }, 700);

  assert.deepEqual(checks.map(({ label, status }) => [label, status]), [
    ["Length Fit", "PASS"],
    ["Width Fit", "MARGINAL"],
    ["Height Fit", "FAIL"],
    ["Mass Fit", "MARGINAL"],
  ]);
  assert.equal(checks[0].provenance, "estimated");
  assert.match(checks[1].detail, /no clearance margin is modeled/);
});

test("missing battery or measured envelope inputs remain Not Assessed", () => {
  const checks = getBatteryPackagingChecks({ dimensions: {}, weightLb: null }, {}, null);
  assert.ok(checks.every((check) => check.status === "NOT ASSESSED"));
});

test("required clearances reduce the usable envelope before fit is assessed", () => {
  const checks = getBatteryPackagingChecks(battery, {
    lengthMm: 1000,
    widthMm: 800,
    heightMm: 350,
  }, null, {
    clearanceMm: { lengthMm: 50, widthMm: 100, heightMm: 25 },
  });

  assert.deepEqual(checks.slice(0, 3).map(({ status }) => status), ["PASS", "MARGINAL", "PASS"]);
  assert.equal(checks[0].limit, 950);
  assert.equal(checks[1].limit, 700);
  assert.match(checks[0].detail, /50\.0 mm below the entered limit/);
});

test("packaging metadata validation rejects negative clearances and unknown statuses", () => {
  assert.deepEqual(validatePackagingInputs({
    clearanceMm: { lengthMm: -1 },
    mountingStatus: "approved",
    serviceAccessStatus: "verified",
  }), [
    "Length clearance must be a non-negative number or unknown.",
    "Mounting status must be unknown, not-reviewed, preliminary, or reviewed.",
    "Service-access status must be unknown, not-reviewed, preliminary, or reviewed.",
  ]);
});
test("evaluates Split-Zone Volume Fit instead of single-box length/width when split-multi-zone is active", () => {
  const splitPack = {
    dimensions: { lengthMm: 2100, widthMm: 1500, heightMm: 130 },
    weightLb: 1040,
    specificationProvenance: {
      lengthMm: { status: "estimated" },
      heightMm: { status: "estimated" },
      packWeightLb: { status: "estimated" },
    },
  };
  const checks = getBatteryPackagingChecks(
    splitPack,
    { lengthMm: 1950, widthMm: 1450, heightMm: 180 },
    1100,
    {
      clearanceMm: { lengthMm: 100, widthMm: 75, heightMm: 25 },
      enclosureLayout: "split-multi-zone",
      installationZones: [
        { zoneName: "Front Bay Cradle", lengthMm: 850, widthMm: 700, heightMm: 240 },
        { zoneName: "Center Tunnel Spine", lengthMm: 1750, widthMm: 450, heightMm: 200 },
        { zoneName: "Rear Fuel/Cargo Well", lengthMm: 1150, widthMm: 900, heightMm: 220 },
      ],
    },
  );
  assert.equal(checks[0].label, "Split-Zone Volume Fit");
  assert.equal(checks[0].status, "PASS");
  assert.equal(checks[1].label, "Height Fit");
  assert.equal(checks[1].status, "PASS");
  assert.equal(checks[2].label, "Mass Fit");
  assert.equal(checks[2].status, "PASS");
});
