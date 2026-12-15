import assert from "node:assert/strict";
import test from "node:test";
import {
  EVIDENCE_RECORD_SCHEMA,
  EVIDENCE_RECORD_SCHEMA_VERSION,
  EVIDENCE_REQUIREMENT_STATUSES,
  QX60_REQUIREMENT_TEMPLATE,
  SOURCE_CLASSIFICATIONS,
  VERIFICATION_STATUSES,
  addEvidenceRecord,
  analyzeEvidenceGaps,
  calculateEvidenceCoverage,
  createEvidenceRecord,
  createRequirementTemplate,
  getApplicableRequirements,
  getProjectEvidenceRecords,
  getRequirementTemplate,
  listRequirementTemplates,
  migrateProjectTraceability,
  supersedeEvidenceRecord,
  updateEvidenceRecord,
  updateEvidenceVerification,
  validateRequirementTemplate,
  withProjectEvidenceRecords,
} from "./engineeringTraceability.js";
import { loadProjectRevision, saveProjectRevision } from "./projectConfiguration.js";

const fixedNow = "2026-11-20T12:00:00.000Z";
const requirement = (requirementId, system = "Vehicle", applicable = true) => ({
  requirementId,
  system,
  label: requirementId,
  applicable,
});
const template = (...requirements) => createRequirementTemplate({
  templateId: "test-template",
  requirements,
});
const record = ({
  evidenceId = "evidence-1",
  requirementId = "vehicle-build",
  system = "Vehicle",
  locator = "document:build-sheet",
  classification = "OEM Specification",
  confidenceLevel = 1,
  verificationStatus = "Unverified",
  ...other
} = {}) => createEvidenceRecord({
  evidenceId,
  requirementId,
  subject: { system },
  source: { classification, locator, title: "Evidence reference" },
  confidenceLevel,
  verificationStatus,
  ...other,
}, {
  now: fixedNow,
  createId: () => "generated-evidence-id",
});

test("creates versioned evidence records with explicit defaults", () => {
  const created = createEvidenceRecord({
    requirementId: "vehicle-build",
    subject: { system: "Vehicle", vehicleId: "qx60" },
    source: { locator: "local:build-sheet-reference" },
  }, {
    now: fixedNow,
    createId: () => "evidence-created",
  });

  assert.equal(created.schemaVersion, EVIDENCE_RECORD_SCHEMA_VERSION);
  assert.equal(created.evidenceId, "evidence-created");
  assert.equal(created.verificationStatus, "Unverified");
  assert.equal(created.confidenceLevel, null);
  assert.equal(created.source.classification, null);
  assert.deepEqual(created.verificationHistory, []);
  assert.deepEqual(created.recordHistory, []);
  assert.equal(created.notes, null);
  assert.equal(created.createdAt, fixedNow);
  assert.equal(created.updatedAt, fixedNow);
  assert.equal(EVIDENCE_RECORD_SCHEMA.properties.schemaVersion.const, 1);
  assert.deepEqual(EVIDENCE_RECORD_SCHEMA.properties.verificationStatus.enum, VERIFICATION_STATUSES);
  assert.equal(SOURCE_CLASSIFICATIONS.length, 9);
  assert.equal(VERIFICATION_STATUSES.length, 4);
});

test("rejects unsupported record versions, classifications, confidence, and statuses", () => {
  assert.throws(() => createEvidenceRecord({
    ...record(),
    schemaVersion: 2,
  }), /schemaVersion/);
  assert.throws(() => record({ classification: "Unlisted Source" }), /classification/);
  assert.throws(() => record({ confidenceLevel: 5 }), /confidenceLevel/);
  assert.throws(() => record({ verificationStatus: "Approved" }), /verificationStatus/);
  assert.throws(() => record({ confidenceLevel: 1.5 }), /confidenceLevel/);
});

test("provides a validated QX60 template and supports caller-defined templates", () => {
  const qx60 = getRequirementTemplate();
  assert.equal(qx60.templateId, QX60_REQUIREMENT_TEMPLATE.templateId);
  assert.equal(qx60.requirements.length, 17);
  assert.deepEqual(listRequirementTemplates(), [{
    templateId: QX60_REQUIREMENT_TEMPLATE.templateId,
    schemaVersion: 1,
    requirementCount: 17,
  }]);
  assert.ok(qx60.requirements.some((item) => item.requirementId === "vehicle-certification-label"));
  assert.ok(qx60.requirements.some((item) => item.requirementId === "battery-continuous-current"));
  assert.ok(qx60.requirements.some((item) => item.requirementId === "motor-power-rating"));
  assert.ok(qx60.requirements.some((item) => item.requirementId === "inverter-can-documentation"));
  assert.equal(qx60.requirements.find((item) => item.requirementId === "vehicle-build").impact, "Critical");
  assert.equal(qx60.requirements.find((item) => item.requirementId === "battery-continuous-current").impact, "High");
  assert.notEqual(qx60, QX60_REQUIREMENT_TEMPLATE);
  assert.notEqual(qx60.requirements[0], QX60_REQUIREMENT_TEMPLATE.requirements[0]);

  const custom = template(requirement("custom-item"), requirement("not-applicable", "Battery", false));
  assert.equal(validateRequirementTemplate(custom), custom);
  assert.deepEqual(getApplicableRequirements(custom).map((item) => item.requirementId), ["custom-item"]);
  assert.throws(() => template(requirement("duplicate"), requirement("duplicate")), /Duplicate/);
  assert.throws(() => validateRequirementTemplate(template({
    ...requirement("bad-impact"),
    impact: "Urgent",
  })), /Requirement impact/);
  assert.throws(() => getRequirementTemplate("unknown-template"), /Unknown requirement template/);
});

test("gap analysis separates present, missing, verification-needed, and superseded evidence", () => {
  const requirements = template(
    requirement("verified"),
    requirement("pending"),
    requirement("absent"),
    requirement("old-only"),
    requirement("unreferenced"),
  );
  const records = [
    record({ evidenceId: "verified-record", requirementId: "verified", verificationStatus: "Verified" }),
    record({ evidenceId: "pending-record", requirementId: "pending" }),
    record({ evidenceId: "old-record", requirementId: "old-only", verificationStatus: "Superseded" }),
    record({ evidenceId: "unreferenced-record", requirementId: "unreferenced", locator: "" }),
  ];

  const result = analyzeEvidenceGaps(requirements, records);
  const statusById = Object.fromEntries(result.requirements.map((item) => [item.requirementId, item.status]));
  assert.equal(statusById.verified, EVIDENCE_REQUIREMENT_STATUSES.PRESENT);
  assert.equal(statusById.pending, EVIDENCE_REQUIREMENT_STATUSES.VERIFICATION_NEEDED);
  assert.equal(statusById.absent, EVIDENCE_REQUIREMENT_STATUSES.MISSING);
  assert.equal(statusById["old-only"], EVIDENCE_REQUIREMENT_STATUSES.SUPERSEDED);
  assert.equal(statusById.unreferenced, EVIDENCE_REQUIREMENT_STATUSES.MISSING);
  assert.deepEqual(result.presentEvidence.map((item) => item.requirementId), ["verified", "pending"]);
  assert.deepEqual(result.missingEvidence.map((item) => item.requirementId), [
    "absent",
    "old-only",
    "unreferenced",
  ]);
  assert.deepEqual(result.verificationNeeded.map((item) => item.requirementId), [
    "pending",
    "unreferenced",
  ]);
  assert.equal(result.supersededEvidence[0].record.evidenceId, "old-record");
  assert.equal(records[2].verificationStatus, "Superseded");
});

test("coverage is documentation coverage, grouped by system, and excludes superseded and inapplicable evidence", () => {
  const requirements = template(
    requirement("vehicle-a", "Vehicle"),
    requirement("vehicle-b", "Vehicle"),
    requirement("battery-a", "Battery"),
    requirement("battery-not-required", "Battery", false),
    requirement("inverter-a", "Inverter"),
  );
  const records = [
    record({ evidenceId: "vehicle-a-record", requirementId: "vehicle-a", verificationStatus: "Unverified" }),
    record({ evidenceId: "battery-record", requirementId: "battery-a", system: "Battery", locator: "doc:battery" }),
    record({ evidenceId: "inverter-old", requirementId: "inverter-a", system: "Inverter", verificationStatus: "Superseded" }),
  ];

  assert.deepEqual(calculateEvidenceCoverage(requirements, records), {
    overall: { covered: 2, total: 4, percentage: 50 },
    bySystem: {
      Vehicle: { covered: 1, total: 2, percentage: 50 },
      Battery: { covered: 1, total: 1, percentage: 100 },
      Inverter: { covered: 0, total: 1, percentage: 0 },
    },
  });
  assert.deepEqual(calculateEvidenceCoverage([], []).overall, {
    covered: 0,
    total: 0,
    percentage: null,
  });
});

test("adds records immutably and rejects duplicate evidence IDs", () => {
  const initial = [record()];
  const updated = addEvidenceRecord(initial, {
    evidenceId: "evidence-2",
    requirementId: "vehicle-build",
    subject: { system: "Vehicle" },
    source: { classification: "Shop Record", locator: "record:2" },
  }, { now: fixedNow });

  assert.equal(initial.length, 1);
  assert.equal(updated.length, 2);
  assert.throws(() => addEvidenceRecord(updated, {
    ...record(),
  }), /Duplicate evidenceId/);
});

test("verification updates append history without changing prior records", () => {
  const original = record();
  const updated = updateEvidenceVerification(
    [original],
    original.evidenceId,
    "Under Review",
    { recordedBy: "reviewer", recordedAt: fixedNow, notes: "Checking document revision." },
  );

  assert.equal(original.verificationStatus, "Unverified");
  assert.deepEqual(original.verificationHistory, []);
  assert.equal(updated[0].verificationStatus, "Under Review");
  assert.deepEqual(updated[0].verificationHistory, [{
    fromStatus: "Unverified",
    toStatus: "Under Review",
    recordedBy: "reviewer",
    recordedAt: fixedNow,
    notes: "Checking document revision.",
  }]);
  assert.throws(() => updateEvidenceVerification([], "missing", "Verified"), /not found/);
});

test("evidence metadata edits are validated, immutable, and recorded with verification history", () => {
  const original = record();
  const updated = updateEvidenceRecord(
    [original],
    original.evidenceId,
    {
      source: {
        classification: "Supplier Datasheet",
        title: "Battery pack specification",
        issuer: "Supplier",
        documentNumber: "PACK-1",
        locator: null,
      },
      confidenceLevel: 2,
      verificationStatus: "Verified",
      notes: "Reviewed against the supplied revision.",
    },
    {
      changedBy: "reviewer",
      changedAt: fixedNow,
      verificationNotes: "Document reviewed.",
    },
  );

  assert.equal(original.source.classification, "OEM Specification");
  assert.equal(original.verificationStatus, "Unverified");
  assert.deepEqual(original.recordHistory, []);
  assert.equal(updated[0].source.classification, "Supplier Datasheet");
  assert.equal(updated[0].source.locator, null);
  assert.equal(updated[0].confidenceLevel, 2);
  assert.equal(updated[0].notes, "Reviewed against the supplied revision.");
  assert.deepEqual(updated[0].verificationHistory.at(-1), {
    fromStatus: "Unverified",
    toStatus: "Verified",
    recordedBy: "reviewer",
    recordedAt: fixedNow,
    notes: "Document reviewed.",
  });
  assert.deepEqual(updated[0].recordHistory.at(-1), {
    changedAt: fixedNow,
    changedBy: "reviewer",
    changes: {
      source: { previousValue: original.source, value: updated[0].source },
      confidenceLevel: { previousValue: 1, value: 2 },
      verificationStatus: { previousValue: "Unverified", value: "Verified" },
      notes: { previousValue: null, value: "Reviewed against the supplied revision." },
    },
  });
  assert.throws(() => updateEvidenceRecord(updated, original.evidenceId, {
    verificationStatus: "Approved",
  }), /verificationStatus/);
  assert.throws(() => updateEvidenceRecord(updated, original.evidenceId, {
    notes: 42,
  }), /notes/);
  assert.throws(() => updateEvidenceRecord(updated, "missing", {}), /not found/);
});

test("unchanged evidence updates do not add edit-history entries", () => {
  const original = record();
  const updated = updateEvidenceRecord(
    [original],
    original.evidenceId,
    {
      source: original.source,
      confidenceLevel: original.confidenceLevel,
      verificationStatus: original.verificationStatus,
      notes: original.notes,
    },
    { changedAt: fixedNow },
  );

  assert.deepEqual(updated[0], original);
  assert.notEqual(updated[0], original);
  assert.deepEqual(updated[0].recordHistory, []);
});

test("superseding evidence preserves the old record and links its replacement", () => {
  const original = record({ evidenceId: "old-evidence", verificationStatus: "Verified" });
  const updated = supersedeEvidenceRecord(
    [original],
    "old-evidence",
    {
      evidenceId: "new-evidence",
      source: { classification: "OEM Service Manual", locator: "manual:revision-2" },
      confidenceLevel: 1,
    },
    { now: fixedNow, recordedBy: "reviewer", notes: "Newer revision received." },
  );

  assert.equal(updated.length, 2);
  assert.equal(updated[0].evidenceId, "old-evidence");
  assert.equal(updated[0].verificationStatus, "Superseded");
  assert.equal(updated[0].verificationHistory.at(-1).fromStatus, "Verified");
  assert.equal(updated[0].verificationHistory.at(-1).toStatus, "Superseded");
  assert.equal(updated[1].evidenceId, "new-evidence");
  assert.equal(updated[1].supersedesEvidenceId, "old-evidence");
  assert.equal(updated[1].verificationStatus, "Unverified");
  assert.throws(() => supersedeEvidenceRecord(updated, "old-evidence", {}), /already superseded/);
});

test("legacy projects with no traceability data expose an empty collection", () => {
  const legacyProject = {
    name: "Legacy project",
    compatibilityCalculation: { status: "preliminary" },
  };
  assert.deepEqual(getProjectEvidenceRecords(legacyProject), []);

  const migrated = migrateProjectTraceability(legacyProject);
  assert.deepEqual(migrated.engineeringTraceability, {
    schemaVersion: EVIDENCE_RECORD_SCHEMA_VERSION,
    records: [],
  });
  assert.deepEqual(legacyProject, {
    name: "Legacy project",
    compatibilityCalculation: { status: "preliminary" },
  });
});

test("migrates earlier v1 evidence records with optional notes and edit history", () => {
  const previousRecord = record();
  delete previousRecord.notes;
  delete previousRecord.recordHistory;
  const project = {
    id: "project-with-older-evidence",
    engineeringTraceability: {
      schemaVersion: 1,
      records: [previousRecord],
    },
  };

  const migrated = migrateProjectTraceability(project);
  const [migratedRecord] = getProjectEvidenceRecords(migrated);
  assert.equal(migratedRecord.schemaVersion, EVIDENCE_RECORD_SCHEMA_VERSION);
  assert.equal(migratedRecord.notes, null);
  assert.deepEqual(migratedRecord.recordHistory, []);
  assert.equal(previousRecord.notes, undefined);
  assert.equal(previousRecord.recordHistory, undefined);
});

test("generic project revisions save and restore traceability records", () => {
  const project = withProjectEvidenceRecords({
    id: "traceability-project",
    name: "Traceability project",
    vehicleId: "qx60",
  }, [record({ evidenceId: "revision-evidence" })]);
  const saved = saveProjectRevision(null, project, {
    now: fixedNow,
    createUniqueId: (() => {
      let counter = 0;
      return () => `revision-id-${++counter}`;
    })(),
  });
  const restored = loadProjectRevision(saved, saved.revision);

  assert.deepEqual(getProjectEvidenceRecords(restored), [
    ...getProjectEvidenceRecords(project),
  ]);
  assert.deepEqual(getProjectEvidenceRecords(loadProjectRevision(saved, saved.revision)), [
    ...getProjectEvidenceRecords(project),
  ]);
});

test("project traceability migration preserves calculation and completion data without mutation", () => {
  const project = {
    name: "Isolation test",
    compatibilityCalculation: { status: "preliminary", findings: ["unchanged"] },
    weightBalanceCalculation: { status: "calculated", frontAxleLoadLb: 2200 },
    rangeCalculation: { status: "calculated", expectedMiles: 180 },
    costCalculation: { status: "incomplete", subtotal: 1000 },
    engineeringCompletionRecords: { qx60: { gvwr: { status: "unknown" } } },
    readinessScore: 0,
  };
  const before = structuredClone(project);
  const migrated = migrateProjectTraceability(project);
  const updated = withProjectEvidenceRecords(migrated, [record()]);

  assert.deepEqual(project, before);
  assert.deepEqual({
    compatibilityCalculation: updated.compatibilityCalculation,
    weightBalanceCalculation: updated.weightBalanceCalculation,
    rangeCalculation: updated.rangeCalculation,
    costCalculation: updated.costCalculation,
    engineeringCompletionRecords: updated.engineeringCompletionRecords,
    readinessScore: updated.readinessScore,
  }, {
    compatibilityCalculation: before.compatibilityCalculation,
    weightBalanceCalculation: before.weightBalanceCalculation,
    rangeCalculation: before.rangeCalculation,
    costCalculation: before.costCalculation,
    engineeringCompletionRecords: before.engineeringCompletionRecords,
    readinessScore: before.readinessScore,
  });
  assert.equal(getProjectEvidenceRecords(updated).length, 1);
  assert.deepEqual(getProjectEvidenceRecords(project), []);
});

test("project helpers reject unsupported traceability versions and malformed records", () => {
  assert.throws(() => migrateProjectTraceability({
    engineeringTraceability: { schemaVersion: 2, records: [] },
  }), /Unsupported project traceability schemaVersion/);
  assert.throws(() => withProjectEvidenceRecords({}, [{ schemaVersion: 2 }]), /schemaVersion/);
  assert.throws(() => analyzeEvidenceGaps(template(requirement("one")), [{}]), /schemaVersion/);
});
