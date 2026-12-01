import { useState } from "react";
import batteries from "../data/batteries";
import motors from "../data/motors";
import {
  DEFAULT_COMPATIBILITY_ENGINEERING_INPUTS,
  getCompatibilityAssessment,
} from "../services/compatibility";
import {
  EMPTY_WEIGHT_BALANCE_INPUTS,
  getWeightBalanceEstimate,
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
import { calculateEngineeringCompletion, getCompletionContextKey } from "../services/engineeringCompletion";
import {
  BUILD_READINESS_STAGES,
  CONVERSION_TASK_CATEGORIES,
  createConversionTask,
  createDefaultConversionTasks,
  createDefaultAcceptanceItems,
  createDefaultConflictDispositions,
  createProjectBom,
  DEFAULT_BUILD_READINESS_STATUS,
  evaluateReadiness,
  getProjectBlockers,
  normalizeConversionTasks,
  normalizeProjectBom,
  QX60_CRITICAL_CONFLICTS,
  updateConversionTaskRecord,
  updateProjectBomItem,
} from "../services/conversionPackagePlanning.js";
import {
  analyzeEvidenceGaps,
  addEvidenceRecord,
  getRequirementTemplate,
  getProjectEvidenceRecords,
  isQx60Vehicle,
  migrateProjectTraceability,
  updateEvidenceRecord,
  withProjectEvidenceRecords,
} from "../services/engineeringTraceability";
import { resolveProjectVehicle } from "../services/projectConfiguration";

export default function useBuildConfiguration({ allVehicles, catalogVehicles, onSave }) {
  const [selectedVehicle, setSelectedVehicle] = useState(null);
  const [selectedBattery, setSelectedBattery] = useState(null);
  const [selectedMotor, setSelectedMotor] = useState(null);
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
  const [conflictDispositions, setConflictDispositions] = useState(createDefaultConflictDispositions);
  const [acceptanceItems, setAcceptanceItems] = useState(createDefaultAcceptanceItems);
  const [workhorsePackages, setWorkhorsePackages] = useState(
    () => batteries.filter((battery) => battery.workhorseTier).map((battery) => structuredClone(battery)),
  );
  const [workhorseComparisonInputs, setWorkhorseComparisonInputs] = useState({
    vehicleEfficiencyMilesPerKWh: null,
    availablePackEnvelope: { lengthMm: null, widthMm: null, heightMm: null },
    batteryWeightBudgetLb: null,
  });
  const workhorseComparisons = compareWorkhorsePackages({
    packages: workhorsePackages,
    ...workhorseComparisonInputs,
  });
  const weightBalanceEstimate = getWeightBalanceEstimate(weightBalanceInputs);

  const legacyRangeEstimate = selectedVehicle && selectedBattery
    ? getBatteryRangeEstimate(selectedBattery) : { miles: 0, basis: "not configured", assumptions: [] };
  const rangeEstimate = selectedVehicle && selectedBattery
    ? calculateRangeScenarios(selectedBattery, rangeInputs)
    : { status: "incomplete", errors: ["Select a vehicle and battery."], scenarios: { conservative: null, expected: null, optimistic: null }, assumptions: [] };
  const estimatedRange = rangeEstimate.scenarios.expected?.rangeMiles ?? null;
  const conversionCostEstimate = calculateConversionCostScenarios(conversionCostInputs, {
    usableCapacityKWh: selectedBattery?.usableCapacityKWh,
  });
  const estimatedCost = conversionCostEstimate.status !== "invalid"
      && conversionCostEstimate.scenarios.expected.complete
    ? conversionCostEstimate.scenarios.expected.total
    : null;
  const compatibilityAssessment = getCompatibilityAssessment(
    selectedVehicle,
    selectedBattery,
    selectedMotor,
    {
      weightBalanceInputs,
      weightBalanceEstimate,
      packagingInputs: workhorseComparisonInputs,
      engineeringInputs: compatibilityEngineeringInputs,
    },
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
    setSelectedVehicle(vehicle);
    setSelectedBattery(null);
    setSelectedMotor(null);
    setProjectBom(createProjectBom({ vehicle, battery: null, motor: null }));
    setProjectName(vehicle ? `${vehicle.make} ${vehicle.model} Build` : "");
    setWeightBalanceInputs({ ...EMPTY_WEIGHT_BALANCE_INPUTS });
    setRangeInputs({ ...DEFAULT_RANGE_INPUTS });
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
      batteryWeightBudgetLb: null,
    });
  };
  const updateWeightBalanceInput = (field, value) => {
    setWeightBalanceInputs((current) => ({ ...current, [field]: value }));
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
    setWeightBalanceInputs((current) => ({
      ...current,
      batteryWeightLb: battery ? String(getVerifiedComponentWeightLb(battery) ?? "") : "",
      batteryWeightSourceUrl: battery?.weightSourceUrl || "",
    }));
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
    if (selectedMotor === motor) return;
    setSelectedMotor(motor);
    setProjectBom((current) => current.map((item) => item.id === "motor"
      ? { ...item, item: motor?.name || "No motor selected", classification: motor ? "Selected" : "Missing" }
      : item));
    setConversionCostInputs((current) => resetSelectedComponentCostLine(
      current,
      "motor",
      selectedBattery,
      motor,
    ));
    setWeightBalanceInputs((current) => ({
      ...current,
      motorWeightLb: motor ? String(getVerifiedComponentWeightLb(motor) ?? "") : "",
      motorWeightSourceUrl: motor?.weightSourceUrl || "",
    }));
  };
  const resetProjectForm = () => {
    setEditingProjectId(null);
    setProjectRevision({ projectUid: null, revision: null, revisionId: null });
    setProjectName("");
    setWeightBalanceInputs({ ...EMPTY_WEIGHT_BALANCE_INPUTS });
    setRangeInputs({ ...DEFAULT_RANGE_INPUTS });
    setConversionCostInputs((current) => ({
      ...createDefaultConversionCostInputs(selectedBattery, selectedMotor),
      vehicleClass: inferVehicleClass(selectedVehicle),
      laborRates: current.laborRates,
      classProfiles: current.classProfiles,
    }));
    setCompatibilityEngineeringInputs({ ...DEFAULT_COMPATIBILITY_ENGINEERING_INPUTS });
    setEngineeringCompletionRecords({});
    setEngineeringTraceabilityRecords([]);
    setBuildReadinessStatus(DEFAULT_BUILD_READINESS_STATUS);
    setConversionTasks(createDefaultConversionTasks());
    setProjectBom(createProjectBom({ vehicle: selectedVehicle, battery: selectedBattery, motor: selectedMotor }));
    setConflictDispositions(createDefaultConflictDispositions());
    setAcceptanceItems(createDefaultAcceptanceItems());
    setWorkhorsePackages(
      batteries.filter((battery) => battery.workhorseTier).map((battery) => structuredClone(battery)),
    );
    setWorkhorseComparisonInputs({
      vehicleEfficiencyMilesPerKWh: null,
      availablePackEnvelope: { lengthMm: null, widthMm: null, heightMm: null },
      batteryWeightBudgetLb: null,
    });
  };
  const loadBuild = (project) => {
    const migratedProject = migrateProjectTraceability(project);
    const evidenceRecords = getProjectEvidenceRecords(migratedProject);
    const vehicle = resolveProjectVehicle(project, allVehicles);
    const batteryBase = batteries.find((item) => item.id === project.batteryId) || null;
    const battery = batteryBase && project.batteryConfiguration
      ? { ...structuredClone(batteryBase), ...structuredClone(project.batteryConfiguration) }
      : batteryBase ? structuredClone(batteryBase) : null;
    const motor = motors.find((item) => item.id === project.motorId) || null;
    setSelectedVehicle(vehicle);
    setSelectedBattery(battery);
    setSelectedMotor(motor);
    setProjectBom(createProjectBom({ vehicle, battery, motor }));
    setWeightBalanceInputs({ ...EMPTY_WEIGHT_BALANCE_INPUTS, ...(project.weightBalanceInputs || {}) });
    setRangeInputs({ ...DEFAULT_RANGE_INPUTS, ...(project.rangeInputs || {}) });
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
        batteryWeightBudgetLb: null,
        ...structuredClone(project.workhorseComparisonInputs),
      });
    } else {
      setWorkhorseComparisonInputs({
        vehicleEfficiencyMilesPerKWh: null,
        availablePackEnvelope: { lengthMm: null, widthMm: null, heightMm: null },
        batteryWeightBudgetLb: null,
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
  const loadDemoBuild = () => {
    const vehicle = catalogVehicles.find((item) => item.id === "qx60" || item.id === 1);
    const battery = batteries.find((item) => item.id === "95kwh");
    const motor = motors.find((item) => item.id === "hyperdrive250");
    selectVehicle(vehicle);
    setSelectedBattery(battery);
    setSelectedMotor(motor);
    setProjectBom(createProjectBom({ vehicle, battery, motor }));
    setEditingProjectId(null);
    setProjectRevision({ projectUid: null, revision: null, revisionId: null });
    setConversionCostInputs({
      ...createDefaultConversionCostInputs(battery, motor),
      vehicleClass: inferVehicleClass(vehicle),
    });
    setProjectName(`${vehicle.make} ${vehicle.model} Build`);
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
      power: selectedMotor.power,
      torque: selectedMotor.torque,
      workhorsePackages: structuredClone(workhorsePackages),
      workhorseComparisonInputs: structuredClone(workhorseComparisonInputs),
      compatibilityEngineeringInputs: structuredClone(compatibilityEngineeringInputs),
      engineeringCompletionRecords: structuredClone(engineeringCompletionRecords),
      rangeInputs: structuredClone(rangeInputs),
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
      conversionCostEstimate,
      conversionCostInputs,
      estimatedCost,
      assessment: compatibilityAssessment,
      weightBalanceInputs,
      weightBalanceEstimate,
      bom,
      projectBom,
      buildReadinessStatus,
      conversionTasks,
      engineeringTraceabilityRecords,
      readinessEvaluation,
      projectBlockers,
      conflictDispositions,
      acceptanceItems,
    });
    renderConversionReport(doc, sections);
    doc.save("CEVOS-Conversion-Report.pdf");
  };

  return { selectedVehicle, selectedBattery, selectedMotor, projectName, setProjectName, editingProjectId, projectRevision, saveError, buildReadinessStatus, advanceReadinessStage, readinessEvaluation, projectBlockers, conversionTasks, updateConversionTask, addConversionTask, removeConversionTask, projectBom, updateProjectBomEntry, conflictDispositions, projectConflicts, updateConflictDisposition, acceptanceItems, updateAcceptanceItem, engineeringTraceabilityRecords, saveEngineeringEvidence, batteries, motors, estimatedRange, batteryRangeEstimate: legacyRangeEstimate, legacyRangeEstimate, rangeEstimate, rangeInputs, updateRangeInput, conversionCostInputs, conversionCostEstimate, updateConversionCostInputField, estimatedCost, compatibility, compatibilityAssessment, compatibilityEngineeringInputs, updateCompatibilityEngineeringInput, engineeringCompletionEntries, updateEngineeringCompletionEntry, completionContextKey, currentBuild, recommendations, bom, weightBalanceInputs, updateWeightBalanceInput, updateBatteryConfigurationField, weightBalanceEstimate, workhorsePackages, workhorseComparisonInputs, workhorseComparisons, updateWorkhorsePackage, updateWorkhorseComparisonInput, selectVehicle, setSelectedBattery: selectBattery, setSelectedMotor: selectMotor, setPowertrain, resetProjectForm, loadBuild, loadDemoBuild, saveBuild, exportPDFReport };
}
