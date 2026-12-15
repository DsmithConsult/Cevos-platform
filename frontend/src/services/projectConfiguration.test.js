import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCadPreparationExport,
  buildSharedProjectConfiguration,
  getSharedModuleConfiguration,
  LEGACY_SHARED_PROJECT_SCHEMA_VERSION,
  loadProjectRevision,
  resolveProjectVehicle,
  saveProjectRevision,
  SHARED_PROJECT_SCHEMA_VERSION,
  SHARED_PROJECT_MODULES,
  validateCadPreparationExport,
} from "./projectConfiguration.js";

const draft = (overrides = {}) => ({
  name: "Shared project",
  status: "Draft",
  vehicleId: "vehicle-123",
  vehicleConfiguration: {
    id: "vehicle-123",
    canonicalId: "canonical-vehicle",
    year: 2020,
    make: "Example",
    model: "Sedan",
    wheelbaseIn: 110,
    lengthIn: 190,
    widthIn: 72,
    heightIn: 56,
  },
  batteryId: "workhorse-60kwh",
  battery: "Workhorse 60",
  batteryConfiguration: {
    id: "workhorse-60kwh",
    name: "Workhorse 60",
    capacity: 60,
    usableCapacityKWh: 54,
    weightLb: 700,
    dimensions: { lengthMm: 900, widthMm: 700, heightMm: 300 },
  },
  motorId: "motor-180",
  motor: "Motor 180",
  motorConfiguration: { id: "motor-180", power: 180, torque: 350 },
  rangeInputs: { energyConsumptionKWhPerMile: 0.3 },
  conversionCostInputs: { lineItems: { batteryPack: { expected: 8000 } } },
  weightBalanceInputs: { frontAxleWeightLb: "2000" },
  workhorseComparisonInputs: { availablePackEnvelope: { lengthMm: 1000 } },
  compatibilityEngineeringInputs: { structuralReview: "not-reviewed" },
  rangeCalculation: { status: "calculated", rangeMiles: 180 },
  costCalculation: { status: "incomplete" },
  weightBalanceCalculation: { status: "incomplete" },
  compatibilityCalculation: { classification: "requires-additional-engineering" },
  ...overrides,
});

const idFactory = (() => {
  let id = 0;
  return () => `uuid-${++id}`;
})();

test("saved vehicle references resolve legacy aliases, canonical IDs, and numeric API IDs", () => {
  const apiVehicle = {
    id: 1,
    legacyApiId: 1,
    canonicalId: "infiniti-qx60-2017",
    aliases: ["qx60"],
    make: "Infiniti",
    model: "QX60",
  };
  const vehicles = [apiVehicle];

  assert.equal(resolveProjectVehicle({ vehicleId: "qx60" }, vehicles), apiVehicle);
  assert.equal(resolveProjectVehicle({ vehicleId: "infiniti-qx60-2017" }, vehicles), apiVehicle);
  assert.equal(resolveProjectVehicle({ vehicleId: "1" }, vehicles), apiVehicle);
});

test("saved vehicle configuration remains available when its catalog record is missing", () => {
  const savedConfiguration = { id: "retired-vehicle", make: "Example", model: "Car" };

  assert.equal(
    resolveProjectVehicle({
      vehicleId: "retired-vehicle",
      vehicleConfiguration: savedConfiguration,
    }, []),
    savedConfiguration,
  );
  assert.equal(resolveProjectVehicle({ vehicleId: "missing" }, []), null);
});

test("project saves receive a stable unique ID and immutable initial revision", () => {
  const project = saveProjectRevision(null, draft(), {
    now: "2026-11-07T01:00:00.000Z",
    createUniqueId: idFactory,
  });
  assert.equal(project.id, "uuid-1");
  assert.equal(project.projectUid, project.id);
  assert.equal(project.revision, 1);
  assert.equal(project.revisionHistory.length, 1);
  assert.equal(project.revisionHistory[0].revisionId, project.revisionId);
  assert.equal(project.sharedConfiguration.components.battery.id, "workhorse-60kwh");
  assert.equal(project.sharedConfiguration.vehicle.canonicalId, "canonical-vehicle");
  assert.equal(project.sharedConfiguration.calculationResults.range.rangeMiles, 180);
});

test("configuration changes append a revision and record field-level changes without altering older snapshots", () => {
  const first = saveProjectRevision(null, draft(), {
    now: "2026-11-07T01:00:00.000Z",
    createUniqueId: idFactory,
  });
  const firstSnapshot = structuredClone(first.revisionHistory[0].snapshot);
  const second = saveProjectRevision(first, draft({
    batteryConfiguration: {
      ...draft().batteryConfiguration,
      usableCapacityKWh: 56,
    },
    rangeInputs: { energyConsumptionKWhPerMile: 0.28 },
    rangeCalculation: { status: "calculated", rangeMiles: 200 },
  }), {
    now: "2026-11-07T01:05:00.000Z",
    createUniqueId: idFactory,
  });
  assert.equal(second.id, first.id);
  assert.equal(second.projectUid, first.projectUid);
  assert.equal(second.revision, 2);
  assert.equal(second.revisionHistory.length, 2);
  assert.notEqual(second.revisionId, first.revisionId);
  assert.deepEqual(second.revisionHistory[0].snapshot, firstSnapshot);
  assert.ok(second.revisionHistory[1].changes.some((change) => change.path.includes("usableCapacityKWh")));
  assert.ok(second.revisionHistory[1].changes.some((change) => change.path === "rangeInputs.energyConsumptionKWhPerMile"));
  assert.equal(second.sharedConfiguration.components.battery.usableCapacityKWh, 56);
});

test("saving unchanged data does not silently create a new revision or change its snapshot", () => {
  const first = saveProjectRevision(null, draft(), { createUniqueId: idFactory });
  const second = saveProjectRevision(first, draft(), { createUniqueId: idFactory });
  assert.equal(second.revision, 1);
  assert.equal(second.revisionHistory.length, 1);
  assert.equal(second.revisionId, first.revisionId);
});

test("legacy saved projects are preserved as a baseline before their first revisioned update", () => {
  const legacy = { id: 17, name: "Legacy", vehicleId: "old-car", batteryId: "old-pack", motorId: "old-motor" };
  const migrated = saveProjectRevision(legacy, draft({ name: "Legacy updated" }), {
    now: "2026-11-07T01:10:00.000Z",
    createUniqueId: idFactory,
  });
  assert.equal(migrated.id, 17);
  assert.equal(migrated.revision, 2);
  assert.equal(migrated.revisionHistory[0].revision, 1);
  assert.equal(migrated.revisionHistory[0].snapshot.name, "Legacy");
  assert.equal(migrated.revisionHistory[1].snapshot.name, "Legacy updated");
});

test("CAD and performance module projections reference the same project and revision", () => {
  const project = saveProjectRevision(null, draft(), { createUniqueId: idFactory });
  const cad = getSharedModuleConfiguration(project, "cad-workspace");
  const simulator = getSharedModuleConfiguration(project, "performance-simulator");
  assert.equal(cad.projectId, simulator.projectId);
  assert.equal(cad.revision, simulator.revision);
  assert.equal(cad.revisionId, simulator.revisionId);
  assert.deepEqual(cad.vehicle, simulator.vehicle);
  assert.equal(cad.batteryDimensions.lengthMm, 900);
  assert.deepEqual(cad.requiredClearanceMm, { lengthMm: null, widthMm: null, heightMm: null });
  assert.deepEqual(cad.mounting, { status: "unknown", notes: null });
  assert.deepEqual(cad.serviceAccess, { status: "unknown", notes: null });
  assert.equal(cad.vehicleGeometry.basis, "vehicle-reference-not-donor-specific");
  assert.equal(cad.vehicleGeometry.donorSpecificGeometry.status, "not-provided");
  assert.equal(cad.availablePackEnvelopeBasis, "user-entered-unverified");
  assert.equal(cad.fitment.status, "not-performed");
  assert.equal(cad.fitment.fitmentClaim, false);
  assert.equal(cad.fitment.nextDataNeeded.length, 3);
  assert.equal(simulator.calculationResults.rangeMiles, 180);
  assert.equal(SHARED_PROJECT_MODULES.length, 6);
  assert.throws(() => getSharedModuleConfiguration(project, "unknown-module"), /Unknown shared project module/);
});

test("CAD preparation export lists missing donor and packaging data without allowing a fitment claim", () => {
  const project = draft();
  const cad = getSharedModuleConfiguration(project, "cad-workspace");
  cad.projectId = "project-cad-test";
  cad.revision = 4;
  cad.revisionId = "revision-cad-test";
  cad.components.battery.dimensions = null;
  cad.components.battery.weightLb = null;
  const validation = validateCadPreparationExport(cad);
  const exported = buildCadPreparationExport(cad);

  assert.equal(validation.exportAllowed, true);
  assert.equal(validation.status, "not-performed");
  assert.equal(validation.fitmentClaim, false);
  assert.ok(validation.blockers.some((blocker) => blocker.includes("Donor-specific")));
  assert.ok(validation.missingData.some((item) => item.includes("Battery length")));
  assert.equal(exported.exportType, "cad-preparation");
  assert.equal(exported.exportPurpose, "planning-handoff-only");
  assert.equal(exported.fitment.fitmentClaim, false);
  assert.equal(exported.evidenceReadiness.battery["battery-dimensions"].status, "missing");
  assert.deepEqual(exported.evidenceReadiness.inverter["inverter-datasheet"].evidenceIds, []);
  assert.deepEqual(exported.fitment.missingData, validation.missingData);
  assert.equal(exported.projectId, cad.projectId);
  assert.equal(exported.revision, cad.revision);
  assert.equal(exported.revisionId, cad.revisionId);
});

test("CAD projection derives donor evidence linkage from revisioned traceability records", () => {
  const project = draft({
    engineeringTraceability: {
      schemaVersion: 1,
      records: [{
        evidenceId: "cad-verified-1",
        requirementId: "vehicle-donor-geometry",
        subject: { system: "Vehicle", vehicleId: "canonical-vehicle" },
        source: { classification: "Physical Measurement", locator: "chassis:frame" },
        verificationStatus: "Verified",
      }, {
        evidenceId: "cad-pending-1",
        requirementId: "vehicle-mounting-datums",
        subject: { system: "Vehicle", vehicleId: "canonical-vehicle" },
        source: { classification: "Shop Record", locator: "shop:day-1" },
        verificationStatus: "Unverified",
      }],
    },
  });
  const cad = getSharedModuleConfiguration(project, "cad-workspace");

  assert.equal(cad.vehicleGeometry.donorSpecificGeometry.status, "evidence-linked");
  assert.deepEqual(cad.vehicleGeometry.donorSpecificGeometry.evidenceIds, ["cad-verified-1"]);
  assert.equal(cad.engineeringEvidence.length, 2);
  assert.equal(cad.fitment.status, "not-performed");
  assert.equal(cad.fitment.fitmentClaim, false);
});

test("CAD projection maps component evidence requirements without inferring verification", () => {
  const project = draft({
    engineeringTraceability: {
      schemaVersion: 1,
      records: [{
        evidenceId: "battery-dimensions-1",
        requirementId: "battery-dimensions",
        subject: { system: "Battery", componentId: "workhorse-60kwh" },
        source: { classification: "Supplier Datasheet", locator: "datasheet:pack" },
        verificationStatus: "Unverified",
      }, {
        evidenceId: "inverter-datasheet-1",
        requirementId: "inverter-datasheet",
        subject: { system: "Inverter" },
        source: { classification: "Supplier Datasheet", locator: "datasheet:inverter" },
        verificationStatus: "Verified",
      }],
    },
  });
  const cad = getSharedModuleConfiguration(project, "cad-workspace");

  assert.deepEqual(cad.componentEvidence.battery["battery-dimensions"], [{
    evidenceId: "battery-dimensions-1",
    verificationStatus: "Unverified",
    sourceClassification: "Supplier Datasheet",
    locator: "datasheet:pack",
  }]);
  assert.deepEqual(cad.componentEvidence.inverter["inverter-datasheet"], [{
    evidenceId: "inverter-datasheet-1",
    verificationStatus: "Verified",
    sourceClassification: "Supplier Datasheet",
    locator: "datasheet:inverter",
  }]);
  assert.deepEqual(cad.componentEvidence.motor["motor-power-rating"], []);
});

test("CAD projection preserves packaging clearance and interface planning inputs", () => {
  const project = draft({
    workhorseComparisonInputs: {
      availablePackEnvelope: { lengthMm: 1800, widthMm: 1200, heightMm: 400 },
      clearanceMm: { lengthMm: 25, widthMm: 20, heightMm: 15 },
      batteryWeightBudgetLb: 900,
      mountingStatus: "preliminary",
      mountingNotes: "Confirm rail spacing against measured chassis points.",
      serviceAccessStatus: "not-reviewed",
      serviceAccessNotes: "Access path has not been measured.",
    },
  });
  const cad = getSharedModuleConfiguration(project, "cad-workspace");

  assert.deepEqual(cad.requiredClearanceMm, { lengthMm: 25, widthMm: 20, heightMm: 15 });
  assert.deepEqual(cad.mounting, {
    status: "preliminary",
    notes: "Confirm rail spacing against measured chassis points.",
  });
  assert.deepEqual(cad.serviceAccess, {
    status: "not-reviewed",
    notes: "Access path has not been measured.",
  });
  assert.equal(cad.vehicleGeometry.donorSpecificGeometry.status, "not-provided");
  assert.equal(cad.fitment.status, "not-performed");
  assert.equal(cad.fitment.fitmentClaim, false);
});

test("historical revision loading returns the old inputs with current history available", () => {
  const first = saveProjectRevision(null, draft(), { createUniqueId: idFactory });
  const second = saveProjectRevision(first, draft({ name: "Changed" }), { createUniqueId: idFactory });
  second.revisionHistory[0].snapshot.sharedConfiguration.schemaVersion = LEGACY_SHARED_PROJECT_SCHEMA_VERSION;
  const historical = loadProjectRevision(second, 1);
  assert.equal(historical.name, "Shared project");
  assert.equal(historical.revision, 1);
  assert.equal(historical.sharedConfiguration.schemaVersion, SHARED_PROJECT_SCHEMA_VERSION);
  assert.equal(historical.sharedConfiguration.components.battery.nominalCapacityKWh, 60);
  assert.equal(historical.id, second.id);
  assert.equal(historical.revisionHistory.length, 2);
  assert.throws(() => loadProjectRevision(second, 7), /does not exist/);
});

test("revision round-trip preserves selected component provenance and CAD packaging inputs", () => {
  const first = saveProjectRevision(null, draft({
    batteryConfiguration: {
      ...draft().batteryConfiguration,
      specificationProvenance: { packWeightLb: { status: "estimated" } },
    },
    motorConfiguration: {
      ...draft().motorConfiguration,
      specificationProvenance: { voltageV: { status: "user-provided" } },
    },
    workhorseComparisonInputs: {
      availablePackEnvelope: { lengthMm: 1800, widthMm: 1200, heightMm: 400 },
      clearanceMm: { lengthMm: 25, widthMm: 20, heightMm: 15 },
      batteryWeightBudgetLb: 900,
      mountingStatus: "preliminary",
      mountingNotes: "Measure rail spacing.",
      serviceAccessStatus: "not-reviewed",
      serviceAccessNotes: "Access path unknown.",
    },
  }), { createUniqueId: idFactory });
  const second = saveProjectRevision(first, draft({ name: "Updated project" }), { createUniqueId: idFactory });
  const historical = loadProjectRevision(second, 1);
  const cad = getSharedModuleConfiguration(historical, "cad-workspace");

  assert.equal(historical.batteryConfiguration.specificationProvenance.packWeightLb.status, "estimated");
  assert.equal(historical.motorConfiguration.specificationProvenance.voltageV.status, "user-provided");
  assert.deepEqual(cad.requiredClearanceMm, { lengthMm: 25, widthMm: 20, heightMm: 15 });
  assert.equal(cad.mounting.status, "preliminary");
  assert.equal(cad.serviceAccess.notes, "Access path unknown.");
  assert.equal(historical.revision, 1);
  assert.equal(historical.revisionHistory.length, 2);
});

test("shared configuration retains nullable specifications rather than inventing values", () => {
  const shared = buildSharedProjectConfiguration(draft({
    vehicleConfiguration: { id: "id", make: "Example", model: "Unknown" },
    batteryConfiguration: { id: "pack", capacity: 60, usableCapacityKWh: null },
  }));
  assert.equal(shared.vehicle.exteriorDimensions.wheelbaseIn, null);
  assert.equal(shared.components.battery.usableCapacityKWh, null);
  assert.equal(shared.components.battery.weightLb, null);
});

test("shared component contract exports provenance and future geometry fields", () => {
  const shared = buildSharedProjectConfiguration(draft({
    batteryConfiguration: {
      id: "workhorse-60kwh",
      exactIdentity: {
        manufacturer: "Example Battery Co",
        modelSku: "WB60-R1",
        datasheetTitle: "60 kWh Pack Datasheet",
        documentRevision: "Rev A",
        documentUrl: "https://supplier.example/battery.pdf",
      },
      name: "Workhorse 60 kWh Pack",
      capacity: 60,
      usableCapacityKWh: 57,
      weightLb: 850,
      dimensions: { lengthMm: 1750, widthMm: 1300, heightMm: 125 },
      sourceUrl: "https://supplier.example/battery.pdf",
      verificationStatus: "Reviewed",
      lastReviewedDate: "2026-12-02",
      packSpecificEnergyWhKg: 175,
      volumetricEnergyDensityWhL: null,
      specificationProvenance: { weightLb: { status: "estimated" } },
    },
    motorConfiguration: {
      id: "hyperdrive180",
      exactIdentity: {
        manufacturer: "Phoenix Motors",
        modelSku: "HD180-R1",
        datasheetTitle: "HyperDrive 180 Datasheet",
        documentRevision: "Rev B",
        documentUrl: "https://supplier.example/motor.pdf",
      },
      name: "Phoenix HyperDrive 180",
      power: 180,
      torque: 350,
      weightLb: 240,
      voltageV: 400,
      coolingMethod: "Liquid",
      sourceUrl: "https://supplier.example/motor.pdf",
      verificationStatus: "Reviewed",
      lastReviewedDate: "2026-12-02",
      specificationProvenance: { voltageV: { status: "user-provided" } },
    },
  }));

  assert.equal(shared.schemaVersion, SHARED_PROJECT_SCHEMA_VERSION);
  assert.deepEqual(shared.components.battery, {
    id: "workhorse-60kwh",
    name: "Workhorse 60 kWh Pack",
    chemistry: null,
    nominalCapacityKWh: 60,
    usableCapacityKWh: 57,
    weightLb: 850,
    dimensions: { lengthMm: 1750, widthMm: 1300, heightMm: 125 },
    sourceUrl: "https://supplier.example/battery.pdf",
    verificationStatus: "Reviewed",
    reviewedDate: "2026-12-02",
    specificEnergyWhKg: 175,
    volumetricEnergyDensityWhL: null,
    specificationProvenance: { weightLb: { status: "estimated" } },
    configuration: shared.components.battery.configuration,
  });
  assert.equal(shared.components.battery.configuration.exactIdentity.modelSku, "WB60-R1");
  assert.equal(shared.components.motor.configuration.exactIdentity.modelSku, "HD180-R1");
  assert.equal(shared.components.motor.motorMassLb, 240);
  assert.equal(shared.components.motor.voltageV, 400);
  assert.equal(shared.components.motor.coolingMethod, "Liquid");
  assert.equal(shared.components.motor.sourceUrl, "https://supplier.example/motor.pdf");
  assert.equal(shared.components.motor.verificationStatus, "Reviewed");
  assert.equal(shared.components.motor.reviewedDate, "2026-12-02");
  assert.deepEqual(shared.components.motor.specificationProvenance, { voltageV: { status: "user-provided" } });
  assert.deepEqual(shared.components.inverter, {
    exactPartNumber: null,
    datasheetReference: null,
    datasheetUrl: null,
    documentRevision: null,
    verificationStatus: "Unreviewed",
    reviewedDate: null,
    specificationProvenance: {},
  });
});
