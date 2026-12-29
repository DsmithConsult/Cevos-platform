
import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";

import { buildCadAssemblyArchive } from "./cadAssemblyArchive.js";

const configuration = {
  vehicleGeometry: {
    exteriorDimensions: {
      lengthIn: 196.4,
      widthIn: 77.2,
      heightIn: 68.6,
    },
  },
  packagingInputs: {
    enclosureLayout: "split-multi-zone",
    installationZones: [
      { lengthMm: 850, widthMm: 700, heightMm: 240 },
      { lengthMm: 1750, widthMm: 450, heightMm: 200 },
      { lengthMm: 1150, widthMm: 900, heightMm: 220 },
    ],
  },
};

test("creates a readable CAD assembly ZIP archive", async () => {
  const blob = await buildCadAssemblyArchive(configuration);
  const archive = await JSZip.loadAsync(blob);

  assert.ok(archive.file("README.txt"));
  assert.ok(archive.file("CEVOS-CAD-assembly-manifest.json"));
});

test("includes separate STL geometry files", async () => {
  const blob = await buildCadAssemblyArchive(configuration);
  const archive = await JSZip.loadAsync(blob);

  const geometryFiles = Object.keys(archive.files).filter(
    (name) => name.startsWith("geometry/") && name.endsWith(".stl"),
  );

  assert.equal(geometryFiles.length, 6);
  assert.ok(geometryFiles.some((name) => name.includes("battery-zone-1")));
  assert.ok(geometryFiles.some((name) => name.includes("battery-zone-2")));
  assert.ok(geometryFiles.some((name) => name.includes("battery-zone-3")));
});

test("manifest retains planning-only and fitment status", async () => {
  const blob = await buildCadAssemblyArchive(configuration);
  const archive = await JSZip.loadAsync(blob);

  const manifestText = await archive
    .file("CEVOS-CAD-assembly-manifest.json")
    .async("string");

  const manifest = JSON.parse(manifestText);

  assert.equal(manifest.units, "mm");
  assert.equal(manifest.geometryScope, "planning-only");
  assert.equal(manifest.fitmentStatus, "not-performed");
});

test("includes the ground measurement register in the ZIP archive", async () => {
  const blob = await buildCadAssemblyArchive(configuration);
  const archive = await JSZip.loadAsync(blob);

  assert.ok(
    archive.file("CEVOS-QX60-ground-measurement-register.json"),
  );
});

test("exports all nine ground-referenced measurement points", async () => {
  const blob = await buildCadAssemblyArchive(configuration);
  const archive = await JSZip.loadAsync(blob);

  const registerText = await archive
    .file("CEVOS-QX60-ground-measurement-register.json")
    .async("string");

  const register = JSON.parse(registerText);

  assert.equal(register.units, "mm");
  assert.equal(register.measurementPoints.length, 9);
  assert.equal(register.coordinateSystem.origin.zMm, 0);
});

test("preserves unverified measurement coordinates in the ZIP", async () => {
  const blob = await buildCadAssemblyArchive(configuration);
  const archive = await JSZip.loadAsync(blob);

  const registerText = await archive
    .file("CEVOS-QX60-ground-measurement-register.json")
    .async("string");

  const register = JSON.parse(registerText);

  const unmeasuredPoints = register.measurementPoints.filter(
    (point) => !point.originReference,
  );

  assert.equal(unmeasuredPoints.length, 8);

  for (const point of unmeasuredPoints) {
    assert.equal(point.coordinates.xMm, null);
    assert.equal(point.coordinates.yMm, null);
    assert.equal(point.coordinates.zMm, null);
  }
});
