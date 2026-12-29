import { buildCadAssemblyArchive } from "../services/cadAssemblyArchive.js";
import test from "node:test";
import assert from "node:assert/strict";

import { buildCadAssemblyExport } from "./cadAssemblyExport.js";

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

test("exports separate STL files for assembly objects", () => {
  const result = buildCadAssemblyExport(configuration);

  assert.ok(result.files.length >= 5);
  assert.ok(result.files.every((file) => file.fileName.endsWith(".stl")));
  assert.ok(result.files.every((file) => file.content.includes("facet normal")));
});

test("exports three separately identified battery zones", () => {
  const result = buildCadAssemblyExport(configuration);
  const zones = result.manifest.objects.filter(
    (object) => object.role === "battery-enclosure-planning",
  );

  const vehicleLength =
  configuration.vehicleGeometry.exteriorDimensions.lengthIn * 25.4;
  assert.equal(zones.length, 3);
  assert.deepEqual(
    zones.map((zone) => zone.id),
    ["battery-zone-1", "battery-zone-2", "battery-zone-3"],
  );
});

test("includes motor and inverter planning objects", () => {
  const result = buildCadAssemblyExport(configuration);
  const names = result.manifest.objects.map((object) => object.name);

  assert.ok(names.includes("Motor_Drive_Unit"));
  assert.ok(names.includes("Inverter"));
});

test("declares millimeter units and planning-only status", () => {
  const result = buildCadAssemblyExport(configuration);

  assert.equal(result.manifest.units, "mm");
  assert.equal(result.manifest.geometryScope, "planning-only");
  assert.equal(result.manifest.fitmentStatus, "not-performed");
});

test("exports expected vehicle reference dimensions", () => {
  const result = buildCadAssemblyExport(configuration);
  const vehicle = result.manifest.objects.find(
    (object) => object.id === "vehicle-reference-envelope",
  );

  assert.equal(vehicle.dimensionsMm[0], 196.4 * 25.4);
  assert.equal(vehicle.dimensionsMm[1], 77.2 * 25.4);
});

test("does not claim measured or approved geometry", () => {
  const result = buildCadAssemblyExport(configuration);

  assert.ok(
    result.manifest.limitations.some((item) =>
      item.includes("not measured donor CAD"),
    ),
  );

  assert.ok(
    result.manifest.limitations.some((item) =>
      item.includes("No fitment"),
    ),
  );
});

test("applies battery and motor placement offsets", () => {
  const result = buildCadAssemblyExport(configuration, {
    batteryOffset: { x: 10, y: 20, z: 30 },
    motorOffset: { x: 40, y: 50, z: 60 },
  });

  const motor = result.manifest.objects.find(
    (item) => item.id === "motor-drive-unit"
  );

  const vehicleLength =
    configuration.vehicleGeometry.exteriorDimensions.lengthIn * 25.4;

  assert.equal(motor.centerMm[0], vehicleLength * 0.22 + 40);
  assert.equal(motor.centerMm[1], 50);
  assert.equal(motor.centerMm[2], 230);
});
test("documents the provisional factory-to-C-EVOS axis mapping", () => {
  const result = buildCadAssemblyExport(configuration);
  const reference = result.manifest.factoryReferenceDimensions;

  assert.equal(
    reference.coordinateTransformation.axisMapping.factoryXPositive,
    "Vehicle right",
  );

  assert.equal(
    reference.coordinateTransformation.axisMapping.factoryYPositive,
    "Vehicle rear",
  );

  assert.equal(
    reference.coordinateTransformation.axisMapping.cevosXPositive,
    "Vehicle front",
  );

  assert.equal(
    reference.coordinateTransformation.axisMapping.cevosYPositive,
    "Vehicle left",
  );

  assert.equal(
    reference.coordinateTransformation.status,
    "Provisional; not applied to geometry",
  );
});

test("preserves the unresolved vertical datum offset", () => {
  const result = buildCadAssemblyExport(configuration);
  const vertical =
    result.manifest.factoryReferenceDimensions
      .coordinateTransformation.verticalOrigin;

  assert.equal(vertical.deltaZmm, null);
  assert.equal(vertical.status, "Unresolved");
});

test("records the provisional 165 mm ground-clearance reference", () => {
  const result = buildCadAssemblyExport(configuration);
  const clearance =
    result.manifest.factoryReferenceDimensions.groundClearanceReference;

  assert.equal(clearance.valueMm, 165);
  assert.equal(clearance.valueInches, 6.5);
  assert.equal(clearance.datumRelationship, "Not established");
  assert.equal(clearance.compatibilityStatus, "Not independently verified for 2017");
});

test("does not apply the factory coordinate transformation to geometry", () => {
  const result = buildCadAssemblyExport(configuration);
  const transformation =
    result.manifest.factoryReferenceDimensions.coordinateTransformation;

  assert.equal(transformation.geometryTransformationApplied, false);
  assert.equal(transformation.horizontalOrigin.deltaXmm, 0);
  assert.equal(transformation.horizontalOrigin.deltaYmm, 0);
  assert.equal(transformation.verticalOrigin.deltaZmm, null);
});test("defines the ground plane as the vertical origin", () => {
  const result = buildCadAssemblyExport(configuration);
  const model = result.manifest.groundReferencedMeasurementModel;

  assert.equal(model.coordinateSystem.groundPlaneZMm, 0);
  assert.equal(model.coordinateSystem.units, "mm");
  assert.equal(
    model.coordinateSystem.verificationStatus,
    "Planning convention; physical donor not measured",
  );
});

test("preserves unmeasured ground-referenced mounting heights", () => {
  const result = buildCadAssemblyExport(configuration);
  const measurements =
    result.manifest.groundReferencedMeasurementModel.referenceMeasurements;

  assert.equal(measurements.frontUnderbodyHeightMm, null);
  assert.equal(measurements.rearUnderbodyHeightMm, null);
  assert.equal(measurements.motorMountingHeightMm, null);
  assert.equal(measurements.inverterMountingHeightMm, null);
  assert.deepEqual(measurements.batteryMountingHeightsMm, []);
});

test("keeps ground-referenced model separate from existing CAD geometry", () => {
  const result = buildCadAssemblyExport(configuration);
  const integration =
    result.manifest.groundReferencedMeasurementModel.geometryIntegration;

  assert.equal(integration.appliedToExistingCadGeometry, false);
  assert.equal(integration.existingStlFilesModified, false);
  assert.equal(integration.manufacturingApproval, false);
});

test("documents physical measurement requirements", () => {
  const result = buildCadAssemblyExport(configuration);
  const requirements =
    result.manifest.groundReferencedMeasurementModel.measurementRequirements;

  assert.ok(requirements.some((item) => item.includes("level ground plane")));
  assert.ok(requirements.some((item) => item.includes("tire pressure")));
  assert.ok(requirements.some((item) => item.includes("measurement uncertainty")));
});