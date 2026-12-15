const REQUIRED_WEIGHT_INPUTS = Object.freeze([
  ["vehicleWeightLb", "Vehicle curb weight"],
  ["frontAxleWeightLb", "Front axle scale weight"],
  ["wheelbaseIn", "Wheelbase"],
  ["removedDrivetrainWeightLb", "Removed drivetrain weight"],
  ["removedDrivetrainPositionIn", "Removed drivetrain position"],
  ["batteryWeightLb", "Battery weight"],
  ["batteryPositionIn", "Battery position"],
  ["motorWeightLb", "Motor weight"],
  ["motorPositionIn", "Motor position"],
]);

const isEntered = (value) => value !== null && value !== undefined && value !== "";
const unique = (values) => [...new Set(values.filter(Boolean))];

const valueWithUnit = (value, unit = "") => (
  isEntered(value) ? `${value}${unit && unit !== "%" ? ` ${unit}` : unit}` : "Not entered"
);

const sumStatuses = (completionEntries) => {
  const counts = { verified: 0, "user-provided": 0, "legacy-unverified": 0, unknown: 0 };
  for (const entry of Object.values(completionEntries ?? {})) {
    if (entry?.status && Object.hasOwn(counts, entry.status)) counts[entry.status] += 1;
  }
  return counts;
};

const summarizeBom = (items = []) => {
  const counts = { Selected: 0, Estimated: 0, Pending: 0, Missing: 0 };
  for (const item of items) {
    const status = item.classification || item.lineStatus;
    if (Object.hasOwn(counts, status)) counts[status] += 1;
  }
  return counts;
};

const getCostProvenance = (costInputs) => {
  const lines = Object.values(costInputs?.lineItems ?? {});
  return {
    supplierQuotes: lines.filter((line) => line.pricingStatus === "supplier-quote").length,
    catalogEstimates: lines.filter((line) => line.origin === "catalog").length,
    planningEstimates: lines.filter((line) => line.pricingStatus === "estimate" && line.origin !== "catalog").length,
    unset: lines.filter((line) => line.origin === "unset" && !isEntered(line.low) && !isEntered(line.expected) && !isEntered(line.high)).length,
  };
};

export const getConversionInputProvenance = ({
  vehicle,
  battery,
  motor,
  engineeringTraceabilityRecords = [],
  traceability = null,
  completionEntries = {},
  weightBalanceInputs = {},
  weightBalanceEstimate = null,
  rangeInputs = {},
  rangeEstimate = null,
  conversionCostInputs = {},
  conversionCostEstimate = null,
  compatibilityAssessment = null,
  readinessConfidence = null,
  projectHealth = null,
  tasks = [],
  projectBom = [],
  projectBomLines = [],
  suppliers = [],
  quotes = [],
  blockers = [],
  conflictDispositions = {},
} = {}) => {
  const records = Array.isArray(engineeringTraceabilityRecords) ? engineeringTraceabilityRecords : [];
  const evidenceWithLocator = records.filter((record) => Boolean(record.source?.locator?.trim()));
  const verifiedEvidence = records.filter((record) => record.verificationStatus === "Verified");
  const checklistCounts = sumStatuses(completionEntries);
  const weightEntered = REQUIRED_WEIGHT_INPUTS.filter(([key]) => isEntered(weightBalanceInputs[key]));
  const costProvenance = getCostProvenance(conversionCostInputs);
  const summaryBom = summarizeBom(projectBom);
  const lineBom = summarizeBom(projectBomLines);
  const taskCounts = tasks.reduce((counts, task) => {
    counts[task.status] = (counts[task.status] ?? 0) + 1;
    return counts;
  }, {});
  const openConflicts = Object.values(conflictDispositions).filter((item) => (
    !["Resolved", "Not Applicable"].includes(item.status)
    || !item.evidenceReference?.trim()
  )).length;

  const manualInputs = [
    `Vehicle selection: ${vehicle ? `${vehicle.year ?? "Year unknown"} ${vehicle.make ?? ""} ${vehicle.model ?? ""}`.trim() : "Not selected"}; catalog selection does not identify a donor vehicle.`,
    `Battery selection: ${battery?.name || "Not selected"}; catalog specifications may be estimated or unverified.`,
    `Motor selection: ${motor?.name || "Not selected"}; catalog specifications may be estimated or unverified.`,
    `Evidence records: ${records.length} saved; ${evidenceWithLocator.length} have a locator; ${verifiedEvidence.length} marked Verified. Source links are not independently validated by CEVOS.`,
    `Engineering checklist entries: ${Object.keys(completionEntries ?? {}).length} explicitly recorded; ${checklistCounts["user-provided"]} User-Provided, ${checklistCounts.verified} Verified, ${checklistCounts["legacy-unverified"]} Legacy-Unverified, ${checklistCounts.unknown} explicitly Unknown; statuses are user-reported.`,
    `Weight-balance inputs: ${weightEntered.length} of ${REQUIRED_WEIGHT_INPUTS.length} required values entered${weightEntered.length ? ` (${weightEntered.map(([, label]) => label).join(", ")})` : ""}. Entered values are not measurements unless supported by a recorded source.`,
    `Weight source URLs: battery ${weightBalanceInputs.batteryWeightSourceUrl || "not provided"}; motor ${weightBalanceInputs.motorWeightSourceUrl || "not provided"}. User-provided URLs are not independently verified.`,
    `Range basis: ${valueWithUnit(rangeInputs.energyConsumptionKWhPerMile, "kWh/mile")} (${rangeInputs.efficiencySource || "classification not set"}; user-entered and not independently verified); source URL ${rangeInputs.efficiencySourceUrl || "not provided"}; source notes ${rangeInputs.efficiencySourceNotes || "not provided"}.`,
    `Cost-line provenance: ${costProvenance.supplierQuotes} supplier-quote lines, ${costProvenance.catalogEstimates} catalog estimates, ${costProvenance.planningEstimates} planning estimates, ${costProvenance.unset} unset lines. Quote details are user-entered and not independently verified.`,
    `Tasks: ${taskCounts.Complete ?? 0} complete, ${taskCounts["In Progress"] ?? 0} in progress, ${taskCounts.Blocked ?? 0} blocked, ${taskCounts["Not Started"] ?? 0} not started.`,
    `BOM classifications: summary ${summaryBom.Selected} Selected / ${summaryBom.Estimated} Estimated / ${summaryBom.Pending} Pending / ${summaryBom.Missing} Missing; line items ${lineBom.Selected} Selected / ${lineBom.Estimated} Estimated / ${lineBom.Pending} Pending / ${lineBom.Missing} Missing.`,
    `Procurement: ${suppliers.length} suppliers and ${quotes.length} quotes recorded; quote status is user-entered.`,
    `Critical conflict dispositions requiring attention: ${openConflicts}.`,
  ];

  const expectedRange = rangeEstimate?.scenarios?.expected?.rangeMiles;
  const expectedCost = conversionCostEstimate?.scenarios?.expected;
  const manualStatus = (estimate) => (estimate?.status === "calculated" ? "Calculated estimate" : estimate?.status === "invalid" ? "Not calculated: inputs invalid" : "Not calculated: inputs incomplete");
  const estimatedOutputs = [
    `Compatibility: ${compatibilityAssessment?.label || "Not assessed"}; rule-based screening only, not engineering approval or fitment validation.`,
    `Range: ${manualStatus(rangeEstimate)}; expected ${isEntered(expectedRange) ? `${expectedRange} miles` : "not available"}; scenario outputs are derived from the entered/source-classified consumption basis.`,
    `Cost: ${conversionCostEstimate?.status === "invalid" ? "Not calculated: inputs invalid" : expectedCost?.complete ? `Expected scenario ${valueWithUnit(expectedCost.total, "USD")}` : `Incomplete; priced subtotal ${valueWithUnit(expectedCost?.knownSubtotal, "USD")}`}; totals combine line estimates and any explicitly classified supplier quotes.`,
    `Weight balance: ${manualStatus(weightBalanceEstimate)}; axle loads and vehicle total are calculated from entered masses and positions.`,
  ];
  if (readinessConfidence || projectHealth) {
    estimatedOutputs.push(
      `Readiness: ${valueWithUnit(readinessConfidence?.readinessScore, "%")}; Engineering confidence: ${valueWithUnit(readinessConfidence?.engineeringConfidence, "%")}; coverage: ${valueWithUnit(readinessConfidence?.coverage?.percentage, "%")}; risk: ${valueWithUnit(projectHealth?.risk, "%")} (${projectHealth?.riskLevel || "not available"}). Health values are derived heuristics, not calibrated engineering limits.`,
    );
  }

  const stillNeeded = unique([
    ...(!vehicle ? ["Select a vehicle."] : []),
    ...(!battery ? ["Select a battery configuration."] : []),
    ...(!motor ? ["Select a motor configuration."] : []),
    ...(rangeEstimate?.errors ?? []),
    ...(weightBalanceEstimate?.status === "incomplete" ? weightBalanceEstimate.missing ?? [] : []),
    ...(weightBalanceEstimate?.status === "invalid" ? weightBalanceEstimate.errors ?? [] : []),
    ...(conversionCostEstimate?.missing ?? []).map((item) => `Cost: ${item}`),
    ...(conversionCostEstimate?.errors ?? []).map((item) => `Cost issue: ${item}`),
    ...(traceability?.missingEvidence ?? []).slice(0, 5).map((item) => `Evidence: ${item.label}`),
    ...(traceability?.missingEvidence?.length > 5 ? [`${traceability.missingEvidence.length - 5} additional evidence requirements missing.`] : []),
    ...(tasks.filter((task) => task.required && task.status !== "Complete").length
      ? [`${tasks.filter((task) => task.required && task.status !== "Complete").length} required tasks remain incomplete.`]
      : []),
    ...(blockers.length ? [`${blockers.length} project blockers are open.`] : []),
  ]);

  return { manualInputs, estimatedOutputs, stillNeeded };
};