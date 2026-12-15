export const SHARED_PROJECT_MODULES = Object.freeze([
  { id: "vehicle-planner", label: "Vehicle Planner" },
  { id: "battery-configuration", label: "Battery Configuration" },
  { id: "conversion-cost-calculator", label: "Conversion Cost Calculator" },
  { id: "cad-workspace", label: "CAD Workspace" },
  { id: "performance-simulator", label: "Performance Simulator" },
  { id: "conversion-reporting", label: "Conversion Reporting" },
]);

export const LEGACY_SHARED_PROJECT_SCHEMA_VERSION = 1;
export const SHARED_PROJECT_SCHEMA_VERSION = 3;

export const resolveProjectVehicle = (project, vehicles) => {
  const identifier = project?.vehicleId == null
    ? ""
    : String(project.vehicleId).toLocaleLowerCase();
  const vehicle = vehicles.find((candidate) => {
    const identities = [
      candidate.id,
      candidate.legacyApiId,
      candidate.canonicalId,
      ...(Array.isArray(candidate.aliases) ? candidate.aliases : []),
    ];
    return identities.some((value) => value != null
      && String(value).toLocaleLowerCase() === identifier)
      || `${candidate.make}-${candidate.model}`.toLocaleLowerCase() === identifier;
  });
  return vehicle || project?.vehicleConfiguration || null;
};

const clone = (value) => structuredClone(value);

const createId = () => {
  if (typeof globalThis.crypto?.randomUUID === "function") return globalThis.crypto.randomUUID();
  return `cevos-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
};

const stableStringify = (value) => {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
};

const flatten = (value, prefix = "", output = {}) => {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    for (const [key, nestedValue] of Object.entries(value)) {
      flatten(nestedValue, prefix ? `${prefix}.${key}` : key, output);
    }
  } else {
    output[prefix] = value;
  }
  return output;
};

export const buildSharedProjectConfiguration = (project, {
  projectId = project.projectUid || project.id,
  revision = project.revision || 1,
  revisionId = project.revisionId || null,
} = {}) => {
  const vehicle = project.vehicleConfiguration || {};
  const battery = project.batteryConfiguration || {};
  const motor = project.motorConfiguration || {};
  const engineeringIdentity = project.compatibilityEngineeringInputs || {};
  return {
    schemaVersion: SHARED_PROJECT_SCHEMA_VERSION,
    projectId,
    revision,
    revisionId,
    name: project.name || "Untitled project",
    status: project.buildReadinessStatus || project.status || "Research Phase",
    vehicle: {
      id: project.vehicleId ?? vehicle.id ?? null,
      canonicalId: vehicle.canonicalId ?? null,
      legacyApiId: vehicle.legacyApiId ?? null,
      year: vehicle.year ?? null,
      make: vehicle.make ?? null,
      model: vehicle.model ?? null,
      trim: vehicle.trim ?? null,
      drivetrain: vehicle.drivetrain ?? vehicle.driveType ?? null,
      bodyStyle: vehicle.bodyStyle ?? null,
      exteriorDimensions: {
        lengthIn: vehicle.lengthIn ?? null,
        widthIn: vehicle.widthIn ?? null,
        heightIn: vehicle.heightIn ?? null,
        wheelbaseIn: vehicle.wheelbaseIn ?? null,
      },
    },
    components: {
      battery: {
        id: project.batteryId ?? battery.id ?? null,
        name: battery.name ?? project.battery ?? null,
        chemistry: battery.chemistry ?? null,
        nominalCapacityKWh: battery.capacity ?? null,
        usableCapacityKWh: battery.usableCapacityKWh ?? null,
        weightLb: battery.weightLb ?? null,
        dimensions: battery.dimensions ?? null,
        sourceUrl: battery.sourceUrl ?? null,
        verificationStatus: battery.verificationStatus ?? "Unreviewed",
        reviewedDate: battery.lastReviewedDate ?? null,
        specificEnergyWhKg: battery.packSpecificEnergyWhKg ?? null,
        volumetricEnergyDensityWhL: battery.volumetricEnergyDensityWhL ?? null,
        specificationProvenance: clone(battery.specificationProvenance ?? {}),
        configuration: clone(battery),
      },
      motor: {
        id: project.motorId ?? motor.id ?? null,
        name: motor.name ?? project.motor ?? null,
        powerKW: project.power ?? motor.power ?? null,
        torqueNm: project.torque ?? motor.torque ?? null,
        sourceUrl: motor.sourceUrl ?? null,
        verificationStatus: motor.verificationStatus ?? "Unreviewed",
        reviewedDate: motor.lastReviewedDate ?? null,
        motorMassLb: motor.weightLb ?? null,
        voltageV: motor.voltageV ?? null,
        coolingMethod: motor.coolingMethod ?? null,
        specificationProvenance: clone(motor.specificationProvenance ?? {}),
        configuration: clone(motor),
      },
      inverter: {
        exactPartNumber: engineeringIdentity.inverterPartNumber ?? null,
        datasheetReference: engineeringIdentity.inverterEvidenceReference ?? null,
        datasheetUrl: engineeringIdentity.inverterDatasheetUrl ?? null,
        documentRevision: engineeringIdentity.inverterDocumentRevision ?? null,
        verificationStatus: "Unreviewed",
        reviewedDate: null,
        specificationProvenance: clone(engineeringIdentity.inverterIdentityProvenance ?? {}),
      },
    },
    engineeringEvidence: clone(project.engineeringTraceability?.records || []),
    assumptions: {
      range: clone(project.rangeInputs || {}),
      conversionCost: clone(project.conversionCostInputs || {}),
      weightBalance: clone(project.weightBalanceInputs || {}),
      packaging: clone(project.workhorseComparisonInputs || {}),
      compatibilityEngineering: clone(project.compatibilityEngineeringInputs || {}),
    },
    calculationResults: {
      range: clone(project.rangeCalculation || null),
      cost: clone(project.costCalculation || null),
      weightBalance: clone(project.weightBalanceCalculation || null),
      compatibility: clone(project.compatibilityCalculation || null),
    },
  };
};

const makeSnapshot = (project, metadata) => {
  const snapshot = clone(project);
  for (const key of [
    "revisionHistory",
    "sharedConfiguration",
    "projectUid",
    "revision",
    "revisionId",
    "createdAt",
    "updatedAt",
  ]) delete snapshot[key];
  snapshot.sharedConfiguration = buildSharedProjectConfiguration(project, metadata);
  return snapshot;
};

const getChanges = (previous, next) => {
  const oldValues = flatten(previous || {});
  const newValues = flatten(next || {});
  return [...new Set([...Object.keys(oldValues), ...Object.keys(newValues)])]
    .filter((path) => ![
      "sharedConfiguration.projectId",
      "sharedConfiguration.revision",
      "sharedConfiguration.revisionId",
    ].includes(path))
    .filter((path) => stableStringify(oldValues[path]) !== stableStringify(newValues[path]))
    .map((path) => ({
      path,
      previousValue: oldValues[path] ?? null,
      value: newValues[path] ?? null,
    }));
};

const makeRevision = (project, revision, revisionId, savedAt, changeSummary, changes) => {
  const metadata = { projectId: project.projectUid, revision, revisionId };
  return {
    revision,
    revisionId,
    savedAt,
    changeSummary,
    changes,
    snapshot: makeSnapshot(project, metadata),
  };
};

export const saveProjectRevision = (
  existingProject,
  projectDraft,
  {
    now = new Date().toISOString(),
    createUniqueId = createId,
  } = {},
) => {
  const projectUid = existingProject?.projectUid
    || (typeof existingProject?.id === "string" ? existingProject.id : createUniqueId());
  const id = existingProject?.id ?? projectUid;
  const currentRevision = existingProject?.revision || 0;
  const revisionHistory = clone(existingProject?.revisionHistory || []);
  const currentRevisionEntry = revisionHistory.at(-1);

  if (existingProject && currentRevision === 0) {
    const baseRevisionId = createUniqueId();
    const baseline = {
      ...clone(existingProject),
      projectUid,
      id,
    };
    const baselineConfig = buildSharedProjectConfiguration(baseline, {
      projectId: projectUid,
      revision: 1,
      revisionId: baseRevisionId,
    });
    revisionHistory.push({
      revision: 1,
      revisionId: baseRevisionId,
      savedAt: existingProject.updatedAt || existingProject.createdAt || now,
      changeSummary: "Imported existing saved project as the initial revision.",
      changes: [],
      snapshot: makeSnapshot({ ...baseline, sharedConfiguration: baselineConfig }, {
        projectId: projectUid,
        revision: 1,
        revisionId: baseRevisionId,
      }),
    });
  }

  const baselineRevision = currentRevision || (revisionHistory.length ? 1 : 0);
  const nextRevision = baselineRevision + 1;
  const revisionId = createUniqueId();
  const nextProject = {
    ...clone(projectDraft),
    id,
    projectUid,
    revision: nextRevision,
    revisionId,
    createdAt: existingProject?.createdAt || now,
    updatedAt: now,
  };
  nextProject.sharedConfiguration = buildSharedProjectConfiguration(nextProject, {
    projectId: projectUid,
    revision: nextRevision,
    revisionId,
  });

  const previousSnapshot = currentRevisionEntry?.snapshot
    || (existingProject ? makeSnapshot(existingProject, {
      projectId: projectUid,
      revision: baselineRevision || 1,
      revisionId: existingProject.revisionId || null,
    }) : null);
  const nextSnapshot = makeSnapshot(nextProject, {
    projectId: projectUid,
    revision: nextRevision,
    revisionId,
  });
  const changes = getChanges(previousSnapshot, nextSnapshot);

  if (existingProject && changes.length === 0 && currentRevision > 0) {
    return clone(existingProject);
  }

  const revisionEntry = makeRevision(
    nextProject,
    nextRevision,
    revisionId,
    now,
    changes.length
      ? `Saved revision ${nextRevision} with ${changes.length} change${changes.length === 1 ? "" : "s"}.`
      : `Created project revision ${nextRevision}.`,
    changes,
  );
  nextProject.revisionHistory = [...revisionHistory, revisionEntry];
  return nextProject;
};

export const getSharedModuleConfiguration = (project, moduleId) => {
  if (!project) return null;
  if (!SHARED_PROJECT_MODULES.some((module) => module.id === moduleId)) {
    throw new Error(`Unknown shared project module: ${moduleId}`);
  }
  const storedConfiguration = project.sharedConfiguration;
  const shared = storedConfiguration?.schemaVersion === SHARED_PROJECT_SCHEMA_VERSION
    ? clone(storedConfiguration)
    : buildSharedProjectConfiguration(project, {
      projectId: project.projectUid || project.id,
      revision: project.revision || 1,
      revisionId: project.revisionId || null,
    });
  const base = {
    projectId: shared.projectId,
    revision: shared.revision,
    revisionId: shared.revisionId,
    name: shared.name,
    vehicle: shared.vehicle,
    components: shared.components,
  };
  switch (moduleId) {
    case "vehicle-planner":
      return { ...base, assumptions: shared.assumptions, calculationResults: shared.calculationResults.compatibility };
    case "battery-configuration":
      return { ...base, battery: shared.components.battery, assumptions: shared.assumptions.range };
    case "conversion-cost-calculator":
      return { ...base, assumptions: shared.assumptions.conversionCost, calculationResults: shared.calculationResults.cost };
    case "cad-workspace": {
      const evidenceRecords = Array.isArray(shared.engineeringEvidence)
        ? clone(shared.engineeringEvidence)
        : [];
      const donorEvidence = evidenceRecords.filter((record) => (
        ["Physical Measurement", "Shop Record", "Engineering Review"].includes(record.source?.classification)
        && (!record.subject?.vehicleId
          || String(record.subject.vehicleId).toLocaleLowerCase()
            === String(shared.vehicle.canonicalId || shared.vehicle.id || "").toLocaleLowerCase())
      ));
      const verifiedDonorEvidence = donorEvidence.filter((record) => record.verificationStatus === "Verified");
      const componentEvidenceRequirements = {
        battery: ["battery-supplier-datasheet", "battery-weight", "battery-dimensions", "battery-nominal-voltage"],
        motor: ["motor-manufacturer-documentation", "motor-power-rating", "motor-torque-rating"],
        inverter: ["inverter-datasheet", "inverter-voltage-compatibility", "inverter-current-limits", "inverter-can-documentation"],
      };
      const componentEvidence = Object.fromEntries(Object.entries(componentEvidenceRequirements).map(([component, requirementIds]) => [
        component,
        Object.fromEntries(requirementIds.map((requirementId) => [
          requirementId,
          evidenceRecords.filter((record) => record.requirementId === requirementId).map((record) => ({
            evidenceId: record.evidenceId,
            verificationStatus: record.verificationStatus,
            sourceClassification: record.source?.classification ?? null,
            locator: record.source?.locator ?? null,
          })),
        ])),
      ]));
      return {
        ...base,
        packaging: shared.assumptions.packaging,
        packagingInputs: shared.assumptions.packaging,
        availablePackEnvelopeBasis: "user-entered-unverified",
        engineeringEvidence: clone(evidenceRecords),
        componentEvidence,
        vehicleGeometry: {
          basis: "vehicle-reference-not-donor-specific",
          exteriorDimensions: shared.vehicle.exteriorDimensions,
          donorSpecificGeometry: {
            status: verifiedDonorEvidence.length ? "evidence-linked" : donorEvidence.length ? "recorded-not-verified" : "not-provided",
            basis: "unknown",
            dimensions: null,
            mountingDatums: null,
            source: null,
            evidenceIds: verifiedDonorEvidence.map((record) => record.evidenceId),
          },
        },
        vehicleDimensions: shared.vehicle.exteriorDimensions,
        batteryDimensions: shared.components.battery.dimensions,
        batteryWeightLb: shared.components.battery.weightLb,
        requiredClearanceMm: shared.assumptions.packaging.clearanceMm ?? {
          lengthMm: null,
          widthMm: null,
          heightMm: null,
        },
        mounting: {
          status: shared.assumptions.packaging.mountingStatus ?? "unknown",
          notes: shared.assumptions.packaging.mountingNotes ?? null,
        },
        serviceAccess: {
          status: shared.assumptions.packaging.serviceAccessStatus ?? "unknown",
          notes: shared.assumptions.packaging.serviceAccessNotes ?? null,
        },
        fitment: {
          status: "not-performed",
          fitmentClaim: false,
          blockers: [
            "Donor-specific internal geometry and mounting datums have not been provided.",
            "No CAD geometry, tolerance, or clearance review has been performed.",
          ],
          nextDataNeeded: [
            "Donor-specific internal geometry and mounting datums",
            "Source-identified battery dimensions and orientation constraints",
            "CAD clearance, tolerance, and service-access review",
          ],
        },
      };
    }
    case "performance-simulator":
      return {
        ...base,
        battery: shared.components.battery,
        motor: shared.components.motor,
        assumptions: shared.assumptions.range,
        calculationResults: shared.calculationResults.range,
      };
    case "conversion-reporting":
      return shared;
    default:
      return null;
  }
};

export const validateCadPreparationExport = (configuration) => {
  if (!configuration || typeof configuration !== "object") {
    return {
      exportAllowed: true,
      fitmentClaim: false,
      status: "not-performed",
      blockers: ["CAD configuration is missing."],
      missingData: ["Complete CAD preparation configuration."],
    };
  }

  const blockers = [];
  const missingData = [];
  const donorGeometry = configuration.vehicleGeometry?.donorSpecificGeometry;
  if (!donorGeometry || donorGeometry.status !== "provided") {
    blockers.push("Donor-specific internal geometry and mounting datums have not been provided.");
    missingData.push("Donor-specific internal dimensions and mounting datums");
  }
  if (!Array.isArray(donorGeometry?.evidenceIds) || donorGeometry.evidenceIds.length === 0) {
    missingData.push("Source-identified evidence records for donor geometry");
  }

  for (const [key, label] of [
    ["lengthMm", "Battery length"],
    ["widthMm", "Battery width"],
    ["heightMm", "Battery height"],
  ]) {
    const value = configuration.components?.battery?.dimensions?.[key];
    if (!Number.isFinite(value) || value <= 0) missingData.push(`${label} dimensions`);
  }
  const inverterExactPartNumber = configuration.components?.inverter?.exactPartNumber;
  const inverterDatasheetReference = configuration.components?.inverter?.datasheetReference;
  const batteryIdentity = configuration.components?.battery?.configuration?.exactIdentity ?? {};
  const motorIdentity = configuration.components?.motor?.configuration?.exactIdentity ?? {};
  for (const [identity, label] of [
    [batteryIdentity.modelSku, "Exact battery supplier model / SKU"],
    [batteryIdentity.documentUrl, "Battery datasheet URL"],
    [motorIdentity.modelSku, "Exact motor supplier model / SKU"],
    [motorIdentity.documentUrl, "Motor datasheet URL"],
  ]) {
    if (typeof identity !== "string" || !identity.trim()) missingData.push(label);
  }
  if (typeof inverterExactPartNumber !== "string" || !inverterExactPartNumber.trim()) {
    missingData.push("Exact inverter supplier part number");
  }
  if (typeof inverterDatasheetReference !== "string" || !inverterDatasheetReference.trim()) {
    missingData.push("Inverter datasheet or drawing reference");
  }
  if (typeof configuration.components?.inverter?.datasheetUrl !== "string"
    || !configuration.components.inverter.datasheetUrl.trim()) {
    missingData.push("Inverter datasheet URL");
  }
  if (!Number.isFinite(configuration.components?.battery?.weightLb)
    || configuration.components.battery.weightLb <= 0) {
    missingData.push("Battery mass");
  }

  const envelope = configuration.packagingInputs?.availablePackEnvelope ?? {};
  if (["lengthMm", "widthMm", "heightMm"].some((key) => !Number.isFinite(envelope[key]) || envelope[key] <= 0)) {
    missingData.push("User-entered available package envelope");
  }
  if (!configuration.fitment || configuration.fitment.status !== "not-performed") {
    blockers.push("The export status must remain Not Performed until donor fitment work is complete.");
  }

  return {
    exportAllowed: true,
    fitmentClaim: false,
    status: "not-performed",
    blockers: [...new Set(blockers)],
    missingData: [...new Set(missingData)],
  };
};

const summarizeComponentEvidence = (componentEvidence = {}) => Object.fromEntries(
  Object.entries(componentEvidence).map(([component, requirements]) => [
    component,
    Object.fromEntries(Object.entries(requirements || {}).map(([requirementId, records]) => {
      const evidence = Array.isArray(records) ? records : [];
      const statuses = new Set(evidence.map((record) => record.verificationStatus));
      const status = evidence.length === 0
        ? "missing"
        : statuses.has("Verified")
          ? "verified"
          : statuses.has("Under Review")
            ? "under-review"
            : statuses.has("Superseded") && statuses.size === 1
              ? "superseded"
              : "linked-unverified";
      return [requirementId, { status, evidenceIds: evidence.map((record) => record.evidenceId) }];
    })),
  ]),
);

export const buildCadPreparationExport = (configuration) => {
  const validation = validateCadPreparationExport(configuration);
  return {
    exportType: "cad-preparation",
    exportPurpose: "planning-handoff-only",
    projectId: configuration?.projectId ?? null,
    revision: configuration?.revision ?? null,
    revisionId: configuration?.revisionId ?? null,
    evidenceReadiness: summarizeComponentEvidence(configuration?.componentEvidence),
    fitment: {
      status: "not-performed",
      fitmentClaim: false,
      blockers: validation.blockers,
      missingData: validation.missingData,
    },
    configuration: clone(configuration ?? {}),
  };
};

export const loadProjectRevision = (project, revision) => {
  const entry = project?.revisionHistory?.find((item) => item.revision === revision);
  if (!entry) throw new Error(`Revision ${revision} does not exist for project ${project?.projectUid || project?.id}.`);
  const snapshot = clone(entry.snapshot);
  const sharedConfiguration = snapshot.sharedConfiguration?.schemaVersion === SHARED_PROJECT_SCHEMA_VERSION
    ? snapshot.sharedConfiguration
    : buildSharedProjectConfiguration(snapshot, {
      projectId: snapshot.projectUid || project.projectUid || project.id,
      revision: entry.revision,
      revisionId: entry.revisionId,
    });
  return {
    ...snapshot,
    sharedConfiguration,
    id: project.id,
    projectUid: project.projectUid || project.id,
    revision: entry.revision,
    revisionId: entry.revisionId,
    revisionHistory: clone(project.revisionHistory),
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
};
