import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildImportSql } from "./import-vehicles.mjs";
import { validateVehicleCatalog } from "./validate-vehicles.mjs";

const catalog = JSON.parse(await readFile(new URL("../../data/vehicles.json", import.meta.url), "utf8"));

test("canonical catalog passes provenance and identity validation", () => {
  assert.deepEqual(validateVehicleCatalog(catalog), []);
});

test("all compiled variants preserve unverified source and planning provenance", () => {
  const compiled = catalog.filter((vehicle) => vehicle.identityProvenance.sourceDescription === "User-compiled vehicle dataset; source citations were not supplied.");
  assert.equal(compiled.length, 43);
  for (const vehicle of compiled) {
    assert.equal(vehicle.legacyApiId, null);
    for (const value of Object.values(vehicle.specifications)) {
      assert.equal(value.sourceUrl, null);
      assert.ok(["unknown", "user-provided"].includes(value.provenanceStatus));
    }
    for (const hint of Object.values(vehicle.plannerHints)) {
      assert.equal(hint.provenanceStatus, "user-provided");
      assert.match(hint.notes, /Unverified planning heuristic/);
    }
  }
  for (const id of ["ford-transit-connect-2018-xl-long-wheelbase", "ford-e-350-super-duty-cutaway-2018-158-wb-drw-chassis", "freightliner-mt45-step-van-2018-158-wb-walk-in-chassis", "ford-f-250-super-duty-2018-xl-xlt-crew-cab", "chevrolet-silverado-2500hd-2018-wt-lt-crew-cab", "ram-2500-2018-tradesman-crew-cab"]) {
    assert.ok(compiled.some((vehicle) => vehicle.id === id), id);
  }
  const benchmark = compiled.find((vehicle) => vehicle.id === "tesla-model-3-2018-long-range");
  assert.match(benchmark.identityProvenance.notes, /not an ICE conversion donor/);
  assert.equal(benchmark.specifications.vehicleType.value, "OEM EV benchmark reference");
});

test("unknown specifications cannot carry an invented value", () => {
  const edited = structuredClone(catalog);
  edited[0].specifications.frontAxleRatingLbs.value = 5000;
  assert.ok(validateVehicleCatalog(edited).some((error) => error.includes("unknown specifications")));
});

test("additional specifications also require valid provenance", () => {
  const edited = structuredClone(catalog);
  edited[0].specifications.payloadCapacityLbs = {
    value: 1000,
    unit: "lb",
    provenanceStatus: "unknown",
    sourceUrl: null,
    sourceDescription: "No value was available.",
    retrievedAt: null,
    notes: null,
  };
  assert.ok(validateVehicleCatalog(edited).some((error) =>
    error.includes("specifications.payloadCapacityLbs: unknown specifications")));
});

test("invalid calendar dates are rejected", () => {
  const edited = structuredClone(catalog);
  edited[0].identityProvenance.retrievedAt = "2024-02-31";
  assert.ok(validateVehicleCatalog(edited).some((error) => error.includes("ISO date")));
});

test("canonical and alias identifiers cannot collide", () => {
  const edited = structuredClone(catalog);
  edited[0].aliases.push(catalog[1].id);
  assert.ok(validateVehicleCatalog(edited).some((error) => error.includes("collides with a canonical id")));
});

test("import SQL is parameter-safe, transactional, and preserves nullable values", () => {
  const sql = buildImportSql(catalog.slice(0, 1));
  assert.match(sql, /^BEGIN;/);
  assert.match(sql, /ON CONFLICT \(canonical_id\) DO UPDATE/);
  assert.match(sql, /'null'::jsonb/);
  assert.match(sql, /'infiniti-qx60-2017'/);
  assert.match(sql, /'qx60'/);
  assert.match(sql, /RAISE EXCEPTION/);
  assert.match(sql, /COMMIT;$/);
});
