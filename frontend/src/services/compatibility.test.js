import assert from "node:assert/strict";
import test from "node:test";
import {
  COMPATIBILITY_CLASSIFICATIONS,
  DEFAULT_COMPATIBILITY_ENGINEERING_INPUTS,
  getCompatibilityAssessment,
  getProjectWorkflowStatus,
} from "./compatibility.js";

const vehicle = {
  vehicleType: "SUV",
  drivetrain: "AWD",
  suitabilityScore: 92,
};

const battery = {
  capacity: 95,
};

const motor = {
  power: 250,
};

test("returns incomplete status when a required selection is missing", () => {
  const assessment = getCompatibilityAssessment(vehicle, battery, null);

  assert.equal(assessment.status, "incomplete");
  assert.equal(assessment.classification, COMPATIBILITY_CLASSIFICATIONS.ENGINEERING);
  assert.equal(assessment.label, "Requires additional engineering");
  assert.ok(assessment.findings.includes(
    "Select a vehicle, battery, and motor to run vehicle-specific screening."
  ));
  assert.match(assessment.explanation, /configuration is incomplete/i);
  assert.ok(assessment.notAssessed.includes("Vehicle structural integrity, crashworthiness, and mounting strength"));
  assert.ok(assessment.nextSteps.some((step) => /qualified engineers review structural mounting/i.test(step)));
  assert.match(assessment.disclaimer, /No classification is engineering certification/i);
  assert.equal("score" in assessment, false);
  assert.equal("score" in getCompatibilityAssessment(vehicle, battery, motor), false);
});

test("returns existing heuristic warnings as preliminary findings", () => {
  const undersizedBattery = { capacity: 50 };
  const underpoweredMotor = { power: 100 };
  const assessment = getCompatibilityAssessment(vehicle, undersizedBattery, underpoweredMotor);

  assert.equal(assessment.status, "preliminary");
  assert.equal(assessment.classification, COMPATIBILITY_CLASSIFICATIONS.ENGINEERING);
  assert.equal(assessment.label, "Requires additional engineering");
  assert.ok(assessment.findings.some((finding) => /against the 95 kWh suv project reference/.test(finding)));
  assert.ok(assessment.findings.some((finding) => /against measured vehicle requirements/.test(finding)));
  assert.ok(assessment.basis.some((item) => /not a fitment limit/.test(item)));
  assert.ok(assessment.nextSteps.length > 0);
  assert.match(assessment.disclaimer, /roadworthiness/i);
  assert.equal("score" in assessment, false);
});

test("does not imply validation when no heuristic warning is triggered", () => {
  const assessment = getCompatibilityAssessment(vehicle, battery, motor);

  assert.equal(assessment.status, "preliminary");
  assert.equal(assessment.label, "Requires additional engineering");
  assert.ok(assessment.missingEvidence.some((item) => /battery packaging fit is unknown/i.test(item)));
  assert.ok(assessment.missingEvidence.some((item) => /axle rating is unknown/i.test(item)));
  assert.match(assessment.disclaimer, /qualified engineering review is required/i);
  assert.equal(getProjectWorkflowStatus(assessment), "Draft - Needs Review");
  assert.equal(getProjectWorkflowStatus(assessment, "Ready for Review"), "Ready for Review");
});

test("unknown vehicle types do not receive a fallback battery sizing rule", () => {
  const assessment = getCompatibilityAssessment(
    { vehicleType: "Coupe", drivetrain: "RWD" },
    battery,
    motor,
  );

  assert.ok(assessment.findings.some((finding) => /No battery-capacity rule/.test(finding)));
  assert.ok(assessment.basis.some((item) => /Motor power rule-of-thumb reference/.test(item)));
});

test("invalid specification values are called out instead of receiving fallback scores", () => {
  const assessment = getCompatibilityAssessment(vehicle, { capacity: 0 }, { power: NaN });

  assert.ok(assessment.findings.some((finding) => /positive number of kWh/.test(finding)));
  assert.ok(assessment.findings.some((finding) => /positive number of kW/.test(finding)));
  assert.ok(assessment.findings.some((item) => /positive number/.test(item)));
});

test("incomplete assessments remain incomplete unless manually overridden", () => {
  const assessment = getCompatibilityAssessment(vehicle, null, motor);

  assert.equal(getProjectWorkflowStatus(assessment), "Incomplete");
  assert.equal(getProjectWorkflowStatus(assessment, "Draft"), "Draft");
});

const qualifiedEngineeringInputs = {
  structuralReview: "engineer-reviewed",
  highVoltageReview: "engineer-reviewed",
  networkReview: "engineer-reviewed",
  qualifiedReviewer: "Qualified Reviewer",
  reviewNotes: "Review records reference documents and measured installation data.",
};

const candidateVehicle = {
  year: 2020,
  make: "Example",
  model: "Sedan",
  vehicleType: "sedan",
  drivetrain: "RWD",
  curbWeightLbs: 3800,
  lengthIn: 190,
  widthIn: 72,
  heightIn: 56,
  wheelbaseIn: 110,
  frontAxleRatingLbs: 2200,
  rearAxleRatingLbs: 2400,
  gvwrLbs: 4500,
  batteryLocation: "Measured rear-floor enclosure",
};

const candidateBattery = {
  capacity: 75,
  weightLb: 500,
  dimensions: { lengthMm: 900, widthMm: 700, heightMm: 300 },
};

const candidateWeightInputs = {
  vehicleWeightLb: "3800",
  frontAxleWeightLb: "2000",
  frontAxleRatingLb: "2200",
  rearAxleRatingLb: "2400",
  grossVehicleWeightRatingLb: "4500",
  wheelbaseIn: "110",
  removedDrivetrainWeightLb: "500",
  removedDrivetrainPositionIn: "20",
  batteryWeightLb: "500",
  batteryPositionIn: "70",
  motorWeightLb: "200",
  motorPositionIn: "20",
  additionalComponents: [
    { name: "Inverter", direction: "added", weightLb: "80", positionIn: "25" },
  ],
};

const candidateWeightEstimate = {
  status: "calculated",
  axleRatings: {
    front: { exceedsRating: false },
    rear: { exceedsRating: false },
  },
  grossVehicleWeightRating: { exceedsRating: false },
};

const assessPackaging = (packDimensions, envelopeDimensions) => getCompatibilityAssessment(
  candidateVehicle,
  { ...candidateBattery, dimensions: packDimensions },
  { power: 180 },
  {
    weightBalanceInputs: candidateWeightInputs,
    weightBalanceEstimate: candidateWeightEstimate,
    packagingInputs: {
      availablePackEnvelope: envelopeDimensions,
      batteryWeightBudgetLb: 700,
    },
    engineeringInputs: qualifiedEngineeringInputs,
  },
);

test("classifies a complete, non-conflicting measured configuration as a preliminary candidate", () => {
  const assessment = getCompatibilityAssessment(
    candidateVehicle,
    candidateBattery,
    { power: 180 },
    {
      weightBalanceInputs: candidateWeightInputs,
      weightBalanceEstimate: candidateWeightEstimate,
      packagingInputs: {
        availablePackEnvelope: { lengthMm: 1000, widthMm: 800, heightMm: 400 },
        batteryWeightBudgetLb: 700,
      },
      engineeringInputs: qualifiedEngineeringInputs,
    },
  );
  assert.equal(assessment.classification, COMPATIBILITY_CLASSIFICATIONS.CANDIDATE);
  assert.equal(assessment.label, "Preliminary candidate");
  assert.match(assessment.explanation, /not an approval to build or operate/i);
  assert.equal(assessment.missingEvidence.length, 0);
  assert.match(assessment.disclaimer, /structural and high-voltage integration/i);
  assert.ok(assessment.basis.some((item) => /Review records reference documents/.test(item)));
});

test("rejects a pack that only appeared to fit by reusing the same dimension", () => {
  const assessment = assessPackaging(
    { lengthMm: 1000, widthMm: 100, heightMm: 100 },
    { lengthMm: 100, widthMm: 100, heightMm: 100 },
  );

  assert.equal(assessment.classification, COMPATIBILITY_CLASSIFICATIONS.NOT_RECOMMENDED);
  assert.ok(assessment.hardConflicts.some((item) => /exceed the measured rectangular envelope/.test(item)));
  assert.ok(!assessment.basis.some((item) => /fit the measured rectangular envelope/.test(item)));
});

test("recognizes a valid pack fit that requires rotation", () => {
  const assessment = assessPackaging(
    { lengthMm: 900, widthMm: 700, heightMm: 300 },
    { lengthMm: 700, widthMm: 900, heightMm: 300 },
  );

  assert.equal(assessment.classification, COMPATIBILITY_CLASSIFICATIONS.CANDIDATE);
  assert.ok(assessment.basis.some((item) => /fit the measured rectangular envelope/.test(item)));
});

test("recognizes a valid unrotated pack fit", () => {
  const assessment = assessPackaging(
    { lengthMm: 900, widthMm: 700, heightMm: 300 },
    { lengthMm: 1000, widthMm: 800, heightMm: 400 },
  );

  assert.equal(assessment.classification, COMPATIBILITY_CLASSIFICATIONS.CANDIDATE);
  assert.ok(assessment.basis.some((item) => /fit the measured rectangular envelope/.test(item)));
});

test("a small envelope shortfall is a hard packaging conflict", () => {
  const assessment = assessPackaging(
    { lengthMm: 901, widthMm: 700, heightMm: 300 },
    { lengthMm: 900, widthMm: 800, heightMm: 400 },
  );

  assert.equal(assessment.classification, COMPATIBILITY_CLASSIFICATIONS.NOT_RECOMMENDED);
  assert.ok(assessment.hardConflicts.some((item) => /exceed the measured rectangular envelope/.test(item)));
});

test("missing pack or envelope dimensions do not establish packaging fit", () => {
  const missingPackDimension = assessPackaging(
    { lengthMm: 900, widthMm: null, heightMm: 300 },
    { lengthMm: 1000, widthMm: 800, heightMm: 400 },
  );
  const missingEnvelopeDimension = assessPackaging(
    { lengthMm: 900, widthMm: 700, heightMm: 300 },
    { lengthMm: 1000, widthMm: undefined, heightMm: 400 },
  );

  for (const assessment of [missingPackDimension, missingEnvelopeDimension]) {
    assert.ok(assessment.missingEvidence.some((item) => /Battery packaging fit is unknown/.test(item)));
    assert.ok(!assessment.basis.some((item) => /fit the measured rectangular envelope/.test(item)));
    assert.notEqual(assessment.classification, COMPATIBILITY_CLASSIFICATIONS.CANDIDATE);
  }
});

test("zero and invalid pack or envelope dimensions do not establish packaging fit", () => {
  const zeroPackDimension = assessPackaging(
    { lengthMm: 0, widthMm: 700, heightMm: 300 },
    { lengthMm: 1000, widthMm: 800, heightMm: 400 },
  );
  const invalidEnvelopeDimension = assessPackaging(
    { lengthMm: 900, widthMm: 700, heightMm: 300 },
    { lengthMm: 1000, widthMm: "invalid", heightMm: 400 },
  );

  for (const assessment of [zeroPackDimension, invalidEnvelopeDimension]) {
    assert.ok(assessment.missingEvidence.some((item) => /Battery packaging fit is unknown/.test(item)));
    assert.ok(!assessment.basis.some((item) => /fit the measured rectangular envelope/.test(item)));
    assert.notEqual(assessment.classification, COMPATIBILITY_CLASSIFICATIONS.CANDIDATE);
  }
});

test("known packaging, weight-budget, and axle-rating conflicts are not currently recommended", () => {
  const assessment = getCompatibilityAssessment(
    candidateVehicle,
    { ...candidateBattery, weightLb: 900, dimensions: { lengthMm: 1200, widthMm: 900, heightMm: 500 } },
    { power: 180 },
    {
      weightBalanceInputs: candidateWeightInputs,
      weightBalanceEstimate: {
        ...candidateWeightEstimate,
        axleRatings: {
          front: { exceedsRating: true },
          rear: { exceedsRating: false },
        },
      },
      packagingInputs: {
        availablePackEnvelope: { lengthMm: 1000, widthMm: 800, heightMm: 400 },
        batteryWeightBudgetLb: 700,
      },
      engineeringInputs: qualifiedEngineeringInputs,
    },
  );
  assert.equal(assessment.classification, COMPATIBILITY_CLASSIFICATIONS.NOT_RECOMMENDED);
  assert.equal(assessment.label, "Not currently recommended");
  assert.ok(assessment.hardConflicts.some((item) => /exceed the measured rectangular envelope/.test(item)));
  assert.ok(assessment.hardConflicts.some((item) => /exceeds the entered battery mass budget/.test(item)));
  assert.ok(assessment.hardConflicts.some((item) => /front axle load exceeds/.test(item)));
  assert.match(assessment.explanation, /resolving the conflict/i);
});

test("records missing suspension, electrical, network, packaging, component, and rating evidence", () => {
  const assessment = getCompatibilityAssessment(vehicle, battery, motor);
  assert.equal(assessment.classification, COMPATIBILITY_CLASSIFICATIONS.ENGINEERING);
  assert.ok(assessment.missingEvidence.some((item) => /battery packaging fit is unknown/i.test(item)));
  assert.ok(assessment.missingEvidence.some((item) => /battery pack weight is unknown/i.test(item)));
  assert.ok(assessment.missingEvidence.some((item) => /original drivetrain mass/i.test(item)));
  assert.ok(assessment.missingEvidence.some((item) => /inverter mass/i.test(item)));
  assert.ok(assessment.missingEvidence.some((item) => /axle rating is unknown/i.test(item)));
  assert.ok(assessment.missingEvidence.some((item) => /structural and suspension review/i.test(item)));
  assert.ok(assessment.missingEvidence.some((item) => /high-voltage architecture review/i.test(item)));
  assert.ok(assessment.missingEvidence.some((item) => /vehicle network and ecu integration review/i.test(item)));
});

test("invalid engineering review statuses do not qualify for candidate classification", () => {
  const assessment = getCompatibilityAssessment(
    candidateVehicle,
    candidateBattery,
    { power: 180 },
    {
      weightBalanceInputs: candidateWeightInputs,
      weightBalanceEstimate: candidateWeightEstimate,
      packagingInputs: {
        availablePackEnvelope: { lengthMm: 1000, widthMm: 800, heightMm: 400 },
        batteryWeightBudgetLb: 700,
      },
      engineeringInputs: {
        ...qualifiedEngineeringInputs,
        highVoltageReview: "reviewed",
      },
    },
  );
  assert.equal(assessment.classification, COMPATIBILITY_CLASSIFICATIONS.ENGINEERING);
  assert.ok(assessment.missingEvidence.some((item) => /high-voltage architecture review/i.test(item)));
  assert.equal(DEFAULT_COMPATIBILITY_ENGINEERING_INPUTS.highVoltageReview, "not-reviewed");
});