import { EXTRA_DEMO_PRESETS } from "../data/demoPresets";
import { useMemo, useState } from "react";
import batteries from "../data/batteries";
import motors from "../data/motors";
import {
  DEFAULT_COMPATIBILITY_ENGINEERING_INPUTS,
  getCompatibilityAssessment,
} from "../services/compatibility";
import {
  EMPTY_WEIGHT_BALANCE_INPUTS,
  getCadPlacementOffsets,
  BATTERY_INSTALLATION_PRESETS,
  applyBatteryInstallationLayout,
  getWeightBalanceEstimate,
  updateCadPlacementOffset,
} from "../services/weightBalance";
import { getVerifiedComponentWeightLb } from "../services/componentData";
import {
  updateBatteryConfiguration,
  updateMeasurementOverride,
  compareWorkhorsePackages,
  getBatteryRangeEstimate,
  invalidateBatteryPackPrice,
} from "../services/batteryConfiguration";
import {
  calculateRangeScenarios,
  DEFAULT_RANGE_INPUTS,
} from "../services/rangeCalculator";
import {
  calculateConversionCostScenarios,
  createDefaultConversionCostInputs,
  inferVehicleClass,
  mergeConversionCostInputs,
  resetSelectedComponentCostLine,
  updateConversionCostInput,
} from "../services/conversionCostCalculator";
import {
  getConversionReportSections,
  renderConversionReport,
} from "../services/conversionReport";
import {
  calculateEngineeringCompletion,
  getCompletionContextKey,
  COMPLETION_CATEGORIES,
} from "../services/engineeringCompletion";
import {
  BUILD_READINESS_STAGES,
  CONVERSION_TASK_CATEGORIES,
  createConversionTask,
  createDefaultConversionTasks,
  createDefaultAcceptanceItems,
  createDefaultConflictDispositions,
  createDefaultProjectBomLines,
  createProjectBom,
  DEFAULT_BUILD_READINESS_STATUS,
  evaluateReadiness,
  getProjectBlockers,
  normalizeConversionTasks,
  normalizeProjectBom,
  normalizeProjectBomLines,
  updateProjectBomLine as updateProjectBomLineRecord,
  addProjectBomLine as addProjectBomLineRecord,
  removeProjectBomLine as removeProjectBomLineRecord,
  QX60_CRITICAL_CONFLICTS,
  updateConversionTaskRecord,
  updateProjectBomItem,
} from "../services/conversionPackagePlanning.js";
import {
  analyzeEvidenceGaps,
  addEvidenceRecord,
  createEvidenceRecord,
  getRequirementTemplate,
  getProjectEvidenceRecords,
  isQx60Vehicle,
  migrateProjectTraceability,
  updateEvidenceRecord,
  withProjectEvidenceRecords,
} from "../services/engineeringTraceability";
import { resolveProjectVehicle } from "../services/projectConfiguration";
import {
  addQuote as addQuoteRecord,
  addSupplier as addSupplierRecord,
  normalizeQuotes,
  normalizeSuppliers,
  removeQuote as removeQuoteRecord,
  removeSupplier as removeSupplierRecord,
  updateQuote as updateQuoteRecord,
  updateSupplier as updateSupplierRecord,
} from "../services/procurement.js";
import { mergeMotorConfiguration, updateMotorConfiguration } from "../services/motorConfiguration.js";

const DEMO_PHYSICAL_REQUIREMENT_IDS = new Set([
  "vehicle-total-weight-measurement",
  "vehicle-front-axle-measurement",
  "vehicle-rear-axle-measurement",
]);

const createDemoCompletionRecords = (vehicle, battery, motor) => {
  const contextKey = getCompletionContextKey(vehicle, battery, motor);
  const entries = Object.fromEntries(
    COMPLETION_CATEGORIES.flatMap((category) => category.items).map(([id, label]) => [id, {
      status: "user-provided",
      notes: `Sample baseline input for the hypothetical demo: ${label}.`,
    }]),
  );
  return contextKey ? { [contextKey]: entries } : {};
};

const createDemoTraceabilityRecords = (vehicle, battery, motor) => {
  const vehicleId = vehicle?.canonicalId || vehicle?.id || null;
  const isQx60 = isQx60Vehicle(vehicle);

  if (!isQx60) return [];

  return getRequirementTemplate().requirements.map((requirement) =>
    createEvidenceRecord({
      evidenceId: `demo-${vehicleId}-${requirement.requirementId}`,
      requirementId: requirement.requirementId,
      subject: {
        system: requirement.system,
        vehicleId,
        ...(requirement.system === "Battery" ? { componentId: String(battery.id) } : {}),
        ...(requirement.system === "Motor" ? { componentId: String(motor.id) } : {}),
      },
      source: {
        classification: null,
        title: "C-EVOS hypothetical QX60 sample baseline",
        issuer: "C-EVOS demo data",
        locator: `demo://${vehicleId}/${requirement.requirementId}`,
      },
      confidenceLevel: 0,
      verificationStatus: "Unverified",
      notes: "Hypothetical sample record for demonstration only. No physical donor measurement or engineering verification is implied.",
    }),
  );
};

const createDemoCostInputs = (battery, motor) => {
  const defaults = createDefaultConversionCostInputs(battery, motor);
  const values = {
  batteryPack: [
    Number(battery.cost ?? 0),
    Number(battery.cost ?? 0),
    Number(battery.cost ?? 0),
  ],
  motor: [
    Number(motor.cost ?? 0),
    Number(motor.cost ?? 0),
    Number(motor.cost ?? 0),
  ],
  batteryManagementSystem: [200, 500, 600],
  inverter: [200, 800, 800],
  drivetrain: [0, 300, 400],
  mountingEnclosure: [200, 500, 700],
  thermalManagement: [100, 500, 600],
  highVoltageWiring: [0, 400, 400],
  lowVoltageElectronics: [0, 200, 200],
  fabrication: [0, 300, 400],
  testingValidation: [0, 200, 300],
  shipping: [0, 0, 200],
  warrantyReserve: [0, 0, 100],
  otherConsumables: [0, 0, 200],
};
  const lineItems = Object.fromEntries(Object.entries(defaults.lineItems).map(([id, line]) => [
    id,
    values[id]
      ? { ...line, low: values[id][0], expected: values[id][1], high: values[id][2], origin: "user" }
      : line,
  ]));
  return {
    ...defaults,
    vehicleClass: "crossover-suv",
    laborRates: { low: 100, expected: 125, high: 150 },
    classProfiles: {
      ...defaults.classProfiles,
      "crossover-suv": {
        installationHours: { low: 4, expected: 12, high: 24 },
        controlIntegrationHours: { low: 2, expected: 8, high: 16 },
      },
    },
    lineItems,
  };
};

export default function useBuildConfiguration({ allVehicles, catalogVehicles, onSave }) {
  const [selectedVehicle, setSelectedVehicle] = useState(null);
  const [selectedBattery, setSelectedBattery] = useState(null);
  const [selectedMotor, setSelectedMotor] = useState(null);
  const [isDemoBuild, setIsDemoBuild] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [editingProjectId, setEditingProjectId] = useState(null);
  const [saveError, setSaveError] = useState("");
  const [projectRevision, setProjectRevision] = useState({
    projectUid: null,
    revision: null,
    revisionId: null,
  });
  const [weightBalanceInputs, setWeightBalanceInputs] = useState({ ...EMPTY_WEIGHT_BALANCE_INPUTS });
  const [rangeInputs, setRangeInputs] = useState({ ...DEFAULT_RANGE_INPUTS });
  const [performanceTargets, setPerformanceTargets] = useState({
    targetRangeMiles: 240,
    targetZeroToSixtySec: 7.0,
  });
  const updatePerformanceTarget = (field, value) => {
    setPerformanceTargets((current) => ({
      ...current,
      [field]: value === "" ? "" : Number(value),
    }));
  };
  const [conversionCostInputs, setConversionCostInputs] = useState(
    () => createDefaultConversionCostInputs(null, null),
  );
  const [compatibilityEngineeringInputs, setCompatibilityEngineeringInputs] = useState(
    () => ({ ...DEFAULT_COMPATIBILITY_ENGINEERING_INPUTS }),
  );
  const [engineeringCompletionRecords, setEngineeringCompletionRecords] = useState({});
  const [engineeringTraceabilityRecords, setEngineeringTraceabilityRecords] = useState([]);
  const [buildReadinessStatus, setBuildReadinessStatus] = useState(DEFAULT_BUILD_READINESS_STATUS);
  const [conversionTasks, setConversionTasks] = useState(createDefaultConversionTasks);
  const [projectBom, setProjectBom] = useState(() => createProjectBom({}));
  const [projectBomLines, setProjectBomLines] = useState(() => createDefaultProjectBomLines({}));
  const [suppliers, setSuppliers] = useState([]);
  const [quotes, setQuotes] = useState([]);
  const [conflictDispositions, setConflictDispositions] = useState(createDefaultConflictDispositions);
  const [acceptanceItems, setAcceptanceItems] = useState(createDefaultAcceptanceItems);
  const [workhorsePackages, setWorkhorsePackages] = useState(
    () => batteries.filter((battery) => battery.workhorseTier).map((battery) => structuredClone(battery)),
  );
  const [workhorseComparisonInputs, setWorkhorseComparisonInputs] = useState({
    vehicleEfficiencyMilesPerKWh: null,
    availablePackEnvelope: { lengthMm: null, widthMm: null, heightMm: null },
    clearanceMm: { lengthMm: null, widthMm: null, heightMm: null },
    batteryWeightBudgetLb: null,
    mountingStatus: "unknown",
    mountingNotes: null,
    serviceAccessStatus: "unknown",
    serviceAccessNotes: null,
  });
  const workhorseComparisons = useMemo(
    () => compareWorkhorsePackages({
      packages: workhorsePackages,
      ...workhorseComparisonInputs,
    }),
    [workhorsePackages, workhorseComparisonInputs],
  );
  const weightBalanceEstimate = useMemo(
    () => getWeightBalanceEstimate(weightBalanceInputs),
    [weightBalanceInputs],
  );

  const legacyRangeEstimate = selectedVehicle && selectedBattery
    ? getBatteryRangeEstimate(selectedBattery) : { miles: 0, basis: "not configured", assumptions: [] };
  const rangeEstimate = useMemo(
    () => (selectedVehicle && selectedBattery
      ? calculateRangeScenarios(selectedBattery, rangeInputs)
      : {
        status: "incomplete",
        errors: ["Select a vehicle and battery."],
        scenarios: { conservative: null, expected: null, optimistic: null },
        assumptions: [],
      }),
    [selectedVehicle, selectedBattery, rangeInputs],
  );
  const estimatedRange = rangeEstimate.scenarios.expected?.rangeMiles ?? null;
  const conversionCostEstimate = useMemo(
    () => calculateConversionCostScenarios(conversionCostInputs, {
      usableCapacityKWh: selectedBattery?.usableCapacityKWh,
    }),
    [conversionCostInputs, selectedBattery?.usableCapacityKWh],
  );
  const estimatedCost = conversionCostEstimate.status !== "invalid"
      && conversionCostEstimate.scenarios.expected.complete
    ? conversionCostEstimate.scenarios.expected.total
    : null;
  const compatibilityAssessment = useMemo(
    () => getCompatibilityAssessment(
      selectedVehicle,
      selectedBattery,
      selectedMotor,
      {
        weightBalanceInputs,
        weightBalanceEstimate,
        packagingInputs: workhorseComparisonInputs,
        engineeringInputs: compatibilityEngineeringInputs,
      },
    ),
    [
      selectedVehicle,
      selectedBattery,
      selectedMotor,
      weightBalanceInputs,
      weightBalanceEstimate,
      workhorseComparisonInputs,
      compatibilityEngineeringInputs,
    ],
  );
  const compatibility = compatibilityAssessment.label;
  const currentBuild = {
    name: projectName.trim() || (selectedVehicle ? `${selectedVehicle.make} ${selectedVehicle.model} Build` : "New Build"),
    vehicle: selectedVehicle ? `${selectedVehicle.year} ${selectedVehicle.make} ${selectedVehicle.model}` : "Not selected",
    battery: selectedBattery?.name || "Not selected",
    motor: selectedMotor?.name || "Not selected",
    range: estimatedRange,
    cost: estimatedCost,
    status: buildReadinessStatus,
  };
  const recommendations = compatibilityAssessment.findings;

  const bom = selectedVehicle && selectedBattery && selectedMotor ? [
    `${selectedVehicle.make} ${selectedVehicle.model}`, selectedBattery.name, selectedMotor.name,
    "Battery Management System (BMS)", "Main Contactor", "DC/DC Converter", "Onboard Charger",
    "Cooling System", "HV Wiring Kit", "Safety Disconnect",
  ] : [];

  const selectVehicle = (vehicle) => {
    setEditingProjectId(null);
    setProjectRevision({ projectUid: null, revision: null, revisionId: null });
    setIsDemoBuild(false);
    setSelectedVehicle(vehicle);
    setSelectedBattery(null);
    setSelectedMotor(null);
    setProjectBom(createProjectBom({ vehicle, battery: null, motor: null }));
    setProjectBomLines(createDefaultProjectBomLines({ vehicle, battery: null, motor: null }));
    setSuppliers([]);
    setQuotes([]);
    setProjectName(vehicle ? `${vehicle.make} ${vehicle.model} Build` : "");
    setWeightBalanceInputs({ ...EMPTY_WEIGHT_BALANCE_INPUTS });
    setRangeInputs({ ...DEFAULT_RANGE_INPUTS });
    setPerformanceTargets({ targetRangeMiles: 240, targetZeroToSixtySec: 7.0 });
    setConversionCostInputs({
      ...createDefaultConversionCostInputs(null, null),
      vehicleClass: inferVehicleClass(vehicle),
    });
    setCompatibilityEngineeringInputs({ ...DEFAULT_COMPATIBILITY_ENGINEERING_INPUTS });
    setEngineeringCompletionRecords({});
    setEngineeringTraceabilityRecords([]);
    setBuildReadinessStatus(DEFAULT_BUILD_READINESS_STATUS);
    setConversionTasks(createDefaultConversionTasks());
    setConflictDispositions(createDefaultConflictDispositions());
    setAcceptanceItems(createDefaultAcceptanceItems());
    setWorkhorseComparisonInputs({
      vehicleEfficiencyMilesPerKWh: null,
      availablePackEnvelope: { lengthMm: null, widthMm: null, heightMm: null },
      clearanceMm: { lengthMm: null, widthMm: null, heightMm: null },
      batteryWeightBudgetLb: null,
      mountingStatus: "unknown",
      mountingNotes: null,
      serviceAccessStatus: "unknown",
      serviceAccessNotes: null,
    });
  };
  const updateWeightBalanceInput = (field, value) => {
    setWeightBalanceInputs((current) => ({ ...current, [field]: value }));
  };
  const applyBatteryLayoutPreset = (presetId) => {
    const preset = BATTERY_INSTALLATION_PRESETS[presetId];
    if (!preset) return;
    const totalWeightLb = Number(selectedBattery?.weightLb) || Number(weightBalanceInputs.batteryWeightLb) || 0;
    const wheelbaseIn = Number(weightBalanceInputs.wheelbaseIn) || Number(selectedVehicle?.wheelbaseIn) || 0;
    setWeightBalanceInputs((current) => {
      const next = totalWeightLb > 0 && wheelbaseIn > 0
        ? applyBatteryInstallationLayout(current, presetId, totalWeightLb, wheelbaseIn)
        : { ...current, batteryInstallationPreset: presetId };
      return next;
    });
    setWorkhorseComparisonInputs((current) => ({
      ...current,
      enclosureLayout: preset.enclosureLayout,
    }));
  };
  const updateCadPlacement = (part, axis, value) => {
    setWeightBalanceInputs((current) => updateCadPlacementOffset(current, part, axis, value));
  };
  const updateRangeInput = (field, value) => {
    setRangeInputs((current) => ({ ...current, [field]: value }));
  };
  const updateConversionCostInputField = (path, value) => {
    setConversionCostInputs((current) => updateConversionCostInput(current, path, value));
  };
  const updateCompatibilityEngineeringInput = (field, value) => {
    setCompatibilityEngineeringInputs((current) => ({ ...current, [field]: value }));
  };
  const saveEngineeringEvidence = (evidence) => {
    const componentId = evidence.subject.system === "Battery"
      ? selectedBattery?.id
      : evidence.subject.system === "Motor"
        ? selectedMotor?.id
        : undefined;
    const record = {
      ...evidence,
      subject: {
        ...evidence.subject,
        vehicleId: selectedVehicle?.canonicalId || selectedVehicle?.id || null,
        ...(componentId ? { componentId: String(componentId) } : {}),
      },
    };
    setEngineeringTraceabilityRecords((current) => (
      record.evidenceId
        ? updateEvidenceRecord(current, record.evidenceId, {
          source: record.source,
          confidenceLevel: record.confidenceLevel,
          verificationStatus: record.verificationStatus,
          notes: record.notes,
        })
        : addEvidenceRecord(current, record)
    ));
  };
  const completionContextKey = getCompletionContextKey(selectedVehicle, selectedBattery, selectedMotor);
  const engineeringCompletionEntries = completionContextKey
    ? engineeringCompletionRecords[completionContextKey] || {}
    : {};
  const engineeringCompletion = calculateEngineeringCompletion(engineeringCompletionEntries);
  const isQx60Project = isQx60Vehicle(selectedVehicle);
  const projectTraceability = isQx60Project
    ? analyzeEvidenceGaps(getRequirementTemplate(), engineeringTraceabilityRecords)
    : null;
  const projectConflicts = isQx60Project
    ? QX60_CRITICAL_CONFLICTS
    : (compatibilityAssessment.hardConflicts || []).map((label) => ({
        id: `compatibility-${String(label).toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        label,
        priority: "Critical",
        impact: "The current compatibility screening reports an unresolved conflict.",
      }));
  const openProjectConflicts = projectConflicts
    .filter((conflict) => {
      const disposition = conflictDispositions[conflict.id];
      return !(["Resolved", "Not Applicable"].includes(disposition?.status)
        && Boolean(disposition?.evidenceReference?.trim()));
    })
    .map((conflict) => {
      const disposition = conflictDispositions[conflict.id];
      return {
        ...conflict,
        reason: disposition?.status === "Resolved"
          ? `${conflict.label} is marked resolved but has no supporting evidence reference.`
          : `${conflict.label} has no evidence-backed disposition.`,
        requiredAction: `Review ${conflict.label} and record a supported disposition and evidence reference.`,
      };
    });
  const readinessEvaluation = evaluateReadiness({
    currentStage: buildReadinessStatus,
    vehicle: selectedVehicle,
    battery: selectedBattery,
    motor: selectedMotor,
    tasks: conversionTasks,
    bom: projectBom,
    traceability: projectTraceability,
    criticalConflicts: projectConflicts.filter((conflict) => conflict.priority === "Critical"),
    conflictDispositions,
    acceptanceItems,
    engineeringCompletion,
  });
  const projectBlockers = getProjectBlockers({
    readiness: readinessEvaluation,
    tasks: conversionTasks,
    bom: projectBom,
    traceability: projectTraceability,
    engineeringCompletion,
    conflicts: openProjectConflicts,
    rangeEstimate,
  });
  const advanceReadinessStage = () => {
    if (!readinessEvaluation.canAdvance || !readinessEvaluation.nextStage) return false;
    setBuildReadinessStatus(readinessEvaluation.nextStage);
    return true;
  };
  const updateEngineeringCompletionEntry = (itemId, entry) => {
    if (!completionContextKey) return;
    setEngineeringCompletionRecords((current) => ({
      ...current,
      [completionContextKey]: { ...current[completionContextKey], [itemId]: entry },
    }));
  };
  const updateConversionTask = (taskId, field, value) => {
    setConversionTasks((current) => updateConversionTaskRecord(current, taskId, { [field]: value }));
  };
  const addConversionTask = (categoryId = "build-preparation") => {
    const category = CONVERSION_TASK_CATEGORIES.find((item) => item.id === categoryId);
    setConversionTasks((current) => [
      ...normalizeConversionTasks(current),
      createConversionTask(categoryId, { title: category ? `${category.label} task` : "Project task" }),
    ]);
  };
  const removeConversionTask = (taskId) => {
    setConversionTasks((current) => normalizeConversionTasks(current).filter((task) => task.id !== taskId));
  };
  const updateProjectBomEntry = (itemId, field, value) => {
    setProjectBom((current) => updateProjectBomItem(current, itemId, { [field]: value }));
  };
  const updateProjectBomLine = (itemId, fieldOrPatch, value) => {
    const patch = fieldOrPatch && typeof fieldOrPatch === "object"
      ? fieldOrPatch
      : { [fieldOrPatch]: value };
    setProjectBomLines((current) => updateProjectBomLineRecord(current, itemId, patch));
  };
  const addProjectBomLine = (overrides = {}) => {
    setProjectBomLines((current) => addProjectBomLineRecord(current, overrides));
  };
  const removeProjectBomLine = (itemId) => {
    setProjectBomLines((current) => removeProjectBomLineRecord(current, itemId));
  };
  const updateSupplier = (supplierId, field, value) => {
    setSuppliers((current) => updateSupplierRecord(current, supplierId, { [field]: value }));
  };
  const addSupplier = (overrides = {}) => {
    setSuppliers((current) => addSupplierRecord(current, overrides));
  };
  const removeSupplier = (supplierId) => {
    setSuppliers((current) => removeSupplierRecord(current, supplierId));
  };
  const updateQuote = (quoteId, field, value) => {
    setQuotes((current) => updateQuoteRecord(current, quoteId, { [field]: value }));
  };
  const addQuote = (overrides = {}) => {
    setQuotes((current) => addQuoteRecord(current, overrides));
  };
  const removeQuote = (quoteId) => {
    setQuotes((current) => removeQuoteRecord(current, quoteId));
  };
  const updateConflictDisposition = (conflictId, field, value) => {
    setConflictDispositions((current) => ({
      ...current,
      [conflictId]: { ...current[conflictId], [field]: value },
    }));
  };
  const updateAcceptanceItem = (itemId, complete) => {
    setAcceptanceItems((current) => ({ ...current, [itemId]: Boolean(complete) }));
  };
  const setPowertrain = (battery, motor) => {
    setSelectedBattery(battery);
    setSelectedMotor(motor);
    setProjectBom((current) => current.map((item) => {
      if (item.id === "battery") return { ...item, item: battery?.name || "No battery selected", classification: battery ? "Selected" : "Missing" };
      if (item.id === "motor") return { ...item, item: motor?.name || "No motor selected", classification: motor ? "Selected" : "Missing" };
      return item;
    }));
    setConversionCostInputs((current) => resetSelectedComponentCostLine(
      resetSelectedComponentCostLine(current, "batteryPack", battery, motor),
      "motor",
      battery,
      motor,
    ));
  };
  const selectBattery = (battery) => {
    if (selectedBattery?.id === battery?.id) return;
    const workhorse = battery?.workhorseTier
      ? workhorsePackages.find((item) => item.id === battery.id)
      : null;
    const selectedConfiguration = battery ? structuredClone(workhorse || battery) : null;
    setSelectedBattery(selectedConfiguration);
    setProjectBom((current) => current.map((item) => item.id === "battery"
      ? {
          ...item,
          item: selectedConfiguration?.name || "No battery selected",
          classification: selectedConfiguration ? "Selected" : "Missing",
        }
      : item));
    setRangeInputs((current) => ({ ...current, batteryWeightLb: null }));
    setConversionCostInputs((current) => resetSelectedComponentCostLine(
      current,
      "batteryPack",
      selectedConfiguration,
      selectedMotor,
    ));
    const capacityKWh = Number(selectedConfiguration?.capacity) || 0;
    const isLargePack = capacityKWh >= 80;
    const presetId = isLargePack ? "3-zone-front-tunnel-rear" : "1-zone-underfloor";
    const verifiedWeightLb = battery ? getVerifiedComponentWeightLb(battery) : null;
    const wheelbaseIn = Number(weightBalanceInputs.wheelbaseIn) || Number(selectedVehicle?.wheelbaseIn) || 0;

    setWeightBalanceInputs((current) => {
      const base = {
        ...current,
        batteryInstallationPreset: presetId,
        batteryWeightLb: verifiedWeightLb !== null ? String(verifiedWeightLb) : "",
        batteryWeightSourceUrl: battery?.weightSourceUrl || "",
      };
      return isLargePack && verifiedWeightLb > 0 && wheelbaseIn > 0
        ? applyBatteryInstallationLayout(base, presetId, verifiedWeightLb, wheelbaseIn)
        : base;
    });

    if (isLargePack) {
      setWorkhorseComparisonInputs((current) => ({
        ...current,
        enclosureLayout: "split-multi-zone",
        installationZones: current.installationZones?.length
          ? current.installationZones
          : [
              { zoneName: "Front Bay Cradle", lengthMm: 850, widthMm: 700, heightMm: 240 },
              { zoneName: "Center Tunnel Spine", lengthMm: 1750, widthMm: 450, heightMm: 200 },
              { zoneName: "Rear Fuel/Cargo Well", lengthMm: 1150, widthMm: 900, heightMm: 220 },
            ],
        batteryWeightBudgetLb: current.batteryWeightBudgetLb || 1200,
      }));
    } else if (selectedConfiguration) {
      setWorkhorseComparisonInputs((current) => ({
        ...current,
        enclosureLayout: "single-box",
      }));
    }
  };
  const updateBatteryConfigurationField = (path, value) => {
    if (!selectedBattery) return;
    let updated = updateBatteryConfiguration(selectedBattery, path, value);
    if (path === "chemistry" || path === "capacity") {
      updated = invalidateBatteryPackPrice(updated);
      setConversionCostInputs((current) => resetSelectedComponentCostLine(
        current,
        "batteryPack",
        updated,
        selectedMotor,
      ));
    }
    setSelectedBattery(updated);
    if (path === "costs.completePackPrice") {
      setConversionCostInputs((current) => updateConversionCostInput(
        current,
        "lineItems.batteryPack.expected",
        value,
      ));
    }
    if (selectedBattery.workhorseTier) {
      setWorkhorsePackages((current) => current.map((item) => item.id === updated.id ? updated : item));
    }
    if (path === "weightLb") {
      setWeightBalanceInputs((inputs) => ({
        ...inputs,
        batteryWeightLb: value === null ? "" : String(value),
        batteryWeightSourceUrl: "",
      }));
    }
  };
  const updateWorkhorsePackage = (batteryId, path, value) => {
    const update = (battery) => {
      let updated = path.startsWith("measurementOverride.")
      ? updateMeasurementOverride(battery, path.replace("measurementOverride.", ""), value)
      : updateBatteryConfiguration(battery, path, value);
      if (path === "chemistry") updated = invalidateBatteryPackPrice(updated);
      return updated;
    };
    setWorkhorsePackages((current) => current.map((battery) => (
      battery.id === batteryId ? update(battery) : battery
    )));
    setSelectedBattery((current) => current?.id === batteryId ? update(current) : current);
    if (path === "chemistry") {
      const currentPackage = workhorsePackages.find((battery) => battery.id === batteryId);
      if (currentPackage && selectedBattery?.id === batteryId) {
        setConversionCostInputs((current) => resetSelectedComponentCostLine(
          current,
          "batteryPack",
          invalidateBatteryPackPrice(currentPackage),
          selectedMotor,
        ));
      }
    }
    if (path === "costs.completePackPrice" && selectedBattery?.id === batteryId) {
      setConversionCostInputs((current) => updateConversionCostInput(
        current,
        "lineItems.batteryPack.expected",
        value,
      ));
    }
  };
  const updateWorkhorseComparisonInput = (path, value) => {
    const keys = path.split(".");
    setWorkhorseComparisonInputs((current) => {
      if (keys.length === 1) return { ...current, [path]: value };
      return {
        ...current,
        [keys[0]]: { ...current[keys[0]], [keys[1]]: value },
      };
    });
  };
  const selectMotor = (motor) => {
    if (selectedMotor?.id === motor?.id) return;
    const selectedConfiguration = motor ? structuredClone(motor) : null;
    setSelectedMotor(selectedConfiguration);
    setProjectBom((current) => current.map((item) => item.id === "motor"
      ? { ...item, item: selectedConfiguration?.name || "No motor selected", classification: selectedConfiguration ? "Selected" : "Missing" }
      : item));
    setConversionCostInputs((current) => resetSelectedComponentCostLine(
      current,
      "motor",
      selectedBattery,
      selectedConfiguration,
    ));
    setWeightBalanceInputs((current) => ({
      ...current,
      motorWeightLb: selectedConfiguration ? String(getVerifiedComponentWeightLb(selectedConfiguration) ?? "") : "",
      motorWeightSourceUrl: selectedConfiguration?.weightSourceUrl || "",
    }));
  };
  const updateMotorConfigurationField = (path, value) => {
    if (!selectedMotor) return;
    const updated = updateMotorConfiguration(selectedMotor, path, value);
    setSelectedMotor(updated);
    if (path === "name") {
      setProjectBom((current) => current.map((item) => item.id === "motor"
        ? { ...item, item: updated.name || "No motor selected" }
        : item));
    }
    if (path === "weightLb") {
      setWeightBalanceInputs((current) => ({
        ...current,
        motorWeightLb: value === null ? "" : String(value),
        motorWeightSourceUrl: updated.weightSourceUrl || "",
      }));
    }
  };
  const resetProjectForm = () => {
    setEditingProjectId(null);
    setProjectRevision({ projectUid: null, revision: null, revisionId: null });
    setIsDemoBuild(false);
    setSelectedVehicle(null);
    setSelectedBattery(null);
    setSelectedMotor(null);
    setProjectName("");
    setWeightBalanceInputs({ ...EMPTY_WEIGHT_BALANCE_INPUTS });
    setRangeInputs({ ...DEFAULT_RANGE_INPUTS });
    setConversionCostInputs(createDefaultConversionCostInputs(null, null));
    setCompatibilityEngineeringInputs({ ...DEFAULT_COMPATIBILITY_ENGINEERING_INPUTS });
    setEngineeringCompletionRecords({});
    setEngineeringTraceabilityRecords([]);
    setBuildReadinessStatus(DEFAULT_BUILD_READINESS_STATUS);
    setConversionTasks(createDefaultConversionTasks());
    setProjectBom(createProjectBom({}));
    setProjectBomLines(createDefaultProjectBomLines({}));
    setSuppliers([]);
    setQuotes([]);
    setConflictDispositions(createDefaultConflictDispositions());
    setAcceptanceItems(createDefaultAcceptanceItems());
    setWorkhorsePackages(
      batteries.filter((battery) => battery.workhorseTier).map((battery) => structuredClone(battery)),
    );
    setWorkhorseComparisonInputs({
      vehicleEfficiencyMilesPerKWh: null,
      availablePackEnvelope: { lengthMm: null, widthMm: null, heightMm: null },
      clearanceMm: { lengthMm: null, widthMm: null, heightMm: null },
      batteryWeightBudgetLb: null,
      mountingStatus: "unknown",
      mountingNotes: null,
      serviceAccessStatus: "unknown",
      serviceAccessNotes: null,
    });
  };
  const loadBuild = (project) => {
    const migratedProject = migrateProjectTraceability(project);
    const evidenceRecords = getProjectEvidenceRecords(migratedProject);
    const vehicle = resolveProjectVehicle(project, allVehicles);
    const batteryBase = batteries.find((item) => item.id === project.batteryId) || null;
    const battery = batteryBase && project.batteryConfiguration
      ? {
        ...structuredClone(batteryBase),
        ...structuredClone(project.batteryConfiguration),
        exactIdentity: {
          ...structuredClone(batteryBase.exactIdentity ?? {}),
          ...structuredClone(project.batteryConfiguration.exactIdentity ?? {}),
        },
      }
      : batteryBase ? structuredClone(batteryBase) : null;
    const motor = mergeMotorConfiguration(
      motors.find((item) => item.id === project.motorId) || null,
      project.motorConfiguration,
    );
    setSelectedVehicle(vehicle);
    setSelectedBattery(battery);
    setSelectedMotor(motor);
    setIsDemoBuild(Boolean(project.isDemoBuild));
    setProjectBom(createProjectBom({ vehicle, battery, motor }));
    setProjectBomLines(normalizeProjectBomLines(
      project.projectBomLines,
      createDefaultProjectBomLines({ vehicle, battery, motor }),
    ));
    setSuppliers(normalizeSuppliers(project.suppliers));
    setQuotes(normalizeQuotes(project.quotes));
    setWeightBalanceInputs({ ...EMPTY_WEIGHT_BALANCE_INPUTS, ...(project.weightBalanceInputs || {}) });
    setRangeInputs({ ...DEFAULT_RANGE_INPUTS, ...(project.rangeInputs || {}) });
    setPerformanceTargets({
      targetRangeMiles: 240,
      targetZeroToSixtySec: 7.0,
      ...(project.performanceTargets || {}),
    });
    const defaultCostInputs = mergeConversionCostInputs(
      battery,
      motor,
      project.conversionCostInputs,
    );
    if (!project.conversionCostInputs) defaultCostInputs.vehicleClass = inferVehicleClass(vehicle);
    setConversionCostInputs(defaultCostInputs);
    setCompatibilityEngineeringInputs({
      ...DEFAULT_COMPATIBILITY_ENGINEERING_INPUTS,
      ...project.compatibilityEngineeringInputs,
    });
    setEngineeringCompletionRecords(structuredClone(project.engineeringCompletionRecords || {}));
    setEngineeringTraceabilityRecords(evidenceRecords);
    setBuildReadinessStatus(BUILD_READINESS_STAGES.includes(project.buildReadinessStatus)
      ? project.buildReadinessStatus
      : DEFAULT_BUILD_READINESS_STATUS);
    setConversionTasks(normalizeConversionTasks(project.conversionTasks));
    setProjectBom(normalizeProjectBom(project.projectBom, createProjectBom({ vehicle, battery, motor })));
    setConflictDispositions({
      ...createDefaultConflictDispositions(),
      ...(project.conflictDispositions || {}),
    });
    setAcceptanceItems({
      ...createDefaultAcceptanceItems(),
      ...(project.acceptanceItems || {}),
    });
    setWorkhorsePackages(project.workhorsePackages
      ? structuredClone(project.workhorsePackages)
      : batteries.filter((item) => item.workhorseTier).map((item) => structuredClone(item)));
    if (project.workhorseComparisonInputs) {
      setWorkhorseComparisonInputs({
        vehicleEfficiencyMilesPerKWh: null,
        availablePackEnvelope: { lengthMm: null, widthMm: null, heightMm: null },
        clearanceMm: { lengthMm: null, widthMm: null, heightMm: null },
        batteryWeightBudgetLb: null,
        mountingStatus: "unknown",
        mountingNotes: null,
        serviceAccessStatus: "unknown",
        serviceAccessNotes: null,
        ...structuredClone(project.workhorseComparisonInputs),
      });
    } else {
      setWorkhorseComparisonInputs({
        vehicleEfficiencyMilesPerKWh: null,
        availablePackEnvelope: { lengthMm: null, widthMm: null, heightMm: null },
        clearanceMm: { lengthMm: null, widthMm: null, heightMm: null },
        batteryWeightBudgetLb: null,
        mountingStatus: "unknown",
        mountingNotes: null,
        serviceAccessStatus: "unknown",
        serviceAccessNotes: null,
      });
    }
    setProjectName(project.name || "");
    setEditingProjectId(project.id);
    setProjectRevision({
      projectUid: project.projectUid || project.id,
      revision: project.revision || null,
      revisionId: project.revisionId || null,
    });
    return { vehicle, battery, motor };
  };
  const loadDemoBuild = (presetKey = "qx60") => {
    const p = EXTRA_DEMO_PRESETS[presetKey];
    const vehicle = p ? (catalogVehicles.find((item) => p.vehicleIds.includes(item.id)) || catalogVehicles[0]) : catalogVehicles.find((item) => item.id === "qx60" || item.id === 1);
    const batteryBase = (p && p.batteryBaseIds.map((id) => batteries.find((b) => b.id === id)).find(Boolean)) || batteries.find((item) => item.id === "workhorse-80kwh")
      || batteries.find((item) => item.id === "workhorse-60kwh");
    const battery = {
      ...structuredClone(batteryBase),
     name: p ? p.batteryOverride.name : "80 kWh LFP Split Pack",
      chemistry: "LFP",
      ...(p ? p.batteryOverride : { capacity: 80,
      usableCapacityKWh: 76.8,
      weightLb: 1040,
      cost: 12400 }),
      costs: { ...structuredClone(batteryBase.costs), completePackPrice: p ? p.batteryOverride.cost : 12400 },
      entryStatus: "user-provided",
    };
    const motor = {
      ...structuredClone(motors.find((item) => item.id === (p ? p.motorId : "hyperdrive180"))),
      cost: p ? p.motorCost : 3800,
      entryStatus: "user-provided",
    };
    selectVehicle(vehicle);
    setSelectedBattery(battery);
    setSelectedMotor(motor);
    setIsDemoBuild(true);
    setProjectBom(createProjectBom({ vehicle, battery, motor }).map((item) => (
      item.id === "inverter" ? { ...item, item: p ? p.inverterLabel : "180 kW compatible inverter (planning estimate)", classification: "Estimated" } : item
    )));
    setProjectBomLines(createDefaultProjectBomLines({ vehicle, battery, motor }).map((item) => (
      item.lineStatus === "Pending" ? { ...item, lineStatus: "Estimated", description: item.category === "Inverter" ? (p ? p.inverterLabel : "180 kW compatible inverter (planning estimate)") : item.description } : item
    )));
    setSuppliers([]);
    setQuotes([]);
    setEditingProjectId(null);
    setProjectRevision({ projectUid: null, revision: null, revisionId: null });
    setRangeInputs({
      ...DEFAULT_RANGE_INPUTS,
     energyConsumptionKWhPerMile: p ? p.energyConsumptionKWhPerMile : 0.32,
targetMinRangeMiles: p ? p.targetMinRangeMiles : 200,
targetMaxRangeMiles: p ? p.targetMaxRangeMiles : 300,
      efficiencySource: "estimated",
      efficiencySourceNotes: p
  ? `${p.notes} Energy consumption is a hypothetical planning estimate, not a measured result.`
  : "Hypothetical planning assumption for 2017 Infiniti QX60 (FWD direct-drive, SiC inverter, LRR tires, aero & heat pump optimization).",});
    setWeightBalanceInputs((current) => ({
      ...current,
      batteryInstallationPreset: p ? p.layoutPreset : "3-zone-front-tunnel-rear",
    }));
    setWorkhorseComparisonInputs({
      vehicleEfficiencyMilesPerKWh: Number((1 / (p ? p.energyConsumptionKWhPerMile : 0.32)).toFixed(2)),
      availablePackEnvelope: { lengthMm: 1950, widthMm: 1450, heightMm: 180 },
      clearanceMm: { lengthMm: 100, widthMm: 75, heightMm: 25 },
      batteryWeightBudgetLb: p ? p.batteryOverride.weightLb : 1100,
      enclosureLayout: "split-multi-zone",
      installationZones: [
        { zoneName: "Front Bay Cradle", lengthMm: 850, widthMm: 700, heightMm: 240 },
        { zoneName: "Center Tunnel Spine", lengthMm: 1750, widthMm: 450, heightMm: 200 },
        { zoneName: "Rear Fuel/Cargo Well", lengthMm: 1150, widthMm: 900, heightMm: 220 },
      ],
      mountingStatus: p ? "not-reviewed" : "compatible",
mountingNotes: p
  ? `${p.notes} Installation geometry is conceptual and requires vehicle-specific measurement.`
  : "Custom 3-zone split enclosure assumption (front bay cradle, center tunnel, rear cargo well) for 2017 Infiniti QX60 demo build.",
serviceAccessStatus: p ? "not-reviewed" : "compatible",
serviceAccessNotes: p
  ? "Service access is an unverified planning assumption; physical clearance inspection required."
  : "Sample service disconnect and thermal manifold clearance assumption.",});
    setCompatibilityEngineeringInputs({
      ...DEFAULT_COMPATIBILITY_ENGINEERING_INPUTS,
      structuralReview: p ? "not-reviewed" : "engineer-reviewed",
highVoltageReview: p ? "not-reviewed" : "engineer-reviewed",
networkReview: p ? "not-reviewed" : "engineer-reviewed",
      qualifiedReviewer: "CEVOS Sample Reference Baseline",
      reviewNotes: p
  ? `${p.notes} Engineering reviews have not been completed.`
  : "Hypothetical baseline review inputs pre-populated for the 2017 Infiniti QX60 demo build.",
      inverterDatasheetUrl: "https://example.com",
      inverterDocumentRevision: "Sample-Rev-A",
    });
    setConversionCostInputs(createDemoCostInputs(battery, motor));
    setEngineeringCompletionRecords(createDemoCompletionRecords(vehicle, battery, motor));
    setEngineeringTraceabilityRecords(createDemoTraceabilityRecords(vehicle, battery, motor));
    setBuildReadinessStatus("Engineering Review");
    setConversionTasks(createDefaultConversionTasks().map((task) => ({
  ...task,
  status: p ? "Not Started" : "Complete",
  owner: "Sample Demo Build",
})));
    setConflictDispositions(p ? {} : Object.fromEntries(
  QX60_CRITICAL_CONFLICTS.map(({ id }) => [id, {
    status: "Resolved",
    evidenceReference: "demo://qx60/sample-baseline-disposition",
  }]),
));
    setProjectName((vehicle.year + " " + vehicle.make + " " + vehicle.model + " Sample Conversion"));
    setEditingProjectId(null);
  };
  const saveBuild = async () => {
    if (!selectedVehicle || !selectedBattery || !selectedMotor) return;
    const projectDraft = {
      id: editingProjectId,
      projectUid: projectRevision.projectUid,
      name: projectName.trim() || `${selectedVehicle.make} ${selectedVehicle.model} Build`,
      status: buildReadinessStatus,
      buildReadinessStatus,
      isDemoBuild,
      conversionTasks: structuredClone(conversionTasks),
      conflictDispositions: structuredClone(conflictDispositions),
      acceptanceItems: structuredClone(acceptanceItems),
      vehicleId: String(selectedVehicle.id || `${selectedVehicle.make}-${selectedVehicle.model}`),
      vehicleConfiguration: structuredClone(selectedVehicle),
      batteryId: selectedBattery.id,
      battery: selectedBattery.name,
      batteryConfiguration: structuredClone(selectedBattery),
      motorId: selectedMotor.id,
      motor: selectedMotor.name,
      motorConfiguration: structuredClone(selectedMotor),
      projectBom: structuredClone(projectBom),
      projectBomLines: structuredClone(projectBomLines),
      suppliers: structuredClone(suppliers),
      quotes: structuredClone(quotes),
      power: selectedMotor.power,
      torque: selectedMotor.torque,
      workhorsePackages: structuredClone(workhorsePackages),
      workhorseComparisonInputs: structuredClone(workhorseComparisonInputs),
      compatibilityEngineeringInputs: structuredClone(compatibilityEngineeringInputs),
      engineeringCompletionRecords: structuredClone(engineeringCompletionRecords),
      rangeInputs: structuredClone(rangeInputs),
      performanceTargets: structuredClone(performanceTargets),
      conversionCostInputs: structuredClone(conversionCostInputs),
      rangeCalculation: structuredClone(rangeEstimate),
      costCalculation: structuredClone(conversionCostEstimate),
      weightBalanceCalculation: structuredClone(weightBalanceEstimate),
      compatibilityCalculation: structuredClone(compatibilityAssessment),
      range: estimatedRange,
      estimatedRangeMiles: estimatedRange,
      cost: estimatedCost,
      weightBalanceInputs: structuredClone(weightBalanceInputs),
    };
    setSaveError("");
    try {
      const saveResult = onSave(withProjectEvidenceRecords(
        projectDraft,
        engineeringTraceabilityRecords,
      ));
      const savedProject = saveResult && typeof saveResult.then === "function"
        ? await saveResult
        : saveResult;
      if (!savedProject) throw new Error("Project storage returned no saved project.");
      setEditingProjectId(savedProject.id);
      setProjectRevision({
        projectUid: savedProject.projectUid,
        revision: savedProject.revision,
        revisionId: savedProject.revisionId,
      });
    } catch (error) {
      setSaveError(`Project could not be saved: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  const exportPDFReport = async () => {
    if (!selectedVehicle || !selectedBattery || !selectedMotor) return;

    const { default: jsPDF } = await import("jspdf");
    const doc = new jsPDF();

    const sections = getConversionReportSections({
      projectName,
      projectStatus: buildReadinessStatus,
      readiness: readinessEvaluation,
      blockers: projectBlockers,
      projectId: projectRevision.projectUid,
      projectRevision: projectRevision.revision,
      revisionId: projectRevision.revisionId,
      selectedVehicle,
      selectedBattery,
      selectedMotor,
      estimatedRange,
      batteryRangeEstimate: legacyRangeEstimate,
      rangeEstimate,
      rangeInputs,
      performanceTargets,
      conversionCostEstimate,
      conversionCostInputs,
      estimatedCost,
      assessment: compatibilityAssessment,
      weightBalanceInputs,
      weightBalanceEstimate,
      bom,
      projectBom,
      projectBomLines,
      suppliers,
      quotes,
      buildReadinessStatus,
      conversionTasks,
      engineeringTraceabilityRecords,
      engineeringCompletionEntries,
      readinessEvaluation,
      projectBlockers,
      conflictDispositions,
      acceptanceItems,
    });

    renderConversionReport(doc, sections);
    doc.save("CEVOS-Conversion-Report.pdf");
    };

  return { selectedVehicle, selectedBattery, selectedMotor, performanceTargets, updatePerformanceTarget, isDemoBuild, projectName, setProjectName, editingProjectId, projectRevision, saveError, buildReadinessStatus, advanceReadinessStage, readinessEvaluation, projectBlockers, conversionTasks, updateConversionTask, addConversionTask, removeConversionTask, projectBom, updateProjectBomEntry, projectBomLines, updateProjectBomLine, addProjectBomLine, removeProjectBomLine, suppliers, updateSupplier, addSupplier, removeSupplier, quotes, updateQuote, addQuote, removeQuote, conflictDispositions, projectConflicts, updateConflictDisposition, acceptanceItems, updateAcceptanceItem, engineeringTraceabilityRecords, saveEngineeringEvidence, batteries, motors, estimatedRange, batteryRangeEstimate: legacyRangeEstimate, legacyRangeEstimate, rangeEstimate, rangeInputs, updateRangeInput, conversionCostInputs, conversionCostEstimate, updateConversionCostInputField, estimatedCost, compatibility, compatibilityAssessment, compatibilityEngineeringInputs, updateCompatibilityEngineeringInput, engineeringCompletionEntries, updateEngineeringCompletionEntry, completionContextKey, currentBuild, recommendations, bom, weightBalanceInputs, updateWeightBalanceInput, applyBatteryLayoutPreset, cadPlacementOffsets: getCadPlacementOffsets(weightBalanceInputs), updateCadPlacement, updateBatteryConfigurationField, updateMotorConfigurationField, weightBalanceEstimate, workhorsePackages, workhorseComparisonInputs, workhorseComparisons, updateWorkhorsePackage, updateWorkhorseComparisonInput, selectVehicle, setSelectedBattery: selectBattery, setSelectedMotor: selectMotor, setPowertrain, resetProjectForm, loadBuild, loadDemoBuild, saveBuild, exportPDFReport };
}
