export const EVIDENCE_RECORD_SCHEMA_VERSION = 1;
export const REQUIREMENT_TEMPLATE_SCHEMA_VERSION = 1;

export const SOURCE_CLASSIFICATIONS = Object.freeze([
  "Legacy Estimate",
  "OEM Specification",
  "OEM Owner's Manual",
  "OEM Service Manual",
  "Supplier Datasheet",
  "Product Documentation",
  "Physical Measurement",
  "Shop Record",
  "Engineering Review",
]);

export const VERIFICATION_STATUSES = Object.freeze([
  "Unverified",
  "Under Review",
  "Verified",
  "Superseded",
]);

export const CONFIDENCE_LEVELS = Object.freeze({
  0: "Legacy Estimate",
  1: "Published OEM Information",
  2: "Supplier Documentation",
  3: "Physical Measurement",
  4: "Engineering Validation",
});

export const EVIDENCE_RECORD_SCHEMA = Object.freeze({
  $schema: "https://json-schema.org/draft/2020-12/schema",
  title: "C-EVOS Engineering Evidence Record",
  type: "object",
  required: [
    "schemaVersion",
    "evidenceId",
    "requirementId",
    "subject",
    "source",
    "confidenceLevel",
    "verificationStatus",
    "createdAt",
    "updatedAt",
    "verificationHistory",
  ],
  properties: {
    schemaVersion: { const: EVIDENCE_RECORD_SCHEMA_VERSION },
    evidenceId: { type: "string", minLength: 1 },
    requirementId: { type: "string", minLength: 1 },
    subject: {
      type: "object",
      required: ["system"],
      properties: {
        system: { type: "string", minLength: 1 },
        componentId: { type: ["string", "null"] },
        vehicleId: { type: ["string", "null"] },
      },
      additionalProperties: true,
    },
    source: {
      type: "object",
      required: ["classification", "locator"],
      properties: {
        classification: { enum: [null, ...SOURCE_CLASSIFICATIONS] },
        title: { type: ["string", "null"] },
        issuer: { type: ["string", "null"] },
        documentNumber: { type: ["string", "null"] },
        revision: { type: ["string", "null"] },
        locator: { type: ["string", "null"] },
        pageOrSection: { type: ["string", "null"] },
        observedAt: { type: ["string", "null"] },
      },
      additionalProperties: false,
    },
    confidenceLevel: { enum: [null, 0, 1, 2, 3, 4] },
    verificationStatus: { enum: VERIFICATION_STATUSES },
    createdAt: { type: "string", minLength: 1 },
    updatedAt: { type: "string", minLength: 1 },
    notes: { type: ["string", "null"] },
    verificationHistory: {
      type: "array",
      items: {
        type: "object",
        required: ["fromStatus", "toStatus", "recordedBy", "recordedAt", "notes"],
        properties: {
          fromStatus: { enum: VERIFICATION_STATUSES },
          toStatus: { enum: VERIFICATION_STATUSES },
          recordedBy: { type: ["string", "null"] },
          recordedAt: { type: "string", minLength: 1 },
          notes: { type: ["string", "null"] },
        },
        additionalProperties: false,
      },
    },
    recordHistory: {
      type: "array",
      items: {
        type: "object",
        required: ["changedAt", "changedBy", "changes"],
        properties: {
          changedAt: { type: "string", minLength: 1 },
          changedBy: { type: ["string", "null"] },
          changes: { type: "object" },
        },
        additionalProperties: false,
      },
    },
    supersedesEvidenceId: { type: ["string", "null"] },
  },
  additionalProperties: false,
});

export const EVIDENCE_REQUIREMENT_STATUSES = Object.freeze({
  PRESENT: "Present Evidence",
  MISSING: "Missing Evidence",
  VERIFICATION_NEEDED: "Verification Needed",
  SUPERSEDED: "Superseded",
});

const sourceClassificationSet = new Set(SOURCE_CLASSIFICATIONS);
const verificationStatusSet = new Set(VERIFICATION_STATUSES);
const confidenceLevelSet = new Set(Object.keys(CONFIDENCE_LEVELS).map(Number));

const QX60_REQUIREMENTS = [
  ["vehicle-build", "Vehicle", "VIN/build information", "Critical"],
  ["vehicle-certification-label", "Vehicle", "Door-jamb certification label", "Critical"],
  ["vehicle-total-weight-measurement", "Vehicle", "Total vehicle scale measurement", "Critical"],
  ["vehicle-front-axle-measurement", "Vehicle", "Front axle scale measurement", "Critical"],
  ["vehicle-rear-axle-measurement", "Vehicle", "Rear axle scale measurement", "Critical"],
  ["battery-supplier-datasheet", "Battery", "Supplier datasheet", "Critical"],
  ["battery-weight", "Battery", "Pack weight", "Critical"],
  ["battery-dimensions", "Battery", "Pack dimensions", "Critical"],
  ["battery-nominal-voltage", "Battery", "Nominal voltage", "Critical"],
  ["battery-continuous-current", "Battery", "Continuous current rating", "High"],
  ["motor-manufacturer-documentation", "Motor", "Manufacturer documentation", "Critical"],
  ["motor-power-rating", "Motor", "Power rating", "High"],
  ["motor-torque-rating", "Motor", "Torque rating", "High"],
  ["inverter-datasheet", "Inverter", "Datasheet", "Critical"],
  ["inverter-voltage-compatibility", "Inverter", "Voltage compatibility", "High"],
  ["inverter-current-limits", "Inverter", "Current limits", "High"],
  ["inverter-can-documentation", "Inverter", "CAN/interface documentation", "High"],
].map(([requirementId, system, label, impact]) => ({
  requirementId,
  system,
  label,
  impact,
  applicable: true,
}));

const REQUIREMENT_IMPACTS = new Set(["Critical", "High", "Medium", "Low"]);

export const QX60_REQUIREMENT_TEMPLATE = Object.freeze({
  schemaVersion: REQUIREMENT_TEMPLATE_SCHEMA_VERSION,
  templateId: "qx60-engineering-evidence-v1",
  requirements: Object.freeze(QX60_REQUIREMENTS.map((requirement) => Object.freeze(requirement))),
});

const REQUIREMENT_TEMPLATE_REGISTRY = new Map([
  [QX60_REQUIREMENT_TEMPLATE.templateId, QX60_REQUIREMENT_TEMPLATE],
]);

export const isQx60Vehicle = (vehicle) => {
  const identifier = String(vehicle?.canonicalId || vehicle?.id || "").toLowerCase();
  return identifier === "infiniti-qx60-2017" || identifier === "qx60";
};

const clone = (value) => structuredClone(value);
const isNonEmptyString = (value) => typeof value === "string" && value.trim().length > 0;
const createEvidenceId = () => {
  if (typeof globalThis.crypto?.randomUUID === "function") return globalThis.crypto.randomUUID();
  return `evidence-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
};

const assertObject = (value, label) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError(`${label} must be an object.`);
  }
};

const assertOptionalString = (value, label) => {
  if (value !== undefined && value !== null && typeof value !== "string") {
    throw new TypeError(`${label} must be a string or null.`);
  }
};

const assertEvidenceRecord = (record) => {
  assertObject(record, "Evidence record");
  const allowedRecordKeys = new Set([
    "schemaVersion",
    "evidenceId",
    "requirementId",
    "subject",
    "source",
    "confidenceLevel",
    "verificationStatus",
    "createdAt",
    "updatedAt",
    "notes",
    "verificationHistory",
    "recordHistory",
    "supersedesEvidenceId",
  ]);
  if (Object.keys(record).some((key) => !allowedRecordKeys.has(key))) {
    throw new TypeError("Evidence record contains an unsupported property.");
  }
  if (record.schemaVersion !== EVIDENCE_RECORD_SCHEMA_VERSION) {
    throw new RangeError(`Evidence record schemaVersion must be ${EVIDENCE_RECORD_SCHEMA_VERSION}.`);
  }
  if (!isNonEmptyString(record.evidenceId)) throw new TypeError("evidenceId is required.");
  if (!isNonEmptyString(record.requirementId)) throw new TypeError("requirementId is required.");
  assertObject(record.subject, "Evidence subject");
  if (!isNonEmptyString(record.subject.system)) throw new TypeError("subject.system is required.");
  assertOptionalString(record.subject.componentId, "subject.componentId");
  assertOptionalString(record.subject.vehicleId, "subject.vehicleId");
  assertObject(record.source, "Evidence source");
  const allowedSourceKeys = new Set([
    "classification",
    "title",
    "issuer",
    "documentNumber",
    "revision",
    "locator",
    "pageOrSection",
    "observedAt",
  ]);
  if (Object.keys(record.source).some((key) => !allowedSourceKeys.has(key))) {
    throw new TypeError("Evidence source contains an unsupported property.");
  }
  if (record.source.classification !== null
      && !sourceClassificationSet.has(record.source.classification)) {
    throw new RangeError("source.classification is not supported.");
  }
  if (!Object.hasOwn(record.source, "locator")) {
    throw new TypeError("source.locator is required; use null when no reference is available.");
  }
  for (const field of ["title", "issuer", "documentNumber", "revision", "locator", "pageOrSection", "observedAt"]) {
    assertOptionalString(record.source[field], `source.${field}`);
  }
  if (record.confidenceLevel !== null
      && !confidenceLevelSet.has(record.confidenceLevel)) {
    throw new RangeError("confidenceLevel must be null or an integer from 0 to 4.");
  }
  if (!verificationStatusSet.has(record.verificationStatus)) {
    throw new RangeError("verificationStatus is not supported.");
  }
  if (!isNonEmptyString(record.createdAt)) throw new TypeError("createdAt is required.");
  if (!isNonEmptyString(record.updatedAt)) throw new TypeError("updatedAt is required.");
  if (Object.hasOwn(record, "notes")) assertOptionalString(record.notes, "notes");
  if (!Array.isArray(record.verificationHistory)) {
    throw new TypeError("verificationHistory must be an array.");
  }
  if (record.recordHistory !== undefined && !Array.isArray(record.recordHistory)) {
    throw new TypeError("recordHistory must be an array.");
  }
  for (const event of record.recordHistory ?? []) {
    assertObject(event, "Record history event");
    const allowedEventKeys = new Set(["changedAt", "changedBy", "changes"]);
    if (Object.keys(event).some((key) => !allowedEventKeys.has(key))) {
      throw new TypeError("Record history event contains an unsupported property.");
    }
    if (!isNonEmptyString(event.changedAt) || !Object.hasOwn(event, "changedBy")) {
      throw new TypeError("Record history changedAt and changedBy fields are required.");
    }
    assertOptionalString(event.changedBy, "Record history changedBy");
    assertObject(event.changes, "Record history changes");
  }
  for (const event of record.verificationHistory) {
    assertObject(event, "Verification history event");
    const allowedEventKeys = new Set(["fromStatus", "toStatus", "recordedBy", "recordedAt", "notes"]);
    if (Object.keys(event).some((key) => !allowedEventKeys.has(key))) {
      throw new TypeError("Verification history event contains an unsupported property.");
    }
    if (!verificationStatusSet.has(event.fromStatus) || !verificationStatusSet.has(event.toStatus)) {
      throw new RangeError("Verification history statuses are not supported.");
    }
    if (!isNonEmptyString(event.recordedAt)) {
      throw new TypeError("Verification history recordedAt is required.");
    }
    if (!Object.hasOwn(event, "recordedBy") || !Object.hasOwn(event, "notes")) {
      throw new TypeError("Verification history recordedBy and notes fields are required.");
    }
    assertOptionalString(event.recordedBy, "Verification history recordedBy");
    assertOptionalString(event.notes, "Verification history notes");
  }
  if (record.supersedesEvidenceId != null && !isNonEmptyString(record.supersedesEvidenceId)) {
    throw new TypeError("supersedesEvidenceId must be a non-empty string when provided.");
  }
  return record;
};

export const createEvidenceRecord = (
  input,
  {
    now = new Date().toISOString(),
    createId = createEvidenceId,
  } = {},
) => {
  assertObject(input, "Evidence record input");
  if (input.schemaVersion != null && input.schemaVersion !== EVIDENCE_RECORD_SCHEMA_VERSION) {
    throw new RangeError(`Evidence record schemaVersion must be ${EVIDENCE_RECORD_SCHEMA_VERSION}.`);
  }
  const record = {
    schemaVersion: EVIDENCE_RECORD_SCHEMA_VERSION,
    evidenceId: input.evidenceId ?? createId(),
    requirementId: input.requirementId,
    subject: clone(input.subject || {}),
    source: {
      classification: input.source?.classification ?? null,
      title: input.source?.title ?? null,
      issuer: input.source?.issuer ?? null,
      documentNumber: input.source?.documentNumber ?? null,
      revision: input.source?.revision ?? null,
      locator: input.source?.locator ?? null,
      pageOrSection: input.source?.pageOrSection ?? null,
      observedAt: input.source?.observedAt ?? null,
    },
    confidenceLevel: input.confidenceLevel ?? null,
    verificationStatus: input.verificationStatus ?? "Unverified",
    createdAt: input.createdAt ?? now,
    updatedAt: input.updatedAt ?? now,
    notes: input.notes ?? null,
    verificationHistory: clone(input.verificationHistory ?? []),
    recordHistory: clone(input.recordHistory ?? []),
    supersedesEvidenceId: input.supersedesEvidenceId ?? null,
  };
  assertEvidenceRecord(record);
  return record;
};

const normalizeEvidenceRecord = (record) => createEvidenceRecord({
  ...record,
  notes: record.notes ?? null,
  recordHistory: record.recordHistory ?? [],
});

export const validateRequirementTemplate = (template) => {
  assertObject(template, "Requirement template");
  if (template.schemaVersion !== REQUIREMENT_TEMPLATE_SCHEMA_VERSION) {
    throw new RangeError(`Requirement template schemaVersion must be ${REQUIREMENT_TEMPLATE_SCHEMA_VERSION}.`);
  }
  if (!isNonEmptyString(template.templateId)) throw new TypeError("templateId is required.");
  if (!Array.isArray(template.requirements)) throw new TypeError("requirements must be an array.");
  const ids = new Set();
  for (const requirement of template.requirements) {
    assertObject(requirement, "Requirement");
    if (!isNonEmptyString(requirement.requirementId)) {
      throw new TypeError("Each requirement must have a requirementId.");
    }
    if (ids.has(requirement.requirementId)) {
      throw new RangeError(`Duplicate requirementId: ${requirement.requirementId}.`);
    }
    ids.add(requirement.requirementId);
    if (!isNonEmptyString(requirement.system)) throw new TypeError("Each requirement must have a system.");
    if (!isNonEmptyString(requirement.label)) throw new TypeError("Each requirement must have a label.");
    if (requirement.applicable !== undefined && typeof requirement.applicable !== "boolean") {
      throw new TypeError("Requirement applicable must be a boolean when provided.");
    }
    if (requirement.impact !== undefined && !REQUIREMENT_IMPACTS.has(requirement.impact)) {
      throw new RangeError("Requirement impact must be Critical, High, Medium, or Low.");
    }
  }
  return template;
};

export const createRequirementTemplate = ({
  templateId,
  requirements,
  schemaVersion = REQUIREMENT_TEMPLATE_SCHEMA_VERSION,
}) => {
  const template = {
    schemaVersion,
    templateId,
    requirements: clone(requirements),
  };
  validateRequirementTemplate(template);
  return template;
};

const validateRequirements = (requirements) => {
  if (!Array.isArray(requirements)) throw new TypeError("Requirements must be an array.");
  const ids = new Set();
  for (const requirement of requirements) {
    assertObject(requirement, "Requirement");
    if (!isNonEmptyString(requirement.requirementId)) {
      throw new TypeError("Each requirement must have a requirementId.");
    }
    if (ids.has(requirement.requirementId)) {
      throw new RangeError(`Duplicate requirementId: ${requirement.requirementId}.`);
    }
    ids.add(requirement.requirementId);
    if (!isNonEmptyString(requirement.system)) throw new TypeError("Each requirement must have a system.");
    if (!isNonEmptyString(requirement.label)) throw new TypeError("Each requirement must have a label.");
    if (requirement.applicable !== undefined && typeof requirement.applicable !== "boolean") {
      throw new TypeError("Requirement applicable must be a boolean when provided.");
    }
    if (requirement.impact !== undefined && !REQUIREMENT_IMPACTS.has(requirement.impact)) {
      throw new RangeError("Requirement impact must be Critical, High, Medium, or Low.");
    }
  }
  return requirements;
};

export const listRequirementTemplates = () => [...REQUIREMENT_TEMPLATE_REGISTRY.values()].map((template) => ({
  templateId: template.templateId,
  schemaVersion: template.schemaVersion,
  requirementCount: template.requirements.length,
}));

export const getRequirementTemplate = (templateId = QX60_REQUIREMENT_TEMPLATE.templateId) => {
  const template = REQUIREMENT_TEMPLATE_REGISTRY.get(templateId);
  if (!template) {
    throw new RangeError(`Unknown requirement template: ${templateId}.`);
  }
  return clone(template);
};

export const getApplicableRequirements = (templateOrRequirements) => {
  const requirements = validateRequirements(Array.isArray(templateOrRequirements)
    ? templateOrRequirements
    : validateRequirementTemplate(templateOrRequirements).requirements);
  return clone(requirements.filter((requirement) => requirement.applicable !== false));
};

export const getProjectEvidenceRecords = (project) => {
  if (project == null) return [];
  assertObject(project, "Project");
  const traceability = project.engineeringTraceability;
  if (traceability == null) return [];
  assertObject(traceability, "Project engineeringTraceability");
  if (traceability.schemaVersion !== EVIDENCE_RECORD_SCHEMA_VERSION) {
    throw new RangeError(`Unsupported project traceability schemaVersion: ${traceability.schemaVersion}.`);
  }
  const records = traceability.records ?? [];
  if (!Array.isArray(records)) throw new TypeError("engineeringTraceability.records must be an array.");
  return records.map((record) => normalizeEvidenceRecord(record));
};

export const withProjectEvidenceRecords = (project, records) => {
  assertObject(project, "Project");
  if (!Array.isArray(records)) throw new TypeError("Evidence records must be an array.");
  const validatedRecords = records.map((record) => normalizeEvidenceRecord(record));
  const existingVersion = project.engineeringTraceability?.schemaVersion;
  if (existingVersion != null && existingVersion !== EVIDENCE_RECORD_SCHEMA_VERSION) {
    throw new RangeError(`Unsupported project traceability schemaVersion: ${existingVersion}.`);
  }
  return {
    ...clone(project),
    engineeringTraceability: {
      schemaVersion: EVIDENCE_RECORD_SCHEMA_VERSION,
      records: validatedRecords,
    },
  };
};

export const migrateProjectTraceability = (project) => {
  assertObject(project, "Project");
  const traceability = project.engineeringTraceability;
  if (traceability == null) return withProjectEvidenceRecords(project, []);
  assertObject(traceability, "Project engineeringTraceability");
  if (traceability.schemaVersion !== EVIDENCE_RECORD_SCHEMA_VERSION) {
    throw new RangeError(`Unsupported project traceability schemaVersion: ${traceability.schemaVersion}.`);
  }
  return withProjectEvidenceRecords(project, traceability.records ?? []);
};

export const addEvidenceRecord = (records, input, options) => {
  if (!Array.isArray(records)) throw new TypeError("Evidence records must be an array.");
  const record = createEvidenceRecord(input, options);
  if (records.some((existing) => existing.evidenceId === record.evidenceId)) {
    throw new RangeError(`Duplicate evidenceId: ${record.evidenceId}.`);
  }
  return [...clone(records), record];
};

const makeVerificationEvent = ({
  fromStatus,
  toStatus,
  recordedBy,
  recordedAt,
  notes,
}) => ({
  fromStatus,
  toStatus,
  recordedBy: recordedBy ?? null,
  recordedAt,
  notes: notes ?? null,
});

export const updateEvidenceVerification = (
  records,
  evidenceId,
  verificationStatus,
  {
    recordedBy = null,
    recordedAt = new Date().toISOString(),
    notes = null,
  } = {},
) => {
  if (!Array.isArray(records)) throw new TypeError("Evidence records must be an array.");
  if (!verificationStatusSet.has(verificationStatus)) {
    throw new RangeError("verificationStatus is not supported.");
  }
  const target = records.find((record) => record.evidenceId === evidenceId);
  if (!target) throw new RangeError(`Evidence record not found: ${evidenceId}.`);
  if (target.verificationStatus === "Superseded") {
    throw new RangeError("Superseded evidence cannot change verification status.");
  }
  return records.map((record) => {
    if (record.evidenceId !== evidenceId) return clone(record);
    return {
      ...clone(record),
      verificationStatus,
      updatedAt: recordedAt,
      verificationHistory: [
        ...clone(record.verificationHistory),
        makeVerificationEvent({
          fromStatus: record.verificationStatus,
          toStatus: verificationStatus,
          recordedBy,
          recordedAt,
          notes,
        }),
      ],
    };
  });
};

export const updateEvidenceRecord = (
  records,
  evidenceId,
  updates,
  {
    changedBy = null,
    changedAt = new Date().toISOString(),
    verificationNotes = null,
  } = {},
) => {
  if (!Array.isArray(records)) throw new TypeError("Evidence records must be an array.");
  assertObject(updates, "Evidence record updates");
  const allowedFields = new Set(["source", "confidenceLevel", "verificationStatus", "notes"]);
  if (Object.keys(updates).some((field) => !allowedFields.has(field))) {
    throw new TypeError("Evidence record updates contain an unsupported property.");
  }
  const target = records.find((record) => record.evidenceId === evidenceId);
  if (!target) throw new RangeError(`Evidence record not found: ${evidenceId}.`);
  if (target.verificationStatus === "Superseded") {
    throw new RangeError("Superseded evidence cannot be edited.");
  }
  const updatedSource = clone(target.source);
  if (Object.hasOwn(updates, "source")) {
    assertObject(updates.source, "source update");
    Object.assign(updatedSource, clone(updates.source));
  }

  const updated = {
    ...clone(target),
    source: updatedSource,
    confidenceLevel: Object.hasOwn(updates, "confidenceLevel")
      ? updates.confidenceLevel
      : target.confidenceLevel,
    verificationStatus: Object.hasOwn(updates, "verificationStatus")
      ? updates.verificationStatus
      : target.verificationStatus,
    notes: Object.hasOwn(updates, "notes") ? updates.notes : target.notes,
    updatedAt: changedAt,
  };
  const changes = {};
  for (const field of ["source", "confidenceLevel", "verificationStatus", "notes"]) {
    if (JSON.stringify(target[field]) !== JSON.stringify(updated[field])) {
      changes[field] = {
        previousValue: clone(target[field]),
        value: clone(updated[field]),
      };
    }
  }
  if (!Object.keys(changes).length) return records.map(clone);

  updated.recordHistory = [
    ...clone(target.recordHistory ?? []),
    { changedAt, changedBy, changes },
  ];
  if (target.verificationStatus !== updated.verificationStatus) {
    if (!verificationStatusSet.has(updated.verificationStatus)) {
      throw new RangeError("verificationStatus is not supported.");
    }
    updated.verificationHistory = [
      ...clone(target.verificationHistory),
      makeVerificationEvent({
        fromStatus: target.verificationStatus,
        toStatus: updated.verificationStatus,
        recordedBy: changedBy,
        recordedAt: changedAt,
        notes: verificationNotes,
      }),
    ];
  }
  assertEvidenceRecord(updated);
  return records.map((record) => (
    record.evidenceId === evidenceId ? updated : clone(record)
  ));
};

export const supersedeEvidenceRecord = (
  records,
  evidenceId,
  replacementInput,
  options,
) => {
  const target = records.find((record) => record.evidenceId === evidenceId);
  if (!target) throw new RangeError(`Evidence record not found: ${evidenceId}.`);
  if (target.verificationStatus === "Superseded") {
    throw new RangeError("Evidence record is already superseded.");
  }
  const replacement = createEvidenceRecord({
    ...replacementInput,
    requirementId: replacementInput.requirementId ?? target.requirementId,
    subject: replacementInput.subject ?? target.subject,
    supersedesEvidenceId: evidenceId,
  }, options);
  if (records.some((record) => record.evidenceId === replacement.evidenceId)) {
    throw new RangeError(`Duplicate evidenceId: ${replacement.evidenceId}.`);
  }
  const supersededRecords = updateEvidenceVerification(
    records,
    evidenceId,
    "Superseded",
    {
      recordedAt: options?.now ?? new Date().toISOString(),
      recordedBy: options?.recordedBy ?? null,
      notes: options?.notes ?? "Superseded by replacement evidence.",
    },
  );
  return [...supersededRecords, replacement];
};

const hasUsableReference = (record) => (
  record.verificationStatus !== "Superseded"
  && isNonEmptyString(record.source?.locator)
);

export const analyzeEvidenceGaps = (requirementsOrTemplate, records = []) => {
  if (!Array.isArray(records)) throw new TypeError("Evidence records must be an array.");
  const validatedRecords = records.map((record) => clone(assertEvidenceRecord(record)));
  const requirements = getApplicableRequirements(requirementsOrTemplate);
  const ids = new Set();
  const requirementResults = requirements.map((requirement) => {
    if (ids.has(requirement.requirementId)) {
      throw new RangeError(`Duplicate requirementId: ${requirement.requirementId}.`);
    }
    ids.add(requirement.requirementId);
    const matchingRecords = validatedRecords
      .filter((record) => record.requirementId === requirement.requirementId);
    const activeRecords = matchingRecords.filter(hasUsableReference);
    const supersededRecords = matchingRecords
      .filter((record) => record.verificationStatus === "Superseded");
    const recordsNeedingVerification = matchingRecords.filter(
      (record) => record.verificationStatus !== "Verified"
        && record.verificationStatus !== "Superseded",
    );
    const status = activeRecords.length === 0
      ? supersededRecords.length > 0
        ? EVIDENCE_REQUIREMENT_STATUSES.SUPERSEDED
        : EVIDENCE_REQUIREMENT_STATUSES.MISSING
      : recordsNeedingVerification.length > 0
        ? EVIDENCE_REQUIREMENT_STATUSES.VERIFICATION_NEEDED
        : EVIDENCE_REQUIREMENT_STATUSES.PRESENT;
    return {
      ...clone(requirement),
      status,
      evidenceRecords: activeRecords,
      verificationNeededRecords: recordsNeedingVerification,
      supersededRecords,
    };
  });
  const missingEvidence = requirementResults.filter(
    (requirement) => requirement.evidenceRecords.length === 0,
  );
  const verificationNeeded = requirementResults.filter(
    (requirement) => requirement.verificationNeededRecords.length > 0,
  );
  const presentEvidence = requirementResults.filter(
    (requirement) => requirement.evidenceRecords.length > 0,
  );
  const supersededEvidence = requirementResults.flatMap((requirement) => (
    requirement.supersededRecords.map((record) => ({
      requirementId: requirement.requirementId,
      system: requirement.system,
      label: requirement.label,
      record,
    }))
  ));
  return {
    requirements: requirementResults,
    presentEvidence,
    missingEvidence,
    verificationNeeded,
    supersededEvidence,
  };
};

const coverageFor = (requirements, records) => {
  const covered = requirements.filter((requirement) => records.some((record) => (
    record.requirementId === requirement.requirementId && hasUsableReference(record)
  ))).length;
  const total = requirements.length;
  return {
    covered,
    total,
    percentage: total === 0 ? null : Math.round((covered / total) * 100),
  };
};

export const calculateEvidenceCoverage = (requirementsOrTemplate, records = []) => {
  if (!Array.isArray(records)) throw new TypeError("Evidence records must be an array.");
  const requirements = getApplicableRequirements(requirementsOrTemplate);
  const validatedRecords = records.map((record) => assertEvidenceRecord(record));
  const systems = [...new Set(requirements.map((requirement) => requirement.system))];
  const bySystem = Object.fromEntries(systems.map((system) => [
    system,
    coverageFor(requirements.filter((requirement) => requirement.system === system), validatedRecords),
  ]));
  return {
    overall: coverageFor(requirements, validatedRecords),
    bySystem,
  };
};
