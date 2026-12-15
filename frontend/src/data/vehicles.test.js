import test from "node:test";
import assert from "node:assert/strict";
import vehicles from "./vehicles.js";

test("canonical catalog preserves the planner IDs and legacy API identifiers", () => {
  assert.equal(vehicles.length, 63);
  assert.equal(vehicles[0].id, "qx60");
  assert.equal(vehicles[0].canonicalId, "infiniti-qx60-2017");
  assert.equal(vehicles[0].legacyApiId, 1);
  assert.equal(vehicles[0].bodyStyle, "Luxury SUV");
  assert.deepEqual(
    vehicles.slice(0, 20).map((vehicle) => vehicle.id),
    [
      "qx60", "explorer", "accord", "sprinter", "model3", "mustang-2015",
      "f150-2018", "silverado-2017", "wrangler-2015", "civic-2017",
      "camry-2018", "prius-2016", "miata-2016", "bmw-3-series-2015",
      "tacoma-2017", "transit-2019", "promaster-2019", "ram-1500-2018",
      "outback-2018", "golf-2017",
    ]
  );
  assert.deepEqual(vehicles.slice(0, 20).map((vehicle) => vehicle.legacyApiId), Array.from({ length: 20 }, (_, i) => i + 1));
});

test("canonical adapter keeps provenance and does not invent absent payload capacity", () => {
  const qx60 = vehicles.find((vehicle) => vehicle.id === "qx60");

  assert.equal(qx60?.curbWeightLbs, 4385);
  assert.equal(qx60?.payloadCapacityLbs, null);
  assert.equal(qx60?.specifications.curbWeightLbs.provenanceStatus, "legacy-unverified");
  assert.match(qx60?.specifications.curbWeightLbs.notes, /sources disagree/);
  assert.match(qx60?.specifications.bodyStyle.notes, /planner catalog records/);
  assert.equal(qx60?.specifications.frontAxleRatingLbs.value, null);
  assert.equal(qx60?.specifications.frontAxleRatingLbs.provenanceStatus, "unknown");
});

test("canonical catalog allows distinct model-year and trim variants", () => {
  const keys = vehicles.map(({ make, model, year, trim }) => `${make}|${model}|${year}|${trim}`);
  assert.equal(new Set(keys).size, vehicles.length);
});

test("compiled variants expose unverified specifications and benchmark classification", () => {
  const transit = vehicles.find((vehicle) => vehicle.canonicalId === "ford-transit-connect-2018-xl-long-wheelbase");
  assert.equal(transit.payloadCapacityLbs, 1610);
  assert.equal(transit.specifications.payloadCapacityLbs.provenanceStatus, "user-provided");
  assert.equal(transit.plannerHints.estimatedRange.provenanceStatus, "user-provided");
  assert.match(transit.plannerHints.estimatedRange.notes, /Unverified planning heuristic/);
  assert.equal(vehicles.find((vehicle) => vehicle.canonicalId === "tesla-model-3-2018-long-range").vehicleType, "OEM EV benchmark reference");
});
