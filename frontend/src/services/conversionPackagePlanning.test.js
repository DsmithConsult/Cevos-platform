import assert from "node:assert/strict";
import test from "node:test";
import { analyzeEvidenceGaps, getRequirementTemplate } from "./engineeringTraceability.js";
import {
  BUILD_READINESS_STAGES,
  BOM_CLASSIFICATIONS,
  CONVERSION_TASK_CATEGORIES,
  CONVERSION_TASK_STATUSES,
  createDefaultConversionTasks,
  DONOR_SURVEY_TASKS,
  createBomLineItem,
  normalizeProjectBomLines,
  getProjectBomSummary,
  updateProjectBomLine,
  addProjectBomLine,
  removeProjectBomLine,
  createConversionTask,
  createProjectBom,
  getConversionEvidenceActions,
  getConversionTaskSummary,
  getProjectBlockers,
  getTraceabilitySummary,
  normalizeConversionTasks,
  normalizeProjectBom,
  QX60_CRITICAL_CONFLICTS,
  updateConversionTaskRecord,
  evaluateReadiness,
} from "./conversionPackagePlanning.js";

test("defines the project readiness lifecycle and initializes all task categories", () => {
  assert.deepEqual(BUILD_READINESS_STAGES, [
    "Research Phase",
    "Vehicle Located",
    "Vehicle Verified",
    "Engineering Review",
    "Build Ready",
    "Conversion Complete",
  ]);
  const tasks = createDefaultConversionTasks();
  assert.equal(tasks.length, CONVERSION_TASK_CATEGORIES.length + DONOR_SURVEY_TASKS.length);
  assert.ok(tasks.every((task) => task.status === "Not Started"));
  assert.equal(DONOR_SURVEY_TASKS.length, 5);
  assert.equal(CONVERSION_TASK_STATUSES.length, 4);
  assert.equal(normalizeConversionTasks({ measurements: "Complete" })
    .find((task) => task.categoryId === "measurements").status, "Complete");
  assert.deepEqual(getConversionTaskSummary(tasks), {
    "Not Started": CONVERSION_TASK_CATEGORIES.length + DONOR_SURVEY_TASKS.length,
    "In Progress": 0,
    Complete: 0,
    Blocked: 0,
  });
});

test("creates a categorized project BOM without treating estimates as selected parts", () => {
  const bom = createProjectBom({
    vehicle: { year: 2017, make: "Infiniti", model: "QX60" },
    battery: { name: "Example pack" },
    motor: null,
  });
  assert.deepEqual(bom.map(({ category }) => category), [
    "Vehicle",
    "Battery",
    "Motor",
    "Inverter",
    "HV Components",
    "Charging Components",
    "Cooling Components",
    "Safety Components",
  ]);
  assert.ok(bom.every((item) => BOM_CLASSIFICATIONS.includes(item.classification)));
  assert.equal(bom[0].classification, "Selected");
  assert.equal(bom[1].classification, "Selected");
  assert.equal(bom[2].classification, "Missing");
  assert.equal(bom[3].classification, "Pending");
  assert.equal(bom[4].classification, "Estimated");
});

test("tasks link to BOM items and legacy unknown BOM states normalize to Pending", () => {
  const bom = normalizeProjectBom([
    { id: "vehicle", item: "2017 Infiniti QX60", classification: "Selected" },
    { id: "inverter", item: "Generic inverter", classification: "Unknown" },
  ]);
  const task = createConversionTask("build-preparation", {
    title: "Source inverter",
    linkedBomItemId: "inverter",
  });
  const taskRecords = updateConversionTaskRecord([task], task.id, task);

  assert.equal(bom.find((item) => item.id === "inverter").classification, "Pending");
  const linkedTask = taskRecords.find((item) => item.id === task.id);
  assert.equal(linkedTask.linkedBomItemId, "inverter");
  assert.equal(bom.some((item) => item.id === linkedTask.linkedBomItemId), true);
});

test("line-item BOM supports exact sourcing fields and calculated extension totals", () => {
  const item = createBomLineItem({
    category: "Motor",
    description: "Rear drive unit",
    partNumber: "RDU-2026",
    supplier: "Example Drive Systems",
    quantity: 2,
    unit: "ea",
    lineStatus: "Selected",
    sourcingStatus: "Quoted",
    priority: "Critical",
    unitCost: 12500,
  });
  const items = normalizeProjectBomLines([item]);
  const summary = getProjectBomSummary(items);

  assert.equal(item.partNumber, "RDU-2026");
  assert.equal(item.supplier, "Example Drive Systems");
  assert.equal(item.quantity, 2);
  assert.equal(summary.Selected, 1);
  assert.equal(summary.estimatedCost, 25000);

  const updated = updateProjectBomLine(items, item.id, { quantity: 1, sourcingStatus: "Ordered" });
  assert.equal(updated[0].quantity, 1);
  assert.equal(updated[0].sourcingStatus, "Ordered");

  const withAdded = addProjectBomLine(updated, { category: "Safety", description: "Disconnect" });
  assert.equal(withAdded.length, 2);
  assert.equal(removeProjectBomLine(withAdded, withAdded[1].id).length, 1);
});

test("readiness gates prevent advancement when the next stage requirements are missing", () => {
  const result = evaluateReadiness({
    currentStage: "Research Phase",
    vehicle: { id: "qx60" },
    battery: { id: "pack" },
    motor: { id: "motor" },
    tasks: createDefaultConversionTasks(),
    bom: createProjectBom({ vehicle: { id: "qx60" }, battery: { name: "Pack" }, motor: { name: "Motor" } }),
  });
  assert.equal(result.currentStage, "Research Phase");
  assert.equal(result.nextStage, "Vehicle Located");
  assert.equal(result.canAdvance, false);
  assert.ok(result.advancementBlockers.some((item) => item.title === "Identify donor vehicle"));
  assert.ok(result.advancementBlockers.some((item) => item.title === "Build record"));
  assert.ok(result.recommendedActions.length > 0);
  assert.ok(result.advancementBlockers.every((item) => item.reason && item.impact && item.requiredAction));
});

test("Vehicle Verified gate requires certification label and all calibrated scale records", () => {
  const tasks = createDefaultConversionTasks().map((task) => ({ ...task, status: "Complete" }));
  const result = evaluateReadiness({
    currentStage: "Vehicle Located",
    vehicle: { id: "qx60" },
    battery: { id: "pack" },
    motor: { id: "motor" },
    tasks,
    bom: createProjectBom({ vehicle: { id: "qx60" }, battery: { name: "Pack" }, motor: { name: "Motor" } }),
    traceability: analyzeEvidenceGaps(getRequirementTemplate(), []),
  });
  assert.equal(result.nextStage, "Vehicle Verified");
  assert.equal(result.canAdvance, false);
  assert.ok(result.advancementBlockers.some((item) => item.title === "Door-jamb certification label"));
  assert.ok(result.advancementBlockers.some((item) => item.title === "Total vehicle scale measurement"));
  assert.ok(result.advancementBlockers.some((item) => item.title === "Front axle scale measurement"));
  assert.ok(result.advancementBlockers.some((item) => item.title === "Rear axle scale measurement"));

  const recordableRequirements = [
    ["vehicle-build", "OEM Specification"],
    ["vehicle-certification-label", "OEM Specification"],
    ["vehicle-total-weight-measurement", "Physical Measurement"],
    ["vehicle-front-axle-measurement", "Physical Measurement"],
    ["vehicle-rear-axle-measurement", "Physical Measurement"],
  ];
  const verifiedRecords = recordableRequirements.map(([requirementId, classification], index) => ({
    schemaVersion: 1,
    evidenceId: `vehicle-evidence-${index}`,
    requirementId,
    subject: { system: "Vehicle", vehicleId: "qx60" },
    source: { classification, locator: `test:evidence-${index}` },
    confidenceLevel: classification === "Physical Measurement" ? 3 : 1,
    verificationStatus: "Verified",
    createdAt: "2026-11-24T00:00:00.000Z",
    updatedAt: "2026-11-24T00:00:00.000Z",
    verificationHistory: [],
  }));
  const verified = evaluateReadiness({
    currentStage: "Vehicle Located",
    vehicle: { id: "qx60" },
    battery: { id: "pack" },
    motor: { id: "motor" },
    tasks,
    bom: createProjectBom({ vehicle: { id: "qx60" }, battery: { name: "Pack" }, motor: { name: "Motor" } }),
    traceability: analyzeEvidenceGaps(getRequirementTemplate(), verifiedRecords),
  });
  assert.equal(verified.canAdvance, true);
});

test("incomplete task dependencies block otherwise complete work", () => {
  const tasks = createDefaultConversionTasks().map((task) => ({ ...task, status: "Complete" }));
  const dependency = tasks.find((task) => task.categoryId === "vehicle-acquisition");
  dependency.status = "In Progress";
  tasks.push(createConversionTask("build-preparation", {
    title: "Prepare installation bay",
    status: "Complete",
    dependency: dependency.id,
  }));
  const readiness = evaluateReadiness({
    currentStage: "Build Ready",
    vehicle: { id: "qx60" },
    battery: { id: "pack" },
    motor: { id: "motor" },
    tasks,
    bom: createProjectBom({ vehicle: { id: "qx60" }, battery: { name: "Pack" }, motor: { name: "Motor" } }),
    acceptanceItems: { "functional-check": true, "safety-inspection": true, "handover-record": true },
  });
  assert.equal(readiness.canAdvance, false);
  assert.ok(readiness.advancementBlockers.some((item) => item.reason.includes("depends on incomplete task")));
});

test("readiness advancement requires evidence-backed conflict disposition and an engineering review task", () => {
  const tasks = createDefaultConversionTasks().map((task) => task.categoryId === "engineering-review"
    ? { ...task, status: "Complete" }
    : task);
  const conflict = QX60_CRITICAL_CONFLICTS[0];
  const inputs = {
    currentStage: "Engineering Review",
    vehicle: { id: "qx60" },
    battery: { id: "pack" },
    motor: { id: "motor" },
    tasks,
    bom: createProjectBom({ vehicle: { id: "qx60" }, battery: { name: "Pack" }, motor: { name: "Motor" } }),
    criticalConflicts: [conflict],
    conflictDispositions: { [conflict.id]: { status: "Resolved", evidenceReference: "" } },
  };
  const withoutEvidence = evaluateReadiness(inputs);
  assert.equal(withoutEvidence.nextStage, "Build Ready");
  assert.equal(withoutEvidence.canAdvance, false);
  assert.ok(withoutEvidence.advancementBlockers.some((item) => item.id === `conflict:${conflict.id}`));

  const withEvidence = evaluateReadiness({
    ...inputs,
    conflictDispositions: { [conflict.id]: { status: "Resolved", evidenceReference: "review:record-1" } },
  });
  assert.equal(withEvidence.canAdvance, false);
  assert.ok(withEvidence.advancementBlockers.some((item) => item.id === "bom:inverter"));
});

test("Build Ready requires classified BOM and completed required work; Conversion Complete requires acceptance", () => {
  const vehicle = { id: "qx60" };
  const battery = { name: "Pack" };
  const motor = { name: "Motor" };
  const tasks = createDefaultConversionTasks().map((task) => ({ ...task, status: "Complete" }));
  const bom = createProjectBom({ vehicle, battery, motor }).map((item) => (
    item.id === "inverter" ? { ...item, classification: "Selected" } : item
  ));
  const ready = evaluateReadiness({
    currentStage: "Engineering Review",
    vehicle,
    battery,
    motor,
    tasks,
    bom,
    criticalConflicts: [],
  });
  assert.equal(ready.canAdvance, true);
  assert.equal(ready.nextStage, "Build Ready");

  const completion = evaluateReadiness({
    currentStage: "Build Ready",
    vehicle,
    battery,
    motor,
    tasks,
    bom,
    acceptanceItems: { "functional-check": true, "safety-inspection": true, "handover-record": false },
  });
  assert.equal(completion.canAdvance, false);
  assert.ok(completion.advancementBlockers.some((item) => item.id === "acceptance:handover-record"));
});

test("generates critical gaps, prioritized next evidence, blockers, and traceability counts", () => {
  const traceability = analyzeEvidenceGaps(getRequirementTemplate(), []);
  const actions = getConversionEvidenceActions(traceability);
  const summary = getTraceabilitySummary(traceability);

  assert.equal(actions.criticalMissingEvidence.length, 11);
  assert.deepEqual(actions.recommendedNextEvidence.map(({ requirementId }) => requirementId), [
    "vehicle-build",
    "vehicle-certification-label",
    "vehicle-total-weight-measurement",
  ]);
  assert.equal(actions.verificationBlockers.length, 17);
  assert.deepEqual(summary, {
    total: 17,
    documented: 0,
    missing: 17,
    verificationNeeded: 0,
    superseded: 0,
    verified: 0,
  });
  assert.deepEqual(getConversionEvidenceActions(null), {
    criticalMissingEvidence: [],
    recommendedNextEvidence: [],
    verificationBlockers: [],
  });
});

test("project blocker center aggregates traceability, engineering, task, BOM, and conflict blockers", () => {
  const traceability = analyzeEvidenceGaps(getRequirementTemplate(), []);
  const blockers = getProjectBlockers({
    readiness: { currentStage: "Research Phase", nextStage: "Vehicle Located", blockingItems: [] },
    tasks: createDefaultConversionTasks().map((task) => task.categoryId === "measurements"
      ? { ...task, status: "Blocked" }
      : task),
    bom: createProjectBom({ vehicle: null, battery: null, motor: null }),
    traceability,
    engineeringCompletion: {
      missingItems: [{ id: "review-a", label: "Structural review", status: "unknown", tier: "A", why: "Review needed" }],
    },
    conflicts: [{ id: "curb-weight", label: "Curb weight", priority: "Critical", reason: "Conflicting values.", impact: "Weight basis.", requiredAction: "Review source." }],
  });
  assert.ok(blockers.some((item) => item.source === "Traceability"));
  assert.ok(blockers.some((item) => item.source === "Engineering Completion"));
  assert.ok(blockers.some((item) => item.source === "Tasks"));
  assert.ok(blockers.some((item) => item.source === "BOM"));
  assert.ok(blockers.some((item) => item.source === "Critical Conflicts"));
  assert.ok(blockers.every((item) => item.reason && item.impact && item.requiredAction));
  assert.equal(blockers[0].priority, "Critical");
});