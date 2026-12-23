import { BATTERY_INSTALLATION_PRESETS } from "./weightBalance.js";
import { COST_CATEGORIES as COST_CATEGORIES_FOR_REPORT } from "./conversionCostCalculator.js";
import { getConversionInputProvenance } from "./conversionInputProvenance.js";
import { getProcurementSummary, getSupplierOnboardingSummary, normalizeQuotes, normalizeSuppliers } from "./procurement.js";
import { analyzeEvidenceGaps, getRequirementTemplate, isQx60Vehicle } from "./engineeringTraceability.js";
import {
  PROJECT_HEALTH_CALIBRATION_STATUS,
  PROJECT_HEALTH_METHODOLOGY_VERSION,
} from "./projectHealthPolicy.js";
import {
  BUILD_READINESS_STAGES,
  CONVERSION_TASK_CATEGORIES,
  createProjectBom,
  DEFAULT_BUILD_READINESS_STATUS,
  getConversionEvidenceActions,
  getConversionTaskSummary,
  getTraceabilitySummary,
  normalizeProjectBom,
  normalizeProjectBomLines,
  getProjectBomSummary,
  normalizeConversionTasks,
} from "./conversionPackagePlanning.js";

const WEIGHT_BALANCE_FIELDS = [
  ["vehicleWeightLb", "Baseline curb weight"],
  ["frontAxleWeightLb", "Baseline front axle scale weight"],
  ["frontAxleRatingLb", "Front axle rating"],
  ["rearAxleRatingLb", "Rear axle rating"],
  ["grossVehicleWeightRatingLb", "Gross vehicle weight rating (GVWR)"],
  ["wheelbaseIn", "Wheelbase"],
  ["removedDrivetrainWeightLb", "Removed drivetrain weight"],
  ["removedDrivetrainPositionIn", "Removed drivetrain position from front axle"],
  ["batteryWeightLb", "Battery weight"],
  ["batteryPositionIn", "Battery position from front axle"],
  ["motorWeightLb", "Motor weight"],
  ["motorPositionIn", "Motor position from front axle"],
  ["occupantsCargoWeightLb", "Occupants and cargo weight"],
  ["occupantsCargoPositionIn", "Occupants and cargo position from front axle"],
];

const RANGE_INPUT_FIELDS = [
  ["vehicleWeightLb", "Configured vehicle weight excluding battery", "lb"],
  ["batteryWeightLb", "Range-calculator battery weight", "lb"],
  ["referenceVehicleWeightLb", "Reference weight for baseline consumption", "lb"],
  ["rollingResistanceSharePercent", "Rolling resistance share of baseline energy", "%"],
  ["rollingResistanceAdjustmentPercent", "Rolling-resistance energy change", "%"],
  ["aerodynamicEnergySharePercent", "Aerodynamic share of baseline energy", "%"],
  ["aerodynamicAdjustmentPercent", "Aerodynamic energy change", "%"],
  ["drivetrainEnergySharePercent", "Drivetrain share of baseline energy", "%"],
  ["referenceMotorEfficiencyPercent", "Reference motor efficiency", "%"],
  ["motorEfficiencyPercent", "Configured motor efficiency", "%"],
  ["referenceInverterEfficiencyPercent", "Reference inverter efficiency", "%"],
  ["inverterEfficiencyPercent", "Configured inverter efficiency", "%"],
  ["hvacAccessoryKWhPerMile", "HVAC/accessory energy", "kWh/mile"],
  ["temperatureAdjustmentPercent", "Temperature-related consumption change", "%"],
  ["conservativeConsumptionIncreasePercent", "Conservative consumption increase", "%"],
  ["optimisticConsumptionDecreasePercent", "Optimistic consumption decrease", "%"],
];

const valueWithUnit = (value, unit) => value === "" || value === null || value === undefined
  ? "Not entered"
  : `${value} ${unit}`;

const getSourceLine = (inputs, field, label) => {
  const sourceUrl = String(inputs?.[field] || "").trim();
  if (!sourceUrl) return `${label} source URL: Not provided`;
  try {
    if (new URL(sourceUrl).protocol === "https:") {
      return `${label} source URL (user-provided; not independently verified): ${sourceUrl}`;
    }
  } catch {
    return `${label} source URL (invalid; not used as verification): ${sourceUrl}`;
  }
  return `${label} source URL (HTTPS required; not used as verification): ${sourceUrl}`;
};

const money = (value) => value === null || value === undefined
  ? "Not available (not entered)"
  : `$${Number(value).toLocaleString()}`;

export const getConversionReportSections = ({
  projectName,
  projectStatus,
  buildReadinessStatus = DEFAULT_BUILD_READINESS_STATUS,
  conversionTasks,
  projectBom,
  projectBomLines,
  suppliers = [],
  quotes = [],
  engineeringTraceabilityRecords = [],
  readiness,
  blockers = [],
  projectId,
  projectRevision,
  revisionId,
  selectedVehicle,
  selectedBattery,
  selectedMotor,
  estimatedRange,
  batteryRangeEstimate,
  rangeEstimate,
  rangeInputs,
  performanceTargets,
  conversionCostInputs,
  conversionCostEstimate,
  estimatedCost,
  assessment,
  weightBalanceInputs,
  weightBalanceEstimate,
  bom,
  engineeringCompletionEntries = {},
  inputProvenance = null,
}) => {
  const additionalComponents = Array.isArray(weightBalanceInputs?.additionalComponents)
    ? weightBalanceInputs.additionalComponents
    : [];
  const qx60 = isQx60Vehicle(selectedVehicle);
  const traceability = qx60
    ? analyzeEvidenceGaps(getRequirementTemplate(), engineeringTraceabilityRecords)
    : null;
  const traceabilitySummary = getTraceabilitySummary(traceability);
  const evidenceActions = getConversionEvidenceActions(traceability);
  const normalizedTasks = normalizeConversionTasks(conversionTasks);
  const taskSummary = getConversionTaskSummary(normalizedTasks);
  const stage = BUILD_READINESS_STAGES.includes(buildReadinessStatus)
    ? buildReadinessStatus
    : DEFAULT_BUILD_READINESS_STATUS;
  const structuredBom = normalizeProjectBom(projectBom, createProjectBom({
    vehicle: selectedVehicle,
    battery: selectedBattery,
    motor: selectedMotor,
  }));
  const lineBom = normalizeProjectBomLines(projectBomLines);
  const lineBomSummary = getProjectBomSummary(lineBom);
  const procurementSummary = getProcurementSummary({ suppliers, quotes, bomLines: lineBom });
  const supplierOnboardingSummary = getSupplierOnboardingSummary(suppliers);
  const supplierLookup = new Map(normalizeSuppliers(suppliers).map((supplier) => [supplier.id, supplier]));
  const normalizedQuotes = normalizeQuotes(quotes);
  const conversionInputs = inputProvenance || getConversionInputProvenance({
    vehicle: selectedVehicle,
    battery: selectedBattery,
    motor: selectedMotor,
    engineeringTraceabilityRecords,
    traceability,
    completionEntries: engineeringCompletionEntries,
    weightBalanceInputs,
    weightBalanceEstimate,
    rangeInputs,
    rangeEstimate,
    conversionCostInputs,
    conversionCostEstimate,
    compatibilityAssessment: assessment,
    tasks: normalizedTasks,
    projectBom: structuredBom,
    projectBomLines: lineBom,
    suppliers,
    quotes: normalizedQuotes,
    blockers,
  });
  const sections = [
    {
      title: "Build Summary",
      lines: [
        `Project: ${projectName || "Unnamed build"}`,
        `Project ID: ${projectId || "Not saved yet"}.`,
        `Configuration revision: ${projectRevision || "Unsaved draft"}${revisionId ? ` (${revisionId})` : ""}.`,
        projectRevision
          ? "This report reflects the current working configuration; if it differs from the saved revision, save it to record a new immutable revision."
          : "Save this project to assign a permanent project ID and configuration revision.",
        `Workflow status: ${projectStatus || "Draft"}`,
        `Vehicle: ${selectedVehicle.year} ${selectedVehicle.make} ${selectedVehicle.model}`,
        `Battery: ${selectedBattery.name} (${selectedBattery.chemistry || "chemistry unknown"} configuration; ${selectedBattery.capacity} kWh gross)`,
        `Motor: ${selectedMotor.name} (${selectedMotor.power} kW, ${selectedMotor.torque} Nm)`,
        `Estimated range: ${Number.isFinite(estimatedRange) ? `${estimatedRange} miles` : "Not available"}`,
        `Range target window (${rangeEstimate?.targetWindow?.minMiles ?? 200}-${rangeEstimate?.targetWindow?.maxMiles ?? 300} mi): ${rangeEstimate?.targetWindow?.status || "Not evaluated"}`,
        ...(performanceTargets?.targetRangeMiles || performanceTargets?.targetZeroToSixtySec
          ? [`Build design targets (user-entered): Range ${performanceTargets?.targetRangeMiles || "not set"} mi · 0-60 mph ${performanceTargets?.targetZeroToSixtySec || "not set"} s`]
          : []),
        `Estimated conversion cost: ${estimatedCost === null || estimatedCost === undefined
          ? conversionCostEstimate?.status === "invalid"
            ? "Not available (cost inputs invalid)"
            : "Not available (required costs incomplete)"
          : money(estimatedCost)}`,
      ],
    },
    {
      title: "Estimate Assumptions",
      lines: [
        batteryRangeEstimate?.basis === "usable capacity"
          ? "Legacy range reference uses user-entered usable capacity multiplied by the legacy 3 miles per kWh efficiency assumption; it is not the primary range estimate."
          : batteryRangeEstimate?.basis === "gross-capacity proxy"
            ? "Legacy range reference temporarily uses gross capacity as a proxy for unknown usable capacity, multiplied by the legacy 3 miles per kWh assumption; it is not the primary range estimate."
            : "Legacy range reference uses battery capacity multiplied by 3 miles per kWh; it is not the primary range estimate.",
        "The itemized conversion estimate includes a complete battery-pack line, not cell-only pricing; an installed conversion-system quote is not automatically substituted.",
        "Review supplier quote scope to avoid double-counting parts or installation already included in another line item.",
        "Estimates are for early planning and are not guarantees of performance or cost.",
      ],
    },
    {
      title: "Weight-Balance Planning Inputs",
      lines: [
        `Battery installation layout: ${BATTERY_INSTALLATION_PRESETS[weightBalanceInputs?.batteryInstallationPreset]?.label || weightBalanceInputs?.batteryInstallationPreset || "1-Zone Underfloor Single Pack"}`,
        ...WEIGHT_BALANCE_FIELDS.map(([key, label]) => {
          const unit = key.endsWith("PositionIn") || key === "wheelbaseIn" ? "in" : "lb";
          return `${label}: ${valueWithUnit(weightBalanceInputs?.[key], unit)}`;
        }),
        "Additional components:",
        ...(additionalComponents.length
          ? additionalComponents.flatMap((component, index) => [
            `${index + 1}. ${component.name || "Unnamed component"} - ${component.direction || "direction not set"}, ${valueWithUnit(component.weightLb, "lb")} at ${valueWithUnit(component.positionIn, "in")}`,
            getSourceLine({ sourceUrl: component.sourceUrl }, "sourceUrl", `${component.name || `Additional component ${index + 1}`} weight`),
          ])
          : ["None entered"]),
        getSourceLine(weightBalanceInputs, "batteryWeightSourceUrl", "Battery weight"),
        getSourceLine(weightBalanceInputs, "motorWeightSourceUrl", "Motor weight"),
        weightBalanceEstimate.status === "calculated"
          ? `Estimated front axle load: ${Math.round(weightBalanceEstimate.frontAxleLoadLb)} lb (${weightBalanceEstimate.frontAxlePercent.toFixed(1)}%)`
          : `Weight-balance estimate: ${weightBalanceEstimate.status === "invalid" ? "Not calculated - inputs need correction" : "Not calculated - required inputs incomplete"}`,
        ...(weightBalanceEstimate.status === "calculated"
          ? [
            `Estimated rear axle load: ${Math.round(weightBalanceEstimate.rearAxleLoadLb)} lb (${weightBalanceEstimate.rearAxlePercent.toFixed(1)}%)`,
            `Estimated total vehicle weight: ${Math.round(weightBalanceEstimate.estimatedVehicleWeightLb)} lb`,
            ...["front", "rear"].map((axle) => {
              const label = axle === "front" ? "Front" : "Rear";
              const rating = weightBalanceEstimate.axleRatings?.[axle];
              if (!rating) return `${label} axle rating comparison: Not provided`;
              const difference = Math.round(Math.abs(rating.differenceLb));
              return `${label} axle rating comparison: ${rating.loadPercent.toFixed(1)}% of user-entered ${Math.round(rating.ratingLb)} lb rating; ${
                rating.exceedsRating
                  ? `estimated load exceeds the entered rating by ${difference} lb`
                  : `estimated load is ${difference} lb below the entered rating`
              }`;
            }),
            (() => {
              const rating = weightBalanceEstimate.grossVehicleWeightRating;
              if (!rating) return "GVWR comparison: Not provided";
              const difference = Math.round(Math.abs(rating.differenceLb));
              return `GVWR comparison: ${rating.loadPercent.toFixed(1)}% of user-entered ${Math.round(rating.ratingLb)} lb rating; ${
                rating.exceedsRating
                  ? `estimated weight exceeds the entered rating by ${difference} lb`
                  : `estimated weight is ${difference} lb below the entered rating`
              }`;
            })(),
          ]
          : weightBalanceEstimate.status === "invalid"
            ? weightBalanceEstimate.errors.map((error) => `Input issue: ${error}`)
            : [`Missing inputs: ${weightBalanceEstimate.missing.join(", ")}`]),
        "Calculation assumes level ground and includes only the entered removed drivetrain, battery, motor, occupants/cargo, and additional component masses. Other unlisted parts, suspension, and dynamic loading are excluded. Axle and GVWR comparisons use user-entered values that are not verified; they are not compliance determinations or safe-load determinations.",
      ],
    },
    {
      title: `Preliminary Compatibility Review: ${assessment.label}`,
      lines: [
        `Screening classification: ${assessment.label}.`,
        assessment.explanation || "Configuration evidence is incomplete; further investigation is required.",
        assessment.disclaimer,
        "No live ECU or CAN commands are generated or transmitted.",
        "Screening basis:",
        ...(assessment.basis || []).map((item) => `- ${item}`),
        "Findings:",
        ...assessment.findings.map((finding) => `- ${finding}`),
        "Conflicting entered constraints:",
        ...(assessment.hardConflicts?.length
          ? assessment.hardConflicts.map((item) => `- ${item}`)
          : ["- None identified by the limited checks."]),
        "Missing evidence:",
        ...(assessment.missingEvidence?.length
          ? assessment.missingEvidence.map((item) => `- ${item}`)
          : ["- No missing evidence identified by the limited checks."]),
        "Recommended next steps:",
        ...(assessment.nextSteps || []).map((step) => `- ${step}`),
        "Not assessed:",
        ...assessment.notAssessed.map((item) => `- ${item}`),
      ],
    },
    {
      title: "Planning Bill of Materials",
      lines: bom.map((item) => `- ${item}`),
    },
  ];

  sections.push(
    {
      title: "Manual / Selected Inputs",
      lines: conversionInputs.manualInputs,
    },
    {
      title: "Estimated / Derived Outputs",
      lines: conversionInputs.estimatedOutputs,
    },
    {
      title: "Still Needed for Calculations",
      lines: conversionInputs.stillNeeded.length
        ? conversionInputs.stillNeeded
        : ["No calculator input gaps are currently reported; readiness and verification gates may still remain open."],
    },
  );

  sections.push(
    {
      title: "Project Status",
      lines: [
        `Current stage: ${readiness?.currentStage || stage}.`,
        `Next stage: ${readiness?.nextStage || "No further stage"}.`,
      ],
    },
    {
      title: "Project Health Methodology",
      lines: [
        `Methodology version: ${PROJECT_HEALTH_METHODOLOGY_VERSION}.`,
        `Calibration status: ${PROJECT_HEALTH_CALIBRATION_STATUS}.`,
        "Interpretation: heuristic operational indicators only; not validated engineering, safety, release, or investment limits.",
        "Data readiness: no donor vehicle, completed conversion program, reviewed project revision dataset, or validated delay/rework outcome dataset is available for calibration.",
        "Template scope: QX60 is the only approved vehicle evidence template; vehicle verification remains model-level at 5/21 (23.8%).",
      ],
    },
    {
      title: "Advancement Requirements",
      lines: [
        "Requirements to advance:",
        ...(readiness?.requirementsToAdvance?.length
          ? readiness.requirementsToAdvance.map((requirement) => `- ${requirement}`)
          : ["- Project is at the final readiness stage."]),
        `Advance allowed: ${readiness?.canAdvance ? "Yes" : "No"}.`,
      ],
    },
    {
      title: "Execution Summary",
      lines: [
        `Tasks: ${taskSummary.Complete} complete, ${normalizedTasks.filter((task) => task.required && task.status !== "Complete").length} required remaining, ${taskSummary.Blocked} blocked.`,
        `BOM: ${structuredBom.filter((item) => item.classification === "Selected").length} selected, ${structuredBom.filter((item) => item.classification === "Estimated").length} estimated, ${structuredBom.filter((item) => item.classification === "Pending").length} pending, ${structuredBom.filter((item) => item.classification === "Missing").length} missing.`,
      ],
    },
    {
      title: "Task Summary",
      lines: [
        `Complete: ${taskSummary.Complete}; remaining: ${normalizedTasks.filter((task) => task.required && task.status !== "Complete").length}; blocked: ${taskSummary.Blocked}.`,
        ...["Not Started", "In Progress", "Complete", "Blocked"].map((status) => `${status}: ${taskSummary[status]}.`),
        ...normalizedTasks.map((task) => {
          const category = CONVERSION_TASK_CATEGORIES.find(({ id }) => id === task.categoryId)?.label || task.categoryId;
          const dependency = normalizedTasks.find((item) => item.id === task.dependency)?.title;
          const linkedBomItem = structuredBom.find((item) => item.id === task.linkedBomItemId)?.item;
          return `${task.title} [${category}] — ${task.status}; ${task.priority}; owner ${task.owner || "unassigned"}; due ${task.dueDate || "not set"}; depends on ${dependency || "none"}; evidence ${task.linkedEvidenceId || "not linked"}; BOM ${linkedBomItem || "not linked"}${task.required ? "; required" : "; optional"}.`;
        }),
      ],
    },
    {
      title: "BOM Summary",
      lines: structuredBom.map((item) => {
        const linkedTasks = normalizedTasks.filter((task) => task.linkedBomItemId === item.id);
        return `${item.category}: ${item.item} [${item.classification}]; associated tasks: ${linkedTasks.length ? linkedTasks.map((task) => `${task.title} (${task.status})`).join(", ") : "none"}.`;
      }),
    },
    {
      title: "Line-Item BOM",
      lines: lineBom.length
        ? [
            `Total lines: ${lineBomSummary.totalLines}; selected: ${lineBomSummary.Selected}; estimated: ${lineBomSummary.Estimated}; pending: ${lineBomSummary.Pending}; missing: ${lineBomSummary.Missing}; missing required: ${lineBomSummary.missingRequired}.`,
            `Estimated extension: $${Math.round(lineBomSummary.estimatedCost).toLocaleString("en-US")}.`,
            ...lineBom.map((item) => {
              const linkedTask = normalizedTasks.find((task) => task.id === item.linkedTaskId);
              const extension = item.unitCost == null ? "cost not set" : `${item.currency} ${(item.unitCost * item.quantity).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
              return `${item.category}: ${item.description || "Unnamed item"}; part ${item.partNumber || "not recorded"}; supplier ${item.supplier || "not recorded"}${item.supplierUrl ? ` (${item.supplierUrl})` : ""}; quantity ${item.quantity} ${item.unit}; status ${item.lineStatus}; sourcing ${item.sourcingStatus}; priority ${item.priority}; cost ${extension}; task ${linkedTask?.title || "not linked"}; evidence ${item.evidenceId || "not linked"}${item.required ? "; required" : "; optional"}${item.notes ? `; notes ${item.notes}` : ""}.`;
            }),
          ]
        : ["No line-item BOM records are available."],
    },
    {
      title: "Supplier & Quote Summary",
      lines: [
        `Suppliers: ${procurementSummary.supplierCount}; quotes: ${procurementSummary.quoteCount}; open: ${procurementSummary.openQuotes}; approved: ${procurementSummary.approvedQuotes}.`,
        `Approved quote amount: $${procurementSummary.approvedAmount.toLocaleString("en-US", { maximumFractionDigits: 2 })}.`,
        `Required BOM lines missing quotes: ${procurementSummary.missingQuotes}.`,
        `Supplier onboarding: ${supplierOnboardingSummary.Approved} approved; ${supplierOnboardingSummary["Qualification Review"]} in qualification review; ${supplierOnboardingSummary.incomplete} incomplete.`,
        ...(normalizedQuotes.length
          ? normalizedQuotes.map((quote) => {
              const supplier = supplierLookup.get(quote.supplierId);
              const bomLine = lineBom.find((item) => item.id === quote.bomLineId);
              return `${quote.quoteNumber || "Unnumbered quote"}${quote.revision ? ` Rev ${quote.revision}` : ""}: ${supplier?.name || "Supplier not selected"}; BOM ${bomLine?.description || "not selected"}; ${quote.status}; ${quote.amount == null ? "amount not entered" : `${quote.currency} ${quote.amount.toLocaleString("en-US", { maximumFractionDigits: 2 })}`}; valid until ${quote.validUntil || "not entered"}; source ${quote.sourceUrl || "not recorded"}${quote.evidenceId ? `; evidence ${quote.evidenceId}` : ""}.`;
            })
          : ["No supplier quotes have been recorded."]),
      ],
    },
    {
      title: "Verification Summary",
      lines: qx60
        ? [
            "Vehicle: Model-Level Reference Vehicle.",
            "Vehicle matrix coverage: 23.8% Verified (5/21), model-level only.",
            "Vehicle access required for further verification.",
          ]
        : ["No QX60 vehicle verification matrix is applied to this selected vehicle."],
    },
    {
      title: "Traceability Summary",
      lines: traceabilitySummary
        ? [
            `${traceabilitySummary.verified} verified; ${traceabilitySummary.documented} documented; ${traceabilitySummary.missing} missing; ${traceabilitySummary.verificationNeeded} needing verification; ${traceabilitySummary.superseded} superseded of ${traceabilitySummary.total} requirements.`,
          ]
        : ["No vehicle-specific traceability template is available."],
    },
    {
      title: "Active Blockers",
      lines: blockers.length
        ? blockers.flatMap((blocker) => [
            `${blocker.priority} — ${blocker.title} [${blocker.source}]`,
            `Reason: ${blocker.reason}`,
            `Impact: ${blocker.impact}`,
            `Required action: ${blocker.requiredAction}`,
          ])
        : [
            "Critical Missing Evidence:",
            ...(evidenceActions.criticalMissingEvidence.length
              ? evidenceActions.criticalMissingEvidence.map((item) => `- ${item.label}`)
              : ["- None recorded by the traceability template."]),
            "Verification Blockers:",
            ...(evidenceActions.verificationBlockers.length
              ? evidenceActions.verificationBlockers.map((item) => `- ${item.label}: ${item.status}`)
              : ["- None recorded by the traceability template."]),
          ],
    },
    {
      title: "Recommended Actions",
      lines: readiness?.recommendedActions?.length
        ? readiness.recommendedActions.map((item, index) => `${index + 1}. ${item.action} Reason: ${item.reason}`)
        : evidenceActions.recommendedNextEvidence.length
          ? evidenceActions.recommendedNextEvidence.map((item, index) => `${index + 1}. ${item.action}`)
          : ["No outstanding project actions."],
    },
  );

  sections.push({
    title: "Conversion Cost Estimate",
    lines: [
      `Vehicle class for labor assumptions: ${conversionCostInputs?.vehicleClass || "Not entered"}.`,
      `Battery configuration: ${selectedBattery?.chemistry || "chemistry unknown"}; ${selectedBattery?.capacity ?? "Unknown"} kWh nominal / ${selectedBattery?.usableCapacityKWh ?? "Unknown"} kWh usable.`,
      ...["low", "expected", "high"].flatMap((scenario) => {
        const result = conversionCostEstimate?.scenarios?.[scenario];
        const label = `${scenario[0].toUpperCase() + scenario.slice(1)} scenario`;
        if (!result) return [`${label}: Not calculated.`];
        return [
          `${label} total: ${conversionCostEstimate.status === "invalid"
            ? "Invalid inputs; not a reportable total"
            : result.complete ? money(result.total) : "Incomplete"}; priced subtotal ${money(result.knownSubtotal)}.`,
          ...result.lineItems.map((line) => `${label} - ${line.label}: ${money(line.cost)} (${line.pricingStatus === "supplier-quote" && scenario === "expected" ? `user-entered supplier quote${line.supplierName ? ` from ${line.supplierName}` : ""}` : "estimate / planning assumption"}).`),
        ];
      }),
      `Expected cost per usable kWh: ${conversionCostEstimate?.scenarios?.expected?.costPerUsableKWh !== null
        && conversionCostEstimate?.scenarios?.expected?.costPerUsableKWh !== undefined
        ? money(conversionCostEstimate.scenarios.expected.costPerUsableKWh)
        : "Not available (requires a complete expected total and usable battery capacity)"}.`,
      `Largest expected cost drivers among priced lines: ${conversionCostEstimate?.largestCostDrivers?.length
        ? conversionCostEstimate.largestCostDrivers.map((line) => `${line.label} ${money(line.cost)}`).join("; ")
        : "None entered"}.`,
      `Affordability investigation target: $15,000; ${conversionCostEstimate?.targetComparison?.complete
        ? `complete expected estimate is ${conversionCostEstimate.targetComparison.underTarget ? "at or below" : "above"} target by ${money(Math.abs(conversionCostEstimate.targetComparison.differenceUsd))}.`
        : `${conversionCostEstimate?.status === "invalid" ? "invalid inputs" : "incomplete total"} cannot be compared to target.`}`,
      ...(conversionCostEstimate?.missing || []).map((item) => `Missing cost: ${item}.`),
      ...(conversionCostEstimate?.errors || []).map((error) => `Cost input issue: ${error}`),
      conversionCostEstimate?.quoteDisclaimer || "Supplier quotations and their supporting information are user-entered and not independently verified.",
      ...COST_CATEGORIES_FOR_REPORT.map((category) => {
        const line = conversionCostInputs?.lineItems?.[category.id];
        if (!line || line.pricingStatus !== "supplier-quote") return null;
        return `${category.label} quote details: ${line.supplierName || "supplier not entered"}; reference ${line.quoteReference || "not entered"}; date ${line.quotedAt || "not entered"}; source ${line.sourceUrl || "not entered"}; notes ${line.notes || "none"}.`;
      }).filter(Boolean),
      "Cost estimates are preliminary and not guaranteed; do not treat an estimate or entered supplier quote as a confirmed final installed price.",
    ],
  });

  sections.push({
    title: "Improved Range Calculator",
    lines: [
      `Usable battery capacity: ${selectedBattery.usableCapacityKWh ?? "Unknown"} kWh; gross capacity is never substituted in this calculator.`,
      `Energy consumption classification: ${rangeInputs?.efficiencySource || "not entered"}.`,
      `Entered expected baseline consumption: ${rangeInputs?.energyConsumptionKWhPerMile ?? "Not entered"} kWh/mile.`,
      rangeInputs?.efficiencySourceNotes
        ? `Consumption source notes: ${rangeInputs.efficiencySourceNotes}`
        : "Consumption source notes: Not provided.",
      getSourceLine(rangeInputs, "efficiencySourceUrl", "Energy consumption"),
      "Entered range-calculator assumptions:",
      ...RANGE_INPUT_FIELDS.map(([key, label, unit]) => `${label}: ${valueWithUnit(rangeInputs?.[key], unit)}`),
      `Primary expected range: ${rangeEstimate?.scenarios?.expected?.rangeMiles ?? "Not available"} miles.`,
      ...["conservative", "expected", "optimistic"].map((scenario) => {
        const value = rangeEstimate?.scenarios?.[scenario];
        return `${scenario[0].toUpperCase() + scenario.slice(1)} scenario: ${value
          ? `${value.rangeMiles} miles at ${value.consumptionKWhPerMile.toFixed(3)} kWh/mile`
          : "Not available"}.`;
      }),
      ...(rangeEstimate?.errors || []).map((error) => `Range input issue: ${error}`),
      ...(rangeEstimate?.assumptions || []).map((assumption) => `Range assumption: ${assumption}`),
      rangeEstimate?.status === "calculated"
        ? "Range formula: usable battery energy (kWh) divided by adjusted consumption (kWh/mile). This planning estimate is not guaranteed real-world range."
        : "Enter usable battery capacity and valid consumption assumptions to calculate range. Estimates are not guaranteed real-world range.",
    ],
  });

  sections.push({
    title: "Battery Configuration",
    lines: [
      `Chemistry: ${selectedBattery.chemistry || "Unknown"}`,
      `Gross capacity: ${selectedBattery.capacity ?? "Unknown"} kWh (${selectedBattery.specificationProvenance?.grossCapacityKWh?.status || "legacy/unclassified"})`,
      `Usable capacity: ${selectedBattery.usableCapacityKWh ?? "Unknown"} kWh (${selectedBattery.specificationProvenance?.usableCapacityKWh?.status || "unknown"})`,
      `Estimated pack weight: ${selectedBattery.weightLb ?? "Unknown"} lb`,
      `Pack dimensions (L x W x H): ${selectedBattery.dimensions?.lengthMm ?? "Unknown"} x ${selectedBattery.dimensions?.widthMm ?? "Unknown"} x ${selectedBattery.dimensions?.heightMm ?? "Unknown"} mm`,
      `Nominal voltage: ${selectedBattery.voltageV ?? "Unknown"} V`,
      `Maximum discharge power: ${selectedBattery.maxDischargePowerKw ?? "Unknown"} kW`,
      `Charging: AC ${selectedBattery.charging?.acPowerKw ?? "Unknown"} kW; DC ${selectedBattery.charging?.dcPowerKw ?? "Unknown"} kW; maximum rate ${selectedBattery.charging?.maxChargeRateC ?? "Unknown"} C`,
      `Cell-only price: ${money(selectedBattery.costs?.cellPrice)}`,
      `Complete battery-pack price: ${money(selectedBattery.costs?.completePackPrice ?? selectedBattery.cost)}`,
      `Installed conversion-system price (separate): ${money(selectedBattery.costs?.installedConversionSystemPrice)}`,
      `BMS requirements: ${selectedBattery.requirements?.bms || "Unknown"}`,
      `Thermal management requirements: ${selectedBattery.requirements?.thermalManagement || "Unknown"}`,
      `Supplier: ${selectedBattery.supplier?.name || "Unknown"}${selectedBattery.supplier?.url ? ` (${selectedBattery.supplier.url}; user-provided)` : ""}`,
      `Warranty: ${selectedBattery.warranty?.years ?? "Unknown"} years / ${selectedBattery.warranty?.miles ?? "Unknown"} miles`,
      `Warranty assumptions: ${selectedBattery.warranty?.assumptions || "Not provided"}`,
      "Battery specifications and supplier details are planning inputs; verify against pack- and supplier-specific documentation.",
    ],
  });

  return sections;
};

export const renderConversionReport = (doc, sections) => {
  const marginX = 16;
  const contentWidth = 178;
  const bottomMargin = 18;
  const lineHeight = 5.5;
  const pageHeight = doc.internal.pageSize.getHeight();
  let y = 18;

  const sanitizePdfText = (value) => String(value ?? "")
    .replace(/[\u2014\u2013]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u00B7/g, "|")
    .replace(/\u2022/g, "-")
    .replace(/[^\x09\x0A\x0D\x20-\x7E]/g, " ");

  const ensureSpace = (height) => {
    if (y + height > pageHeight - bottomMargin) {
      doc.addPage();
      y = 18;
    }
  };

  const writeParagraph = (text, fontSize, indent = 0, isHeading = false) => {
    const clean = sanitizePdfText(text);
    if (!clean.trim()) return;
    doc.setFontSize(fontSize);
    if (doc.setFont) doc.setFont("helvetica", isHeading ? "bold" : "normal");
    if (doc.setTextColor) doc.setTextColor(isHeading ? 15 : 30, isHeading ? 23 : 41, isHeading ? 42 : 59);
    const wrapped = doc.splitTextToSize(clean, Math.max(40, contentWidth - indent));
    for (let i = 0; i < wrapped.length; i += 1) {
      ensureSpace(lineHeight);
      doc.text(String(wrapped[i]), marginX + indent, y);
      y += lineHeight;
    }
  };

  writeParagraph("CEVOS Conversion Report", 18, 0, true);
  y += 3;
  for (const section of sections) {
    ensureSpace(lineHeight * 3);
    if (doc.setDrawColor && doc.line) {
      doc.setDrawColor(203, 213, 225);
      doc.line(marginX, y - 2, marginX + contentWidth, y - 2);
    }
    writeParagraph(section.title, 13, 0, true);
    y += 1;
    for (const line of section.lines) {
      writeParagraph(line, 9.5, line.startsWith("- ") ? 4 : 0, false);
    }
    y += 4;
  }

  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    doc.setFontSize(8.5);
    if (doc.setTextColor) doc.setTextColor(100, 116, 139);
    doc.text(`CEVOS planning report - page ${page} of ${totalPages}`, marginX, pageHeight - 10);
  }
};
