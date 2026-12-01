export const SHARED_PROJECT_MODULES = Object.freeze([
  { id: "vehicle-planner", label: "Vehicle Planner" },
  { id: "battery-configuration", label: "Battery Configuration" },
  { id: "conversion-cost-calculator", label: "Conversion Cost Calculator" },
  { id: "cad-workspace", label: "CAD Workspace" },
  { id: "performance-simulator", label: "Performance Simulator" },
  { id: "conversion-reporting", label: "Conversion Reporting" },
]);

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
  return {
    schemaVersion: 1,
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
        name: project.battery ?? battery.name ?? null,
        chemistry: battery.chemistry ?? null,
        nominalCapacityKWh: battery.capacity ?? null,
        usableCapacityKWh: battery.usableCapacityKWh ?? null,
        weightLb: battery.weightLb ?? null,
        dimensions: battery.dimensions ?? null,
        configuration: clone(battery),
      },
      motor: {
        id: project.motorId ?? motor.id ?? null,
        name: project.motor ?? motor.name ?? null,
        powerKW: project.power ?? motor.power ?? null,
        torqueNm: project.torque ?? motor.torque ?? null,
        configuration: clone(motor),
      },
    },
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
  const shared = clone(project.sharedConfiguration || buildSharedProjectConfiguration(project, {
    projectId: project.projectUid || project.id,
    revision: project.revision || 1,
    revisionId: project.revisionId || null,
  }));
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
    case "cad-workspace":
      return {
        ...base,
        packaging: shared.assumptions.packaging,
        vehicleDimensions: shared.vehicle.exteriorDimensions,
        batteryDimensions: shared.components.battery.dimensions,
        batteryWeightLb: shared.components.battery.weightLb,
      };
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

export const loadProjectRevision = (project, revision) => {
  const entry = project?.revisionHistory?.find((item) => item.revision === revision);
  if (!entry) throw new Error(`Revision ${revision} does not exist for project ${project?.projectUid || project?.id}.`);
  return {
    ...clone(entry.snapshot),
    id: project.id,
    projectUid: project.projectUid || project.id,
    revision: entry.revision,
    revisionId: entry.revisionId,
    revisionHistory: clone(project.revisionHistory),
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
};
