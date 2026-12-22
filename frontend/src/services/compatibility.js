const NOT_ASSESSED = [
  "Vehicle structural integrity, crashworthiness, and mounting strength",
  "Suspension, braking, tire, and dynamic-load capacity",
  "High-voltage isolation, protection, and regulatory compliance",
  "Live vehicle-network behavior or ECU command compatibility",
];

const BASE_NEXT_STEPS = [
  "Confirm the donor vehicle year, trim, drivetrain, and measured condition.",
  "Measure the battery installation envelope, clearances, service access, and component mounting locations.",
  "Collect sourced component dimensions, complete-pack mass, motor/inverter mass, and original drivetrain mass.",
  "Obtain axle ratings and vehicle electrical/network documentation; unknown ratings are not assumed acceptable.",
  "Have qualified engineers review structural mounting and high-voltage integration before purchase or fabrication.",
];

export const COMPATIBILITY_CLASSIFICATIONS = Object.freeze({
  CANDIDATE: "preliminary-candidate",
  ENGINEERING: "requires-additional-engineering",
  NOT_RECOMMENDED: "not-currently-recommended",
});

export const DEFAULT_COMPATIBILITY_ENGINEERING_INPUTS = Object.freeze({
  structuralReview: "not-reviewed",
  highVoltageReview: "not-reviewed",
  networkReview: "not-reviewed",
  qualifiedReviewer: "",
  reviewNotes: "",
  inverterDatasheetUrl: "",
  inverterDocumentRevision: "",
});

const CLASSIFICATION_LABELS = {
  [COMPATIBILITY_CLASSIFICATIONS.CANDIDATE]: "Preliminary candidate",
  [COMPATIBILITY_CLASSIFICATIONS.ENGINEERING]: "Requires additional engineering",
  [COMPATIBILITY_CLASSIFICATIONS.NOT_RECOMMENDED]: "Not currently recommended",
};

const SUPPORTED_REVIEW_STATUSES = new Set(["not-reviewed", "engineer-reviewed", "concern"]);

export const getProjectWorkflowStatus = (assessment, manualStatus = "") => {
  if (manualStatus) return manualStatus;
  return assessment.status === "incomplete" ? "Incomplete" : "Draft - Needs Review";
};

const parseNumber = (value) => {
  if (value === "" || value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const checkPackEnvelope = (battery, envelope, packagingInputs = {}) => {
  if (packagingInputs?.enclosureLayout === "split-multi-zone") {
    const zones = Array.isArray(packagingInputs.installationZones) ? packagingInputs.installationZones : [];
    const zoneVolumeL = zones.reduce((sum, z) => {
      const l = parseNumber(z?.lengthMm), w = parseNumber(z?.widthMm), h = parseNumber(z?.heightMm);
      return sum + (l > 0 && w > 0 && h > 0 ? (l * w * h) / 1e6 : 0);
    }, 0);
    const pack = battery?.dimensions || {};
    const pl = parseNumber(pack.lengthMm), pw = parseNumber(pack.widthMm), ph = parseNumber(pack.heightMm);
    const packVolumeL = pl > 0 && pw > 0 && ph > 0 ? (pl * pw * ph) / 1e6 : null;
    const effectiveVolumeL = zoneVolumeL * 0.85;
    if (zoneVolumeL <= 0) {
      return {
        status: "unknown",
        explanation: "Multi-zone split enclosure selected, but zone dimensions are missing.",
      };
    }
    if (packVolumeL !== null && packVolumeL > effectiveVolumeL) {
      return {
        status: "exceeds-envelope",
        explanation: `Battery pack volume (${packVolumeL.toFixed(1)} L) exceeds net multi-zone split enclosure volume (${effectiveVolumeL.toFixed(1)} L across ${zones.length} zones at 85% packing efficiency).`,
      };
    }
    return {
      status: "fits-split-envelope",
      explanation: `Multi-zone split enclosure (${zones.length} zones, ${effectiveVolumeL.toFixed(1)} L net usable volume) accommodates the pack; custom sub-enclosures, HV interconnects, and crash-zone mounting require engineering review.`,
    };
  }
  const pack = battery?.dimensions || {};
  const available = envelope || {};
  const values = ["lengthMm", "widthMm", "heightMm"];
  const missing = values.filter((key) => !Number.isFinite(parseNumber(pack[key]))
    || parseNumber(pack[key]) <= 0
    || !Number.isFinite(parseNumber(available[key]))
    || parseNumber(available[key]) <= 0);
  if (missing.length) {
    return {
      status: "unknown",
      explanation: `Battery packaging fit is unknown; missing pack and/or measured vehicle envelope values for ${missing.join(", ")}.`,
    };
  }
  const packDimensions = values.map((key) => parseNumber(pack[key]));
  const envelopeDimensions = values.map((key) => parseNumber(available[key]));
  const orientations = [
    [0, 1, 2],
    [0, 2, 1],
    [1, 0, 2],
    [1, 2, 0],
    [2, 0, 1],
    [2, 1, 0],
  ];
  const fits = orientations.some(([lengthAxis, widthAxis, heightAxis]) =>
    packDimensions[lengthAxis] <= envelopeDimensions[0]
      && packDimensions[widthAxis] <= envelopeDimensions[1]
      && packDimensions[heightAxis] <= envelopeDimensions[2]);
  return fits
    ? { status: "fits-envelope", explanation: "Entered pack dimensions fit the measured rectangular envelope in at least one orientation; clearances and mounting are not established." }
    : { status: "exceeds-envelope", explanation: "Entered battery dimensions exceed the measured rectangular envelope in every orientation." };
};

const getLegacyRuleFindings = (vehicle, battery, motor) => {
  const findings = [];
  const basis = [];
  const vehicleType = String(vehicle.vehicleType || "").toLowerCase();
  const drivetrain = String(vehicle.drivetrain || vehicle.driveType || "").toUpperCase();
  const batteryCapacity = Number(battery.capacity);
  const motorPower = Number(motor.power);
  const supportedVehicleTypes = ["van", "suv", "sedan"];
  const supportedDrivetrains = ["AWD", "4WD", "FWD", "RWD"];

  if (!Number.isFinite(batteryCapacity) || batteryCapacity <= 0) {
    findings.push("Battery capacity must be a positive number of kWh before capacity screening can be applied.");
  } else if (supportedVehicleTypes.includes(vehicleType)) {
    const reference = vehicleType === "van" ? 120 : vehicleType === "suv" ? 95 : 75;
    basis.push(`Battery capacity rule-of-thumb reference: ${reference} kWh for ${vehicleType} vehicles; not a fitment limit.`);
    if (batteryCapacity > reference + 20 || batteryCapacity < reference - 20) {
      findings.push(`Review the ${batteryCapacity} kWh pack against the ${reference} kWh ${vehicleType} project reference; this is not a packaging or fitment determination.`);
    }
  } else {
    findings.push(`No battery-capacity rule is defined for vehicle type "${vehicle.vehicleType || "not provided"}"; confirm range and duty-cycle requirements directly.`);
  }

  if (!Number.isFinite(motorPower) || motorPower <= 0) {
    findings.push("Motor power must be a positive number of kW before power screening can be applied.");
  } else if (supportedDrivetrains.includes(drivetrain)) {
    const reference = drivetrain === "AWD" || drivetrain === "4WD" ? 250 : 180;
    basis.push(`Motor power rule-of-thumb reference: ${reference} kW for ${drivetrain}; not a validated vehicle limit.`);
    if (motorPower < reference - 30 || motorPower > reference + 50) {
      findings.push(`Review the ${motorPower} kW motor against measured vehicle requirements and drivetrain, gearing, thermal, and mass constraints.`);
    }
  } else {
    findings.push(`No motor-power rule is defined for drivetrain "${vehicle.drivetrain || vehicle.driveType || "not provided"}"; compare the motor with measured vehicle requirements.`);
  }
  return { findings, basis };
};

const getAdditionalComponent = (inputs, name) => (Array.isArray(inputs?.additionalComponents)
  ? inputs.additionalComponents.find((component) => String(component?.name || "").toLowerCase().includes(name))
  : null);

const getVehicleSpecificationFindings = (vehicle) => {
  const findings = [];
  for (const [field, label] of [
    ["curbWeightLbs", "Vehicle curb weight"],
    ["lengthIn", "Vehicle length"],
    ["widthIn", "Vehicle width"],
    ["heightIn", "Vehicle height"],
    ["wheelbaseIn", "Vehicle wheelbase"],
    ["frontAxleRatingLbs", "Front axle rating"],
    ["rearAxleRatingLbs", "Rear axle rating"],
    ["gvwrLbs", "GVWR"],
  ]) {
    if (!Number.isFinite(parseNumber(vehicle?.[field]))) findings.push(`${label} is not available in the vehicle record.`);
  }
  return findings;
};

export const getCompatibilityAssessment = (
  vehicle,
  battery,
  motor,
  {
    weightBalanceInputs = {},
    weightBalanceEstimate = null,
    packagingInputs = {},
    engineeringInputs = DEFAULT_COMPATIBILITY_ENGINEERING_INPUTS,
  } = {},
) => {
  const disclaimer = "Investigation-priority screening only. No classification is engineering certification, fitment approval, or a determination of safety, roadworthiness, or regulatory compliance. Qualified engineering review is required for structural and high-voltage integration.";
  const findings = [];
  const basis = [];
  const hardConflicts = [];
  const missingEvidence = [];
  const engineering = { ...DEFAULT_COMPATIBILITY_ENGINEERING_INPUTS, ...engineeringInputs };

  if (!vehicle || !battery || !motor) {
    findings.push("Select a vehicle, battery, and motor to run vehicle-specific screening.");
    missingEvidence.push("Vehicle, battery, or motor selection is incomplete.");
    return {
      status: "incomplete",
      classification: COMPATIBILITY_CLASSIFICATIONS.ENGINEERING,
      label: CLASSIFICATION_LABELS[COMPATIBILITY_CLASSIFICATIONS.ENGINEERING],
      explanation: "The configuration is incomplete, so vehicle-specific feasibility cannot be screened.",
      disclaimer,
      findings,
      basis,
      missingEvidence,
      hardConflicts,
      notAssessed: NOT_ASSESSED,
      nextSteps: BASE_NEXT_STEPS,
    };
  }

  const envelope = checkPackEnvelope(battery, packagingInputs.availablePackEnvelope, packagingInputs);
  basis.push(envelope.explanation);
  if (envelope.status === "unknown") missingEvidence.push(envelope.explanation);
  if (envelope.status === "exceeds-envelope") hardConflicts.push(envelope.explanation);

  const batteryMass = parseNumber(battery.weightLb) ?? parseNumber(weightBalanceInputs.batteryWeightLb);
  const batteryBudget = parseNumber(packagingInputs.batteryWeightBudgetLb);
  if (batteryMass === null || batteryMass <= 0) {
    missingEvidence.push("Battery pack weight is unknown.");
  } else if (batteryBudget === null || batteryBudget <= 0) {
    missingEvidence.push("Vehicle-specific allowable battery mass budget is unknown.");
  } else if (batteryMass > batteryBudget) {
    hardConflicts.push(`Battery pack weight (${batteryMass} lb) exceeds the entered battery mass budget (${batteryBudget} lb).`);
  } else {
    basis.push(`Entered battery pack mass (${batteryMass} lb) is within the user-entered mass budget (${batteryBudget} lb); neither value is independently verified.`);
  }

  const removedMass = parseNumber(weightBalanceInputs.removedDrivetrainWeightLb);
  const motorMass = parseNumber(weightBalanceInputs.motorWeightLb);
  const inverter = getAdditionalComponent(weightBalanceInputs, "inverter");
  if (removedMass === null
      || (removedMass > 0 && parseNumber(weightBalanceInputs.removedDrivetrainPositionIn) === null)) {
    missingEvidence.push("Original drivetrain mass and its removal location are not fully documented.");
  }
  if (motorMass === null || parseNumber(weightBalanceInputs.motorPositionIn) === null) {
    missingEvidence.push("Motor mass and mounting location are not fully documented.");
  }
  if (!inverter || parseNumber(inverter.weightLb) === null || parseNumber(inverter.positionIn) === null) {
    missingEvidence.push("Inverter mass and mounting location are not documented as an additional component.");
  }
  if (!vehicle.batteryLocation && !Number.isFinite(parseNumber(weightBalanceInputs.batteryPositionIn))) {
    missingEvidence.push("Battery mounting location is not documented.");
  }

  const vehicleSpecFindings = getVehicleSpecificationFindings(vehicle);
  missingEvidence.push(...vehicleSpecFindings);
  if (weightBalanceEstimate?.status === "calculated") {
    if (!weightBalanceEstimate.axleRatings?.front || !weightBalanceEstimate.axleRatings?.rear) {
      missingEvidence.push("One or both front/rear axle ratings are unknown.");
    }
    if (!weightBalanceEstimate.grossVehicleWeightRating) missingEvidence.push("GVWR is unknown.");
    for (const [label, rating] of [
      ["Front axle", weightBalanceEstimate.axleRatings?.front],
      ["Rear axle", weightBalanceEstimate.axleRatings?.rear],
      ["GVWR", weightBalanceEstimate.grossVehicleWeightRating],
    ]) {
      if (rating?.exceedsRating) {
        hardConflicts.push(`Estimated ${label.toLowerCase()} load exceeds the entered rating; the static estimate requires engineering review.`);
      }
    }
  } else {
    missingEvidence.push("Front/rear axle-load estimate is unavailable; complete measured weight-balance inputs.");
    if (parseNumber(weightBalanceInputs.frontAxleRatingLb) === null) missingEvidence.push("Front axle rating is unknown.");
    if (parseNumber(weightBalanceInputs.rearAxleRatingLb) === null) missingEvidence.push("Rear axle rating is unknown.");
    if (parseNumber(weightBalanceInputs.grossVehicleWeightRatingLb) === null) missingEvidence.push("GVWR is unknown.");
  }

  for (const [key, label] of [
    ["structuralReview", "Structural and suspension review"],
    ["highVoltageReview", "High-voltage architecture review"],
    ["networkReview", "Vehicle network and ECU integration review"],
  ]) {
    const status = SUPPORTED_REVIEW_STATUSES.has(engineering[key]) ? engineering[key] : "not-reviewed";
    if (status !== "engineer-reviewed") {
      missingEvidence.push(`${label} by a qualified engineer is ${status === "concern" ? "flagged for further work" : "not documented"}.`);
    }
    basis.push(`${label}: ${status}.`);
  }
  if (String(engineering.qualifiedReviewer || "").trim()) {
    basis.push(`Qualified reviewer recorded by user: ${engineering.qualifiedReviewer.trim()}.`);
  }
  if (String(engineering.reviewNotes || "").trim()) {
    basis.push(`User-entered engineering review notes: ${engineering.reviewNotes.trim()}`);
  }
  if (!String(engineering.qualifiedReviewer || "").trim()) {
    missingEvidence.push("Qualified engineering reviewer identity is not recorded.");
  }
  if (!String(engineering.reviewNotes || "").trim()) {
    missingEvidence.push("Engineering review notes and supporting basis are not recorded.");
  }

  const legacy = getLegacyRuleFindings(vehicle, battery, motor);
  findings.push(...legacy.findings, ...missingEvidence, ...hardConflicts);
  basis.push(...legacy.basis);
  basis.push("Vehicle exterior dimensions are catalog context only and are not treated as usable battery-packaging volume.");
  basis.push("Entered specifications, review statuses, measurements, and engineering notes are user-provided and not independently verified.");

  const classification = hardConflicts.length
    ? COMPATIBILITY_CLASSIFICATIONS.NOT_RECOMMENDED
    : missingEvidence.length || legacy.findings.length
      ? COMPATIBILITY_CLASSIFICATIONS.ENGINEERING
      : COMPATIBILITY_CLASSIFICATIONS.CANDIDATE;
  const explanation = classification === COMPATIBILITY_CLASSIFICATIONS.NOT_RECOMMENDED
    ? "At least one entered physical or load constraint conflicts with this configuration. Do not advance it without resolving the conflict and obtaining qualified engineering review."
    : classification === COMPATIBILITY_CLASSIFICATIONS.ENGINEERING
      ? `Further engineering is required because ${missingEvidence.length
        ? `${missingEvidence.length} required evidence item(s) are missing or unresolved`
        : "rule-of-thumb checks identified items needing review"}. This is not a rejection or an approval.`
      : "The entered screening evidence shows no identified packaging or static-load conflict and the required review inputs are recorded. This is only a preliminary candidate for further investigation; it is not an approval to build or operate.";

  if (findings.length === 0) {
    findings.push("No missing evidence or conflicts were identified by these limited checks; qualified engineering review remains required.");
  }
  return {
    status: "preliminary",
    classification,
    label: CLASSIFICATION_LABELS[classification],
    explanation,
    disclaimer,
    findings: [...new Set(findings)],
    basis,
    missingEvidence: [...new Set(missingEvidence)],
    hardConflicts: [...new Set(hardConflicts)],
    notAssessed: NOT_ASSESSED,
    nextSteps: BASE_NEXT_STEPS,
  };
};
