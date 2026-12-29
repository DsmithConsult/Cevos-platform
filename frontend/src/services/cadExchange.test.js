
import test from "node:test";
import assert from "node:assert/strict";

import {
  validateCadImportFile,
  readCadManifest,
  createCadGeometryRecord,
} from "./cadExchange.js";

const makeFile = (name, content = "") => ({
  name,
  size: content.length,
  text: async () => content,
});

test("accepts STL geometry imports", () => {
  const result = validateCadImportFile(makeFile("vehicle.stl"));
  assert.equal(result.valid, true);
  assert.equal(result.category, "geometry");
});

test("rejects unsupported formats", () => {
  const result = validateCadImportFile(makeFile("vehicle.pdf"));
  assert.equal(result.valid, false);
});

test("creates unverified geometry records", () => {
  const record = createCadGeometryRecord(makeFile("vehicle.stl"));
  assert.equal(record.verificationStatus, "imported-unverified");
});

test("reads valid C-EVOS manifests", async () => {
  const manifest = {
    schema: "CEVOS-CAD-ENGINEERING-MANIFEST",
    schemaVersion: "1.0.0",
    project: { geometryScope: "planning-only" },
  };

  const file = makeFile("engineering.json", JSON.stringify(manifest));
  const result = await readCadManifest(file);

  assert.equal(result.project.geometryScope, "planning-only");
  assert.equal(result.verificationStatus, "imported-unverified");
});

test("rejects unsupported manifest schemas", async () => {
  const file = makeFile("engineering.json", JSON.stringify({ schema: "OTHER" }));
  await assert.rejects(() => readCadManifest(file), /Unsupported/);
});
