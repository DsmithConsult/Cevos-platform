import { EVIDENCE_REQUIREMENT_STATUSES } from "./engineeringTraceability.js";

export const BUILD_READINESS_STAGES = Object.freeze([
  "Research Phase",
  "Vehicle Located",
  "Vehicle Verified",
  "Engineering Review",
  "Build Ready",
  "Conversion Complete",
]);

export const READINESS_STAGE_RULES = Object.freeze([
  {
    stage: "Research Phase",
    purpose: "Evaluate a potential conversion.",
    requirements: ["Vehicle selected", "Battery selected", "Motor selected"],
  },
  {
    stage: "Vehicle Located",
    purpose: "Confirm a candidate donor vehicle exists.",
    requirements: ["Vehicle acquisition task complete", "Build-record status documented"],
  },
  {
    stage: "Vehicle Verified",
    purpose: "Collect vehicle-instance identity, ratings, and measurements.",
    requirements: ["Certification-label record", "Total and front/rear weigh-in records"],
  },
  {
    stage: "Engineering Review",
    purpose: "Review conversion assumptions, evidence, and critical conflicts.",
    requirements: ["Critical conflicts dispositioned", "Engineering review task complete", "Evidence review completed"],
  },
  {
    stage: "Build Ready",
    purpose: "Confirm the package is ready to begin physical conversion work.",
    requirements: ["All BOM categories classified", "Required preparation tasks complete"],
  },
  {
    stage: "Conversion Complete",
    purpose: "Record completed project execution and acceptance.",
    requirements: ["All tasks complete", "Acceptance items complete"],
  },
]);

export const DEFAULT_BUILD_READINESS_STATUS = BUILD_READINESS_STAGES[0];

export const CONVERSION_TASK_STATUSES = Object.freeze([
  "Not Started",
  "In Progress",
  "Complete",
  "Blocked",
]);

export const TASK_PRIORITIES = Object.freeze(["Critical", "High", "Medium", "Low"]);

export const CONVERSION_TASK_CATEGORIES = Object.freeze([
  { id: "vehicle-acquisition", label: "Vehicle Acquisition" },
  { id: "documentation-collection", label: "Documentation Collection" },
  { id: "measurements", label: "Measurements" },
  { id: "donor-survey", label: "Donor Survey" },
  { id: "powertrain-selection", label: "Powertrain Selection" },
  { id: "battery-selection", label: "Battery Selection" },
  { id: "engineering-review", label: "Engineering Review" },
  { id: "build-preparation", label: "Build Preparation" },
]);

export const BOM_CLASSIFICATIONS = Object.freeze([
  "Selected",
  "Estimated",
  "Pending",
  "Missing",
]);

export const BOM_LINE_STATUSES = Object.freeze([
  "Selected",
  "Estimated",
  "Pending",
  "Missing",
]);

export const BOM_SOURCING_STATUSES = Object.freeze([
  "Not Started",
  "Quoted",
  "Ordered",
  "Received",
  "Rejected",
]);

export const BOM_PRIORITY_STATUSES = Object.freeze([
  "Critical",
  "High",
  "Medium",
  "Low",
]);

const DEFAULT_TASK_PRIORITIES = Object.freeze({
  "vehicle-acquisition": "Critical",
  "documentation-collection": "Critical",
  measurements: "High",
  "donor-survey": "Critical",
  "powertrain-selection": "High",
  "battery-selection": "High",
  "engineering-review": "Critical",
  "build-preparation": "High",
});

export const DONOR_SURVEY_TASKS = Object.freeze([
  Object.freeze({
    id: "task-donor-vin-build",
    title: "Identify target VIN and build configuration",
    priority: "Critical",
  }),
  Object.freeze({
    id: "task-donor-certification-label",
    title: "Record donor certification label",
    priority: "Critical",
  }),
  Object.freeze({
    id: "task-donor-scale-measurements",
    title: "Record total, front, and rear scale readings",
    priority: "Critical",
  }),
  Object.freeze({
    id: "task-donor-packaging-survey",
    title: "Survey packaging datums, boundaries, and mounting interfaces",
    priority: "High",
  }),
  Object.freeze({
    id: "task-donor-condition-log",
    title: "Document donor condition and configuration",
    priority: "High",
  }),
]);

const makeTaskId = () => `task-${globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}`;

export const createConversionTask = (categoryId = "build-preparation", overrides = {}) => {
  const category = CONVERSION_TASK_CATEGORIES.find((item) => item.id === categoryId)
    || CONVERSION_TASK_CATEGORIES.at(-1);
  return {
    id: makeTaskId(),
    title: category.label,
    categoryId: category.id,
    status: "Not Started",
    owner: "",
    dueDate: "",
    priority: DEFAULT_TASK_PRIORITIES[category.id] || "Medium",
    dependency: "",
    linkedEvidenceId: "",
    linkedBomItemId: "",
    required: true,
    ...overrides,
  };
};

export const createDefaultConversionTasks = () => [
  ...CONVERSION_TASK_CATEGORIES.map(({ id, label }) => (
    createConversionTask(id, { id: `task-${id}`, title: label })
  )),
  ...DONOR_SURVEY_TASKS.map((task) => createConversionTask("donor-survey", {
    id: task.id,
    title: task.title,
    priority: task.priority,
  })),
];

export const normalizeConversionTasks = (tasks = []) => {
  if (Array.isArray(tasks)) {
    const defaults = createDefaultConversionTasks();
    const byId = new Map(tasks.filter((task) => task && typeof task.id === "string")
      .map((task) => [task.id, task]));
    const defaultIds = new Set(defaults.map((task) => task.id));
    const normalizedDefaults = defaults.map((task) => normalizeTask(byId.get(task.id) || task, task));
    const additionalTasks = tasks
      .filter((task) => task && typeof task.id === "string" && !defaultIds.has(task.id))
      .map((task) => normalizeTask(task));
    return [...normalizedDefaults, ...additionalTasks];
  }
  const legacyTasks = tasks && typeof tasks === "object" ? tasks : {};
  return createDefaultConversionTasks().map((task) => normalizeTask({
    ...task,
    status: legacyTasks[task.categoryId] ?? task.status,
  }, task));
};

const normalizeTask = (task, fallback = {}) => {
  const categoryId = CONVERSION_TASK_CATEGORIES.some((item) => item.id === task.categoryId)
    ? task.categoryId
    : fallback.categoryId || "build-preparation";
  return {
    ...fallback,
    ...task,
    id: task.id || fallback.id || makeTaskId(),
    categoryId,
    title: typeof task.title === "string" && task.title.trim() ? task.title.trim() : fallback.title || "Project task",
    status: CONVERSION_TASK_STATUSES.includes(task.status) ? task.status : "Not Started",
    owner: typeof task.owner === "string" ? task.owner : "",
    dueDate: typeof task.dueDate === "string" ? task.dueDate : "",
    priority: TASK_PRIORITIES.includes(task.priority) ? task.priority : DEFAULT_TASK_PRIORITIES[categoryId] || "Medium",
    dependency: typeof task.dependency === "string" ? task.dependency : "",
    linkedEvidenceId: typeof task.linkedEvidenceId === "string" ? task.linkedEvidenceId : "",
    linkedBomItemId: typeof task.linkedBomItemId === "string" ? task.linkedBomItemId : "",
    required: task.required !== false,
  };
};

export const updateConversionTaskRecord = (tasks, taskId, updates) => normalizeConversionTasks(
  normalizeConversionTasks(tasks).map((task) => task.id === taskId ? { ...task, ...updates } : task),
);

export const getConversionTaskSummary = (tasks) => {
  const normalized = normalizeConversionTasks(tasks);
  return Object.fromEntries(CONVERSION_TASK_STATUSES.map((status) => [
    status,
    normalized.filter((task) => task.status === status).length,
  ]));
};

const vehicleLabel = (vehicle) => [vehicle?.year, vehicle?.make, vehicle?.model]
  .filter(Boolean)
  .join(" ");

export const createProjectBom = ({ vehicle, battery, motor }) => [
  {
    id: "vehicle",
    category: "Vehicle",
    item: vehicle ? vehicleLabel(vehicle) || "Selected vehicle" : "No vehicle selected",
    classification: vehicle ? "Selected" : "Missing",
  },
  {
    id: "battery",
    category: "Battery",
    item: battery?.name || "No battery selected",
    classification: battery ? "Selected" : "Missing",
  },
  {
    id: "motor",
    category: "Motor",
    item: motor?.name || "No motor selected",
    classification: motor ? "Selected" : "Missing",
  },
  { id: "inverter", category: "Inverter", item: "Exact inverter not recorded", classification: "Pending" },
  {
    id: "hv-components",
    category: "HV Components",
    item: "BMS, contactors, HV cabling, DC/DC converter",
    classification: "Estimated",
  },
  {
    id: "charging-components",
    category: "Charging Components",
    item: "Onboard charger and charging inlet",
    classification: "Estimated",
  },
  {
    id: "cooling-components",
    category: "Cooling Components",
    item: "Battery and powertrain cooling package",
    classification: "Estimated",
  },
  {
    id: "safety-components",
    category: "Safety Components",
    item: "Fusing, service disconnect, isolation protection",
    classification: "Estimated",
  },
];

export const createBomLineItem = (overrides = {}) => {
  const item = {
    id: `bom-line-${globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}`,
    category: "Other",
    description: "",
    partNumber: "",
    supplier: "",
    quantity: 1,
    unit: "ea",
    lineStatus: "Pending",
    sourcingStatus: "Not Started",
    priority: "Medium",
    unitCost: null,
    currency: "USD",
    evidenceId: "",
    linkedTaskId: "",
    notes: "",
    required: true,
    ...overrides,
  };
  return normalizeBomLineItem(item);
};

export const normalizeBomLineItem = (item) => {
  if (!item || typeof item !== "object") throw new TypeError("BOM line item must be an object.");
  const quantity = Number(item.quantity);
  const unitCost = item.unitCost == null || item.unitCost === "" ? null : Number(item.unitCost);
  return {
    id: typeof item.id === "string" && item.id ? item.id : `bom-line-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,
    category: typeof item.category === "string" && item.category ? item.category : "Other",
    description: typeof item.description === "string" ? item.description : "",
    partNumber: typeof item.partNumber === "string" ? item.partNumber : "",
    supplier: typeof item.supplier === "string" ? item.supplier : "",
    supplierUrl: typeof item.supplierUrl === "string" ? item.supplierUrl : "",
    quantity: Number.isFinite(quantity) && quantity >= 0 ? quantity : 1,
    unit: typeof item.unit === "string" && item.unit ? item.unit : "ea",
    lineStatus: BOM_LINE_STATUSES.includes(item.lineStatus) ? item.lineStatus : "Pending",
    sourcingStatus: BOM_SOURCING_STATUSES.includes(item.sourcingStatus) ? item.sourcingStatus : "Not Started",
    priority: BOM_PRIORITY_STATUSES.includes(item.priority) ? item.priority : "Medium",
    unitCost: unitCost != null && Number.isFinite(unitCost) && unitCost >= 0 ? unitCost : null,
    currency: typeof item.currency === "string" && item.currency ? item.currency : "USD",
    evidenceId: typeof item.evidenceId === "string" ? item.evidenceId : "",
    linkedTaskId: typeof item.linkedTaskId === "string" ? item.linkedTaskId : "",
    notes: typeof item.notes === "string" ? item.notes : "",
    required: item.required !== false,
  };
};

export const normalizeProjectBomLines = (items = []) => {
  if (!Array.isArray(items)) return [];
  return items.map((item) => normalizeBomLineItem(item));
};

export const createDefaultProjectBomLines = ({ vehicle, battery, motor }) => {
  const lines = [];
  if (vehicle) lines.push(createBomLineItem({
    category: "Vehicle",
    description: `${vehicle.year ? `${vehicle.year} ` : ""}${vehicle.make || ""} ${vehicle.model || "Vehicle"}`.trim(),
    quantity: 1,
    lineStatus: "Selected",
    priority: "Critical",
    required: true,
  }));
  if (battery) lines.push(createBomLineItem({
    category: "Battery",
    description: battery.name || "Battery pack",
    quantity: 1,
    lineStatus: "Selected",
    sourcingStatus: "Not Started",
    priority: "Critical",
    unitCost: battery.costs?.completePackPrice ?? battery.cost ?? null,
  }));
  if (motor) lines.push(createBomLineItem({
    category: "Motor",
    description: motor.name || "Motor",
    quantity: 1,
    lineStatus: "Selected",
    sourcingStatus: "Not Started",
    priority: "Critical",
    unitCost: motor.cost ?? null,
  }));
  return [
    ...lines,
    createBomLineItem({ category: "Inverter", description: "Exact inverter not recorded", lineStatus: "Pending", priority: "Critical" }),
    createBomLineItem({ category: "HV Components", description: "BMS, contactors, HV cabling, DC/DC converter", lineStatus: "Estimated", priority: "High" }),
    createBomLineItem({ category: "Charging Components", description: "Onboard charger and charging inlet", lineStatus: "Estimated", priority: "High" }),
    createBomLineItem({ category: "Cooling Components", description: "Battery and powertrain cooling package", lineStatus: "Estimated", priority: "High" }),
    createBomLineItem({ category: "Safety Components", description: "Fusing, service disconnect, isolation protection", lineStatus: "Estimated", priority: "Critical" }),
  ];
};

export const updateProjectBomLine = (items, itemId, updates) => normalizeProjectBomLines(
  normalizeProjectBomLines(items).map((item) => item.id === itemId
    ? normalizeBomLineItem({ ...item, ...updates })
    : item),
);

export const addProjectBomLine = (items, overrides = {}) => normalizeProjectBomLines([
  ...normalizeProjectBomLines(items),
  createBomLineItem(overrides),
]);

export const removeProjectBomLine = (items, itemId) => normalizeProjectBomLines(
  normalizeProjectBomLines(items).filter((item) => item.id !== itemId),
);

export const getProjectBomSummary = (items) => {
  const normalized = normalizeProjectBomLines(items);
  const counts = Object.fromEntries(BOM_LINE_STATUSES.map((status) => [
    status,
    normalized.filter((item) => item.lineStatus === status).length,
  ]));
  const estimatedCost = normalized.reduce((total, item) => {
    if (item.unitCost == null) return total;
    return total + item.unitCost * item.quantity;
  }, 0);
  return {
    totalLines: normalized.length,
    ...counts,
    estimatedCost,
    missingRequired: normalized.filter((item) => item.required
      && ["Pending", "Missing"].includes(item.lineStatus)).length,
  };
};

export const normalizeProjectBom = (bom, defaults = createProjectBom({})) => {
  if (!Array.isArray(bom)) return structuredClone(defaults);
  return defaults.map((defaultItem) => {
    const savedItem = bom.find((item) => item?.id === defaultItem.id);
    if (!savedItem) return structuredClone(defaultItem);
    return {
      ...defaultItem,
      ...savedItem,
      item: typeof savedItem.item === "string" && savedItem.item.trim()
        ? savedItem.item
        : defaultItem.item,
      classification: BOM_CLASSIFICATIONS.includes(savedItem.classification)
        ? savedItem.classification
        : savedItem.classification === "Unknown" ? "Pending" : defaultItem.classification,
    };
  });
};

export const updateProjectBomItem = (bom, itemId, updates) => bom.map((item) => (
  item.id === itemId
    ? {
        ...item,
        ...updates,
        classification: BOM_CLASSIFICATIONS.includes(updates.classification)
          ? updates.classification
          : item.classification,
      }
    : item
));

export const QX60_CRITICAL_CONFLICTS = Object.freeze([
  { id: "curb-weight", label: "Curb weight", priority: "Critical", impact: "Weight-balance baseline and load planning." },
  { id: "gvwr", label: "GVWR", priority: "Critical", impact: "Gross-load comparison." },
  { id: "battery-mass", label: "Battery mass", priority: "Critical", impact: "Weight, axle, packaging, and loading." },
  { id: "motor-mass", label: "Motor mass", priority: "Critical", impact: "Weight-balance and packaging." },
  { id: "front-rear-gawr", label: "Front/rear GAWR", priority: "Critical", impact: "Axle rating comparisons." },
  { id: "overall-length", label: "Overall length", priority: "High", impact: "Packaging and exterior context." },
  { id: "cargo-volume", label: "Cargo volume", priority: "Medium", impact: "Capacity and configuration reporting." },
  { id: "battery-price", label: "Battery complete-pack price", priority: "High", impact: "Cost estimate and procurement planning." },
  { id: "motor-price", label: "Motor price", priority: "High", impact: "Cost estimate and procurement planning." },
  { id: "height-roof-rack", label: "Height / roof rack", priority: "Medium", impact: "Clearance and package context." },
]);

export const createDefaultConflictDispositions = () => Object.fromEntries(
  QX60_CRITICAL_CONFLICTS.map(({ id }) => [id, { status: "Open", evidenceReference: "" }]),
);

export const ACCEPTANCE_ITEMS = Object.freeze([
  { id: "functional-check", label: "Functional checks recorded" },
  { id: "safety-inspection", label: "Safety inspection disposition recorded" },
  { id: "handover-record", label: "Project handover documentation complete" },
]);

export const createDefaultAcceptanceItems = () => Object.fromEntries(
  ACCEPTANCE_ITEMS.map(({ id }) => [id, false]),
);

const PRIORITY_WEIGHT = Object.freeze({ Critical: 0, High: 1, Medium: 2, Low: 3 });
const UNAVAILABLE_EVIDENCE = new Set([
  EVIDENCE_REQUIREMENT_STATUSES.MISSING,
  EVIDENCE_REQUIREMENT_STATUSES.VERIFICATION_NEEDED,
  EVIDENCE_REQUIREMENT_STATUSES.SUPERSEDED,
]);

const makeBlocker = (id, stage, source, priority, reason, impact, requiredAction, title) => ({
  id,
  stage,
  source,
  priority,
  title,
  reason,
  impact,
  requiredAction,
});

const requirementById = (traceability, requirementId) => (
  traceability?.requirements.find((item) => item.requirementId === requirementId) ?? null
);

const isRequirementDocumented = (traceability, requirementId) => {
  const requirement = requirementById(traceability, requirementId);
  return requirement && requirement.status !== EVIDENCE_REQUIREMENT_STATUSES.MISSING
    && requirement.status !== EVIDENCE_REQUIREMENT_STATUSES.SUPERSEDED;
};

const taskForCategory = (tasks, categoryId) => tasks.find((task) => task.categoryId === categoryId && task.required);

const getRequiredTaskBlockers = (tasks, categoryIds, stage) => {
  const requiredTasks = tasks.filter((task) => task.required && categoryIds.includes(task.categoryId));
  const taskById = new Map(tasks.map((task) => [task.id, task]));
  const blockers = requiredTasks
    .filter((task) => task.status !== "Complete"
      || (task.dependency && taskById.get(task.dependency)?.status !== "Complete"))
    .map((task) => makeBlocker(
      `task:${task.id}`,
      stage,
      "Tasks",
      task.priority,
      task.dependency && taskById.get(task.dependency)?.status !== "Complete"
        ? `“${task.title}” depends on incomplete task “${taskById.get(task.dependency)?.title || "Unknown task"}”.`
        : task.status === "Blocked" ? `“${task.title}” is marked Blocked.` : `“${task.title}” is ${task.status.toLowerCase()}.`,
      `The ${task.categoryId.replaceAll("-", " ")} work is not complete.`,
      `Complete or unblock “${task.title}”${task.owner ? ` (owner: ${task.owner})` : ""}.`,
      task.title,
    ));
  for (const categoryId of categoryIds) {
    if (requiredTasks.some((task) => task.categoryId === categoryId)) continue;
    const category = CONVERSION_TASK_CATEGORIES.find((item) => item.id === categoryId);
    blockers.push(makeBlocker(
      `task-category:${categoryId}`,
      stage,
      "Tasks",
      DEFAULT_TASK_PRIORITIES[categoryId] || "High",
      `No required ${category?.label || categoryId} task is defined.`,
      "Required project work has no actionable task record.",
      `Add a required task for ${category?.label || categoryId}.`,
      category?.label || categoryId,
    ));
  }
  return blockers;
};

export const evaluateReadiness = ({
  currentStage = DEFAULT_BUILD_READINESS_STATUS,
  vehicle,
  battery,
  motor,
  tasks = [],
  bom = [],
  traceability = null,
  conflictDispositions = {},
  criticalConflicts = [],
  acceptanceItems = {},
}) => {
  const stage = BUILD_READINESS_STAGES.includes(currentStage) ? currentStage : DEFAULT_BUILD_READINESS_STATUS;
  const stageIndex = BUILD_READINESS_STAGES.indexOf(stage);
  const nextStage = BUILD_READINESS_STAGES[stageIndex + 1] ?? null;
  const requirementsToAdvance = nextStage
    ? READINESS_STAGE_RULES.find((rule) => rule.stage === nextStage)?.requirements ?? []
    : [];
  const gateIndex = nextStage ? stageIndex + 1 : stageIndex;
  const normalizedTasks = normalizeConversionTasks(tasks);
  const blockers = [];

  if (!vehicle) blockers.push(makeBlocker("selection:vehicle", stage, "Selections", "Critical", "No vehicle is selected.", "A project has no vehicle scope.", "Select a vehicle or load a reference build.", "Vehicle selection"));
  if (!battery) blockers.push(makeBlocker("selection:battery", stage, "Selections", "Critical", "No battery is selected.", "Powertrain and package planning cannot be evaluated.", "Select a battery configuration.", "Battery selection"));
  if (!motor) blockers.push(makeBlocker("selection:motor", stage, "Selections", "Critical", "No motor is selected.", "Powertrain and package planning cannot be evaluated.", "Select a motor configuration.", "Motor selection"));

  if (gateIndex >= 1 && stage !== "Conversion Complete") {
    const acquisitionTask = taskForCategory(normalizedTasks, "vehicle-acquisition");
    if (!acquisitionTask || acquisitionTask.status !== "Complete") {
      blockers.push(makeBlocker("vehicle:located", "Vehicle Located", "Tasks", "Critical", "A donor vehicle has not been identified as acquired/located.", "The selected catalog model does not establish a physical donor vehicle.", "Identify the donor vehicle and complete the Vehicle Acquisition task.", "Identify donor vehicle"));
    }
    const buildRequirement = requirementById(traceability, "vehicle-build");
    const documentationTask = taskForCategory(normalizedTasks, "documentation-collection");
    if (traceability && !isRequirementDocumented(traceability, "vehicle-build")) {
      blockers.push(makeBlocker("evidence:vehicle-build", "Vehicle Located", "Traceability", "Critical", "No active VIN-linked build-record evidence is documented.", "Trim, drivetrain, and factory configuration applicability remain unknown.", "Collect and record the target build record against the vehicle.", buildRequirement?.label || "Build record"));
    } else if (!traceability && (!documentationTask || documentationTask.status !== "Complete")) {
      blockers.push(makeBlocker("evidence:vehicle-build", "Vehicle Located", "Tasks", "Critical", "Build-record status has not been documented.", "Vehicle-specific configuration cannot be established.", "Complete Documentation Collection with the applicable build-record reference.", "Build record"));
    }
  }

  if (gateIndex >= 2 && stage !== "Conversion Complete") {
    const documentationTask = taskForCategory(normalizedTasks, "documentation-collection");
    const measurementTask = taskForCategory(normalizedTasks, "measurements");
    if (traceability) {
      for (const [requirementId, title, action] of [
        ["vehicle-certification-label", "Certification label", "Record the certification and tire/loading label values and source."],
        ["vehicle-total-weight-measurement", "Total vehicle weigh-in", "Record a calibrated total vehicle scale ticket and condition."],
        ["vehicle-front-axle-measurement", "Front axle weigh-in", "Record the calibrated front axle reading and condition."],
        ["vehicle-rear-axle-measurement", "Rear axle weigh-in", "Record the calibrated rear axle reading and condition."],
      ]) {
        const requirement = requirementById(traceability, requirementId);
        if (requirement?.status !== EVIDENCE_REQUIREMENT_STATUSES.PRESENT) {
          blockers.push(makeBlocker(
            `evidence:${requirementId}`,
            "Vehicle Verified",
            "Traceability",
            "Critical",
            requirement?.status === EVIDENCE_REQUIREMENT_STATUSES.VERIFICATION_NEEDED
              ? `${title} evidence is recorded but not verified.`
              : `No verified ${title.toLowerCase()} evidence is documented.`,
            "Vehicle ratings or measured weight baseline remain unknown.",
            action,
            requirement?.label || title,
          ));
        }
      }
    } else {
      for (const task of [documentationTask, measurementTask]) {
        if (!task || task.status !== "Complete") {
          blockers.push(makeBlocker(`task:${task?.id || task?.categoryId || "vehicle-verification"}`, "Vehicle Verified", "Tasks", task?.priority || "Critical", `${task?.title || "Vehicle verification"} is not complete.`, "Vehicle-specific label and measurement records are not ready for review.", `Complete ${task?.title || "vehicle verification"} and attach its evidence.`, task?.title || "Vehicle verification"));
        }
      }
    }
  }

  if (gateIndex >= 3 && stage !== "Conversion Complete") {
    const reviewTask = taskForCategory(normalizedTasks, "engineering-review");
    if (!reviewTask || reviewTask.status !== "Complete") {
      blockers.push(...getRequiredTaskBlockers(normalizedTasks, ["engineering-review"], "Engineering Review"));
      if (!reviewTask) blockers.push(makeBlocker("task:engineering-review", "Engineering Review", "Tasks", "Critical", "No Engineering Review task is defined.", "Assumptions and evidence have no recorded review disposition.", "Create and complete an Engineering Review task.", "Engineering review"));
    }
    for (const conflict of criticalConflicts) {
      const disposition = conflictDispositions[conflict.id];
      const resolved = ["Resolved", "Not Applicable"].includes(disposition?.status)
        && Boolean(disposition.evidenceReference?.trim());
      if (!resolved) {
        blockers.push(makeBlocker(
          `conflict:${conflict.id}`,
          "Engineering Review",
          "Critical Conflicts",
          conflict.priority || "Critical",
          ["Resolved", "Not Applicable"].includes(disposition?.status)
            ? `${conflict.label} is marked ${disposition.status.toLowerCase()} but has no supporting evidence reference.`
            : `${conflict.label} has no evidence-backed disposition.`,
          conflict.impact || "Engineering decisions may rely on conflicting inputs.",
          `Review ${conflict.label} and record a supported disposition and evidence reference.`,
          conflict.label,
        ));
      }
    }
    const unreviewedEvidence = traceability?.presentEvidence.flatMap((requirement) => (
      requirement.evidenceRecords
        .filter((record) => record.verificationStatus !== "Verified")
        .map((record) => ({ requirement, record }))
    )) ?? [];
    for (const { requirement } of unreviewedEvidence) {
      blockers.push(makeBlocker(
        `evidence-review:${requirement.requirementId}`,
        "Engineering Review",
        "Traceability",
        "High",
        `${requirement.label} has a reference that is not marked Verified.`,
        "Applicability or source review remains open.",
        `Review the source and disposition ${requirement.label}.`,
        requirement.label,
      ));
    }
  }

  if (gateIndex >= 4 && stage !== "Conversion Complete") {
    const incompleteBom = bom.filter((item) => !["Selected", "Estimated"].includes(item.classification));
    for (const item of incompleteBom) {
      blockers.push(makeBlocker(
        `bom:${item.id}`,
        "Build Ready",
        "BOM",
        ["vehicle", "battery", "motor", "inverter"].includes(item.id) ? "Critical" : "High",
        `${item.category} is classified ${item.classification}.`,
        "The build package has unresolved component scope.",
        `Select or estimate the ${item.category.toLowerCase()} BOM item.`,
        item.item,
      ));
    }
    const requiredCategories = [
      "vehicle-acquisition",
      "documentation-collection",
      "measurements",
      "powertrain-selection",
      "battery-selection",
      "engineering-review",
      "build-preparation",
    ];
    blockers.push(...getRequiredTaskBlockers(normalizedTasks, requiredCategories, "Build Ready"));
  }

  if (stage === "Conversion Complete") {
    blockers.length = 0;
  } else if (stage === "Build Ready") {
    blockers.push(...getRequiredTaskBlockers(
      normalizedTasks,
      CONVERSION_TASK_CATEGORIES.map(({ id }) => id),
      "Conversion Complete",
    ));
    blockers.push(...normalizedTasks
      .filter((task) => !task.required && task.status !== "Complete")
      .map((task) => makeBlocker(
        `task:${task.id}`,
        "Conversion Complete",
        "Tasks",
        task.priority,
        `“${task.title}” is ${task.status.toLowerCase()}.`,
        "Conversion Complete requires all project tasks to be closed.",
        `Complete or remove “${task.title}” from the project plan.`,
        task.title,
      )));
    for (const item of ACCEPTANCE_ITEMS) {
      if (!acceptanceItems[item.id]) {
        blockers.push(makeBlocker(
          `acceptance:${item.id}`,
          "Conversion Complete",
          "Acceptance",
          "Critical",
          `${item.label} is not complete.`,
          "The conversion has no recorded acceptance disposition.",
          `Complete: ${item.label.toLowerCase()}.`,
          item.label,
        ));
      }
    }
  }

  const uniqueBlockers = [...new Map(blockers.map((blocker) => [blocker.id, blocker])).values()]
    .sort((left, right) => (PRIORITY_WEIGHT[left.priority] ?? 9) - (PRIORITY_WEIGHT[right.priority] ?? 9));
  const stageBlockers = nextStage ? uniqueBlockers : [];
  const recommendedActions = (stageBlockers.length ? stageBlockers : uniqueBlockers)
    .slice(0, 3)
    .map((blocker) => ({ title: blocker.title, action: blocker.requiredAction, reason: blocker.reason, blockerId: blocker.id }));
  if (!stageBlockers.length && nextStage) {
    recommendedActions.unshift({
      title: `Advance to ${nextStage}`,
      action: `Advance the project to ${nextStage}.`,
      reason: "All requirements for the next stage are satisfied.",
      blockerId: null,
    });
  }

  return {
    currentStage: stage,
    nextStage,
    requirementsToAdvance,
    blockingItems: uniqueBlockers,
    advancementBlockers: stageBlockers,
    canAdvance: Boolean(nextStage) && stageBlockers.length === 0,
    missingRequirements: stageBlockers.map((blocker) => blocker.title),
    recommendedActions,
  };
};

export const getProjectBlockers = ({
  readiness,
  tasks = [],
  bom = [],
  traceability = null,
  engineeringCompletion = null,
  conflicts = [],
  rangeEstimate = null,
}) => {
  const blockers = [...(readiness?.blockingItems ?? [])];
  if (rangeEstimate?.status === "calculated" && rangeEstimate.rangeGoal?.status === "below-minimum") {
    const { minMiles, maxMiles, shortfallMiles, requiredUsableKWhForMin } = rangeEstimate.rangeGoal;
    const expectedMiles = rangeEstimate.scenarios?.expected?.rangeMiles ?? 0;
    blockers.push(makeBlocker(
      "range:below-minimum-goal",
      readiness?.nextStage || readiness?.currentStage,
      "Range Target",
      "High",
      `Expected range (${expectedMiles} mi) is ${shortfallMiles} miles below the ${minMiles}–${maxMiles} mi target window.`,
      `Configured pack (${rangeEstimate.usableCapacityKWh} kWh usable) does not meet the ${minMiles}-mile minimum range requirement.`,
      `Increase usable battery capacity to at least ${requiredUsableKWhForMin} kWh or reduce energy consumption.`,
      "Minimum Range Goal",
    ));
  }
  const documentedRequirements = traceability?.requirements ?? [];
  for (const requirement of documentedRequirements) {
    if (!UNAVAILABLE_EVIDENCE.has(requirement.status)) continue;
    const priority = requirement.impact
      || (CRITICAL_REQUIREMENT_IDS.has(requirement.requirementId) ? "Critical" : "High");
    blockers.push(makeBlocker(
      `traceability:${requirement.requirementId}`,
      readiness?.nextStage || readiness?.currentStage,
      "Traceability",
      priority,
      `${requirement.label} is ${requirement.status}.`,
      "The associated project claim cannot be fully substantiated.",
      evidenceAction(requirement),
      requirement.label,
    ));
  }
  for (const item of engineeringCompletion?.missingItems ?? []) {
    blockers.push(makeBlocker(
      `completion:${item.id}`,
      readiness?.nextStage || readiness?.currentStage,
      "Engineering Completion",
      item.tier === "A" ? "Critical" : "High",
      `${item.label} is ${item.status === "unknown" ? "Unknown" : "Legacy-Unverified"}.`,
      item.supports || item.why || "Engineering inputs are incomplete.",
      `Record and review evidence for ${item.label}.`,
      item.label,
    ));
  }
  for (const item of bom.filter((entry) => ["Pending", "Missing"].includes(entry.classification))) {
    blockers.push(makeBlocker(
      `bom:${item.id}`,
      readiness?.nextStage || readiness?.currentStage,
      "BOM",
      ["vehicle", "battery", "motor", "inverter"].includes(item.id) ? "Critical" : "High",
      `${item.category} is classified ${item.classification}.`,
      "The project parts scope is incomplete.",
      `Select or estimate the ${item.category.toLowerCase()} BOM item.`,
      item.item,
    ));
  }
  const normalizedTasks = normalizeConversionTasks(tasks);
  const taskById = new Map(normalizedTasks.map((task) => [task.id, task]));
  for (const task of normalizedTasks.filter((item) => item.status !== "Complete"
    || (item.dependency && taskById.get(item.dependency)?.status !== "Complete"))) {
    blockers.push(makeBlocker(
      `task:${task.id}`,
      readiness?.nextStage || readiness?.currentStage,
      "Tasks",
      task.priority,
      task.dependency && taskById.get(task.dependency)?.status !== "Complete"
        ? `${task.title} depends on incomplete task ${taskById.get(task.dependency)?.title || "Unknown task"}.`
        : `${task.title} is ${task.status.toLowerCase()}.`,
      "Required project work remains incomplete.",
      task.status === "Blocked" || (task.dependency && taskById.get(task.dependency)?.status !== "Complete")
        ? `Resolve the dependency blocking “${task.title}”.`
        : `Complete “${task.title}”.`,
      task.title,
    ));
  }
  for (const conflict of conflicts) {
    blockers.push(makeBlocker(
      `conflict:${conflict.id}`,
      readiness?.nextStage || readiness?.currentStage,
      "Critical Conflicts",
      conflict.priority || "High",
      conflict.reason,
      conflict.impact,
      conflict.requiredAction,
      conflict.label,
    ));
  }
  const byId = new Map();
  for (const blocker of blockers) {
    const key = `${blocker.source}:${blocker.title}`;
    const current = byId.get(key);
    if (!current || (PRIORITY_WEIGHT[blocker.priority] ?? 9) < (PRIORITY_WEIGHT[current.priority] ?? 9)) {
      byId.set(key, blocker);
    }
  }
  return [...byId.values()].sort((left, right) => (
    (PRIORITY_WEIGHT[left.priority] ?? 9) - (PRIORITY_WEIGHT[right.priority] ?? 9)
  ));
};

const CRITICAL_REQUIREMENT_IDS = new Set([
  "vehicle-build",
  "vehicle-certification-label",
  "vehicle-total-weight-measurement",
  "vehicle-front-axle-measurement",
  "vehicle-rear-axle-measurement",
  "battery-supplier-datasheet",
  "battery-weight",
  "battery-dimensions",
  "battery-nominal-voltage",
  "motor-manufacturer-documentation",
  "inverter-datasheet",
]);

const NEXT_EVIDENCE_PRIORITY = [
  "vehicle-build",
  "vehicle-certification-label",
  "vehicle-total-weight-measurement",
  "vehicle-front-axle-measurement",
  "vehicle-rear-axle-measurement",
  "battery-supplier-datasheet",
  "battery-weight",
  "battery-dimensions",
  "battery-nominal-voltage",
  "motor-manufacturer-documentation",
  "motor-power-rating",
  "motor-torque-rating",
  "inverter-datasheet",
  "inverter-voltage-compatibility",
  "inverter-current-limits",
  "inverter-can-documentation",
];

const evidenceAction = (requirement) => {
  const actionById = {
    "vehicle-build": "Obtain a VIN-linked factory build record; record trim, drivetrain, and options.",
    "vehicle-certification-label": "Collect legible certification and tire/loading label evidence linked to the vehicle.",
    "vehicle-total-weight-measurement": "Record total vehicle weight on a calibrated scale with the vehicle condition.",
    "vehicle-front-axle-measurement": "Record the front axle scale ticket and calibration/condition details.",
    "vehicle-rear-axle-measurement": "Record the rear axle scale ticket and calibration/condition details.",
    "battery-supplier-datasheet": "Identify the exact battery SKU and obtain its controlled supplier datasheet.",
    "motor-manufacturer-documentation": "Identify the exact motor part and obtain its manufacturer documentation.",
    "inverter-datasheet": "Identify the selected inverter and obtain its controlled datasheet.",
  };
  if (requirement.status === EVIDENCE_REQUIREMENT_STATUSES.VERIFICATION_NEEDED) {
    return `Review the recorded ${requirement.label.toLowerCase()} source, applicability, and verification status.`;
  }
  if (requirement.status === EVIDENCE_REQUIREMENT_STATUSES.SUPERSEDED) {
    return `Replace superseded ${requirement.label.toLowerCase()} evidence with a current applicable source.`;
  }
  return actionById[requirement.requirementId]
    || `Collect applicable evidence for ${requirement.label.toLowerCase()}.`;
};

export const getConversionEvidenceActions = (traceability) => {
  if (!traceability) {
    return { criticalMissingEvidence: [], recommendedNextEvidence: [], verificationBlockers: [] };
  }
  const unavailable = new Set([
    EVIDENCE_REQUIREMENT_STATUSES.MISSING,
    EVIDENCE_REQUIREMENT_STATUSES.VERIFICATION_NEEDED,
    EVIDENCE_REQUIREMENT_STATUSES.SUPERSEDED,
  ]);
  const criticalMissingEvidence = traceability.requirements
    .filter((requirement) => CRITICAL_REQUIREMENT_IDS.has(requirement.requirementId)
      && [EVIDENCE_REQUIREMENT_STATUSES.MISSING, EVIDENCE_REQUIREMENT_STATUSES.SUPERSEDED]
        .includes(requirement.status))
    .map(({ requirementId, label, system, status }) => ({ requirementId, label, system, status }));
  const requirementsById = new Map(traceability.requirements.map((requirement) => [
    requirement.requirementId,
    requirement,
  ]));
  const recommendedNextEvidence = NEXT_EVIDENCE_PRIORITY
    .map((requirementId) => requirementsById.get(requirementId))
    .filter((requirement) => requirement && unavailable.has(requirement.status))
    .slice(0, 3)
    .map((requirement) => ({
      requirementId: requirement.requirementId,
      label: requirement.label,
      status: requirement.status,
      action: evidenceAction(requirement),
    }));
  const verificationBlockers = traceability.requirements
    .filter((requirement) => unavailable.has(requirement.status))
    .map(({ requirementId, label, system, status }) => ({ requirementId, label, system, status }));
  return { criticalMissingEvidence, recommendedNextEvidence, verificationBlockers };
};

export const getTraceabilitySummary = (traceability) => {
  if (!traceability) return null;
  const counts = Object.fromEntries(
    Object.values(EVIDENCE_REQUIREMENT_STATUSES).map((status) => [status, 0]),
  );
  for (const requirement of traceability.requirements) counts[requirement.status] += 1;
  return {
    total: traceability.requirements.length,
    documented: traceability.presentEvidence.length,
    missing: counts[EVIDENCE_REQUIREMENT_STATUSES.MISSING],
    verificationNeeded: counts[EVIDENCE_REQUIREMENT_STATUSES.VERIFICATION_NEEDED],
    superseded: counts[EVIDENCE_REQUIREMENT_STATUSES.SUPERSEDED],
    verified: traceability.presentEvidence.filter((requirement) => (
      requirement.evidenceRecords.every((record) => record.verificationStatus === "Verified")
    )).length,
  };
};