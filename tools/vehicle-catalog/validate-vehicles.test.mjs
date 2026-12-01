import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildImportSql } from "./import-vehicles.mjs";
import { validateVehicleCatalog } from "./validate-vehicles.mjs";

const catalog = JSON.parse(await readFile(new URL("../../data/vehicles.json", import.meta.url), "utf8"));

test("canonical catalog passes provenance and identity validation", () => {
  assert.deepEqual(validateVehicleCatalog(catalog), []);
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
