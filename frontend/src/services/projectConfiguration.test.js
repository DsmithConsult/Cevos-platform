import assert from "node:assert/strict";
import test from "node:test";
import {
  buildSharedProjectConfiguration,
  getSharedModuleConfiguration,
  loadProjectRevision,
  resolveProjectVehicle,
  saveProjectRevision,
  SHARED_PROJECT_MODULES,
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
  assert.equal(simulator.calculationResults.rangeMiles, 180);
  assert.equal(SHARED_PROJECT_MODULES.length, 6);
  assert.throws(() => getSharedModuleConfiguration(project, "unknown-module"), /Unknown shared project module/);
});

test("historical revision loading returns the old inputs with current history available", () => {
  const first = saveProjectRevision(null, draft(), { createUniqueId: idFactory });
  const second = saveProjectRevision(first, draft({ name: "Changed" }), { createUniqueId: idFactory });
  const historical = loadProjectRevision(second, 1);
  assert.equal(historical.name, "Shared project");
  assert.equal(historical.revision, 1);
  assert.equal(historical.id, second.id);
  assert.equal(historical.revisionHistory.length, 2);
  assert.throws(() => loadProjectRevision(second, 7), /does not exist/);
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
