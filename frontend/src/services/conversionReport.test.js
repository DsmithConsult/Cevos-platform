import assert from "node:assert/strict";
import test from "node:test";
import { jsPDF } from "jspdf";
import { getConversionReportSections, renderConversionReport } from "./conversionReport.js";
import {
  calculateConversionCostScenarios,
  createDefaultConversionCostInputs,
} from "./conversionCostCalculator.js";
import {
  COMPATIBILITY_CLASSIFICATIONS,
  getCompatibilityAssessment,
} from "./compatibility.js";
import { calculateRangeScenarios } from "./rangeCalculator.js";

const makeReport = (overrides = {}) => ({
  projectName: "QX60 Example",
  projectStatus: "Draft - Needs Review",
  selectedVehicle: { year: 2017, make: "Infiniti", model: "QX60" },
  selectedBattery: { name: "95 kWh NMC Pack", capacity: 95 },
  selectedMotor: { name: "HyperDrive 250", power: 250, torque: 450 },
  estimatedRange: 285,
  estimatedCost: 16300,
  assessment: {
    label: "Preliminary screening",
    disclaimer: "Not engineering validation.",
    basis: ["Coarse rule-of-thumb inputs."],
    findings: ["Review battery sizing."],
    notAssessed: ["Physical fitment."],
    nextSteps: ["Collect supplier datasheets."],
  },
  weightBalanceInputs: {
    vehicleWeightLb: "4000",
    frontAxleWeightLb: "2400",
    frontAxleRatingLb: "2500",
    rearAxleRatingLb: "2500",
    grossVehicleWeightRatingLb: "4500",
    wheelbaseIn: "120",
    removedDrivetrainWeightLb: "500",
    removedDrivetrainPositionIn: "20",
    batteryWeightLb: "900",
    batteryWeightSourceUrl: "https://battery.example/spec.pdf",
    batteryPositionIn: "60",
    motorWeightLb: "200",
    motorWeightSourceUrl: "http://motor.example/spec",
    motorPositionIn: "20",
  },
  weightBalanceEstimate: {
    status: "calculated",
    frontAxleLoadLb: 2600,
    frontAxlePercent: 56.52,
    rearAxleLoadLb: 2000,
    rearAxlePercent: 43.48,
    estimatedVehicleWeightLb: 4600,
    axleRatings: {
      front: {
        ratingLb: 2500,
        loadPercent: 104,
        differenceLb: -100,
        exceedsRating: true,
      },
      rear: {
        ratingLb: 2500,
        loadPercent: 80,
        differenceLb: 500,
        exceedsRating: false,
      },
    },
    grossVehicleWeightRating: {
      ratingLb: 4500,
      loadPercent: 4600 / 4500 * 100,
      differenceLb: -100,
      exceedsRating: true,
    },
  },
  bom: ["95 kWh NMC Pack", "HyperDrive 250"],
  ...overrides,
});

test("report sections disclose planning inputs, estimates, assumptions, and limitations", () => {
  const sections = getConversionReportSections(makeReport());
  const text = sections.flatMap((section) => [section.title, ...section.lines]).join("\n");
  const manualInputs = sections.find((section) => section.title === "Manual / Selected Inputs");
  const estimatedOutputs = sections.find((section) => section.title === "Estimated / Derived Outputs");
  const stillNeeded = sections.find((section) => section.title === "Still Needed for Calculations");

  assert.match(text, /Battery position from front axle: 60 in/);
  assert.match(text, /Battery weight source URL \(user-provided; not independently verified\): https:\/\/battery\.example\/spec\.pdf/);
  assert.match(text, /Motor weight source URL \(HTTPS required; not used as verification\): http:\/\/motor\.example\/spec/);
  assert.match(text, /Estimated front axle load: 2600 lb \(56\.5%\)/);
  assert.match(text, /Front axle rating comparison: 104\.0% of user-entered 2500 lb rating; estimated load exceeds the entered rating by 100 lb/);
  assert.match(text, /Rear axle rating comparison: 80\.0% of user-entered 2500 lb rating; estimated load is 500 lb below the entered rating/);
  assert.match(text, /GVWR comparison: 102\.2% of user-entered 4500 lb rating; estimated weight exceeds the entered rating by 100 lb/);
  assert.match(text, /3 miles per kWh/);
  assert.match(text, /not compliance determinations or safe-load determinations/);
  assert.match(text, /Review battery sizing/);
  assert.match(text, /Coarse rule-of-thumb inputs/);
  assert.match(text, /Collect supplier datasheets/);
  assert.match(text, /Physical fitment/);
  const healthMethodology = sections.find((section) => section.title === "Project Health Methodology");
  assert.match(healthMethodology.lines.join("\n"), /Methodology version: 1\.0\.0/);
  assert.match(healthMethodology.lines.join("\n"), /Calibration status: Heuristic \/ Pending Future Validation/);
  assert.match(healthMethodology.lines.join("\n"), /no donor vehicle, completed conversion program/i);
  assert.ok(manualInputs);
  assert.ok(estimatedOutputs);
  assert.ok(stillNeeded);
  assert.match(manualInputs.lines.join("\n"), /Vehicle selection: 2017 Infiniti QX60/);
  assert.match(manualInputs.lines.join("\n"), /not independently verified/);
  assert.match(estimatedOutputs.lines.join("\n"), /Compatibility: Preliminary screening/);
  assert.match(estimatedOutputs.lines.join("\n"), /Range: Not calculated: inputs incomplete/);
});

test("compatibility report includes a classification, rationale, evidence gaps, conflicts, and no-command safety note", () => {
  const assessment = getCompatibilityAssessment(
    { year: 2017, make: "Example", model: "SUV", vehicleType: "SUV", drivetrain: "AWD" },
    { capacity: 95 },
    { power: 250 },
  );
  const sections = getConversionReportSections(makeReport({ assessment }));
  const section = sections.find((item) => item.title.includes("Compatibility Review"));
  const text = section.lines.join("\n");

  assert.equal(assessment.classification, COMPATIBILITY_CLASSIFICATIONS.ENGINEERING);
  assert.match(text, /Screening classification: Requires additional engineering/);
  assert.match(text, /further engineering is required/i);
  assert.match(text, /Battery packaging fit is unknown/i);
  assert.match(text, /No live ECU or CAN commands are generated or transmitted/);
  assert.match(text, /qualified engineering review is required/i);
});

test("conversion report identifies the shared project and exact saved revision", () => {
  const sections = getConversionReportSections(makeReport({
    projectId: "project-uuid",
    projectRevision: 4,
    revisionId: "revision-uuid",
  }));
  const text = sections[0].lines.join("\n");
  assert.match(text, /Project ID: project-uuid/);
  assert.match(text, /Configuration revision: 4 \(revision-uuid\)/);
});

test("Conversion Package 4.0 report includes status, advancement requirements, execution, blockers, and actions", () => {
  const sections = getConversionReportSections(makeReport({
    selectedVehicle: {
      year: 2017,
      make: "Infiniti",
      model: "QX60",
      canonicalId: "infiniti-qx60-2017",
    },
    buildReadinessStatus: "Vehicle Located",
    readiness: {
      currentStage: "Vehicle Located",
      nextStage: "Vehicle Verified",
      requirementsToAdvance: ["Certification-label record", "Weigh-in record"],
      canAdvance: false,
      recommendedActions: [{
        action: "Collect the certification label.",
        reason: "Required before Vehicle Verified.",
        blockerId: "label-gap",
      }],
    },
    conversionTasks: { "vehicle-acquisition": "Complete", measurements: "Blocked" },
    projectBomLines: [{
      id: "bom-motor",
      category: "Motor",
      description: "250 kW motor",
      partNumber: "M-250",
      supplier: "Example Motor Supplier",
      quantity: 1,
      unit: "ea",
      lineStatus: "Selected",
      sourcingStatus: "Quoted",
      priority: "High",
      unitCost: 4800,
      currency: "USD",
      evidenceId: "ev-motor",
      linkedTaskId: "task-motor",
      notes: "Dated quote",
      required: true,
    }],
    suppliers: [{ id: "supplier-motor", name: "Example Motor Supplier", status: "Active" }],
    quotes: [{ id: "quote-motor", supplierId: "supplier-motor", bomLineId: "bom-motor", quoteNumber: "M-Q100", revision: "A", issuedAt: "2026-12-01", validUntil: "2027-01-01", amount: 4800, currency: "USD", status: "Approved", sourceUrl: "https://example.test/motor-quote", evidenceId: "ev-motor" }],
    projectBom: [
      { category: "Vehicle", item: "2017 Infiniti QX60", classification: "Selected" },
      { category: "Inverter", item: "Exact inverter not recorded", classification: "Unknown" },
    ],
    engineeringTraceabilityRecords: [],
    blockers: [{
      id: "label-gap",
      priority: "Critical",
      title: "Certification label",
      source: "Traceability",
      reason: "Evidence is missing.",
      impact: "Ratings cannot be verified.",
      requiredAction: "Collect the label record.",
    }],
  }));
  const sectionsByTitle = new Map(sections.map((section) => [section.title, section]));

  for (const title of [
    "Project Status",
    "Advancement Requirements",
    "Task Summary",
    "Execution Summary",
    "BOM Summary",
    "Verification Summary",
    "Traceability Summary",
    "Supplier & Quote Summary",
    "Active Blockers",
    "Recommended Actions",
  ]) assert.ok(sectionsByTitle.has(title), `missing ${title} section`);

  assert.match(sectionsByTitle.get("Project Status").lines.join("\n"), /Vehicle Located/);
  assert.match(sectionsByTitle.get("Advancement Requirements").lines.join("\n"), /Certification-label record/);
  assert.match(sectionsByTitle.get("Advancement Requirements").lines.join("\n"), /Advance allowed: No/);
  assert.match(sectionsByTitle.get("Task Summary").lines.join("\n"), /Measurements \[Measurements\] — Blocked/);
  assert.match(sectionsByTitle.get("Execution Summary").lines.join("\n"), /1 complete, 12 required remaining, 1 blocked/);
  assert.match(sectionsByTitle.get("BOM Summary").lines.join("\n"), /Inverter: Exact inverter not recorded \[Pending\]/);
  assert.match(sectionsByTitle.get("Verification Summary").lines.join("\n"), /Model-Level Reference Vehicle/);
  assert.match(sectionsByTitle.get("Traceability Summary").lines.join("\n"), /0 verified; 0 documented; 17 missing/);
  assert.match(sectionsByTitle.get("Supplier & Quote Summary").lines.join("\n"), /Suppliers: 1; quotes: 1/);
  assert.match(sectionsByTitle.get("Supplier & Quote Summary").lines.join("\n"), /Example Motor Supplier/);
  assert.match(sectionsByTitle.get("Active Blockers").lines.join("\n"), /Ratings cannot be verified/);
  assert.match(sectionsByTitle.get("Recommended Actions").lines.join("\n"), /Collect the certification label/);
});

test("report does not present an unknown selected battery price as zero", () => {
  const sections = getConversionReportSections(makeReport({ estimatedCost: null }));
  const buildSummary = sections[0].lines.join("\n");

  assert.match(buildSummary, /Estimated conversion cost: Not available \(required costs incomplete\)/);
});

test("cost report shows editable line items, incomplete totals, quote details, and target limitations", () => {
  const conversionCostInputs = createDefaultConversionCostInputs(null, null);
  conversionCostInputs.vehicleClass = "sedan";
  conversionCostInputs.lineItems.batteryManagementSystem = {
    ...conversionCostInputs.lineItems.batteryManagementSystem,
    expected: 1200,
    pricingStatus: "supplier-quote",
    supplierName: "Example supplier",
    quoteReference: "Q-101",
    quotedAt: "2026-11-07",
    sourceUrl: "https://supplier.example/quote/Q-101",
    notes: "Valid for 30 days.",
  };
  const conversionCostEstimate = calculateConversionCostScenarios(conversionCostInputs, {
    usableCapacityKWh: 60,
  });
  const sections = getConversionReportSections(makeReport({
    selectedBattery: { ...makeReport().selectedBattery, usableCapacityKWh: 60 },
    conversionCostInputs,
    conversionCostEstimate,
    estimatedCost: null,
  }));
  const section = sections.find((item) => item.title === "Conversion Cost Estimate");
  const text = section.lines.join("\n");
  const allText = sections.flatMap((item) => item.lines).join("\n");

  assert.match(text, /Expected scenario total: Incomplete; priced subtotal \$1,200/);
  assert.match(text, /Expected scenario - Battery management system: \$1,200 \(user-entered supplier quote from Example supplier\)/);
  assert.match(text, /Low scenario - Battery management system: Not available \(not entered\) \(estimate \/ planning assumption\)/);
  assert.match(text, /Battery management system quote details: Example supplier; reference Q-101; date 2026-11-07; source https:\/\/supplier\.example\/quote\/Q-101; notes Valid for 30 days/);
  assert.match(text, /Affordability investigation target: \$15,000; incomplete total cannot be compared to target/);
  assert.match(text, /not independently verified/);
  assert.match(allText, /review supplier quote scope to avoid double-counting/i);
});

test("report identifies battery unknowns, supplier assumptions, and separate pricing scopes", () => {
  const battery = {
    ...makeReport().selectedBattery,
    chemistry: "Sodium-ion",
    usableCapacityKWh: null,
    weightLb: null,
    dimensions: { lengthMm: null, widthMm: null, heightMm: null },
    voltageV: null,
    maxDischargePowerKw: null,
    charging: { acPowerKw: null, dcPowerKw: null, maxChargeRateC: null },
    costs: {
      cellPrice: 5000,
      completePackPrice: null,
      installedConversionSystemPrice: 25000,
    },
    requirements: { bms: null, thermalManagement: null },
    supplier: { name: "Example supplier", url: "https://supplier.example/pack" },
    warranty: { years: null, miles: null, assumptions: "Planning assumption only" },
  };
  const sections = getConversionReportSections(makeReport({ selectedBattery: battery }));
  const batterySection = sections.find((section) => section.title === "Battery Configuration");
  const text = batterySection.lines.join("\n");

  assert.match(text, /Chemistry: Sodium-ion/);
  assert.match(text, /Usable capacity: Unknown kWh/);
  assert.match(text, /Cell-only price: \$5,000/);
  assert.match(text, /Complete battery-pack price: Not available/);
  assert.match(text, /Installed conversion-system price \(separate\): \$25,000/);
  assert.match(text, /BMS requirements: Unknown/);
  assert.match(text, /Example supplier \(https:\/\/supplier\.example\/pack; user-provided\)/);
});

test("range report documents measured efficiency, scenario calculations, and editable assumptions", () => {
  const rangeInputs = {
    energyConsumptionKWhPerMile: 0.3,
    efficiencySource: "measured",
    efficiencySourceNotes: "Logged on route A.",
    efficiencySourceUrl: "https://example.test/route-a",
    conservativeConsumptionIncreasePercent: 15,
    optimisticConsumptionDecreasePercent: 10,
  };
  const selectedBattery = { ...makeReport().selectedBattery, usableCapacityKWh: 60 };
  const rangeEstimate = calculateRangeScenarios(selectedBattery, rangeInputs);
  const sections = getConversionReportSections(makeReport({
    selectedBattery,
    estimatedRange: rangeEstimate.scenarios.expected.rangeMiles,
    rangeInputs,
    rangeEstimate,
  }));
  const section = sections.find((item) => item.title === "Improved Range Calculator");
  const text = section.lines.join("\n");

  assert.match(text, /Energy consumption classification: measured/);
  assert.match(text, /Entered expected baseline consumption: 0.3 kWh\/mile/);
  assert.match(text, /Primary expected range: 200 miles/);
  assert.match(text, /Conservative scenario: 174 miles at 0\.345 kWh\/mile/);
  assert.match(text, /Optimistic scenario: 222 miles at 0\.270 kWh\/mile/);
  assert.match(text, /Energy consumption source URL \(user-provided; not independently verified\)/);
  assert.match(text, /not guaranteed real-world range/);
});

test("report identifies axle ratings that were not entered", () => {
  const sections = getConversionReportSections(makeReport({
    weightBalanceInputs: {
      ...makeReport().weightBalanceInputs,
      frontAxleRatingLb: "",
      rearAxleRatingLb: "",
      grossVehicleWeightRatingLb: "",
    },
    weightBalanceEstimate: {
      ...makeReport().weightBalanceEstimate,
      axleRatings: { front: null, rear: null },
      grossVehicleWeightRating: null,
    },
  }));
  const reportInputs = sections[2].lines.join("\n");

  assert.match(reportInputs, /Front axle rating: Not entered/);
  assert.match(reportInputs, /Front axle rating comparison: Not provided/);
  assert.match(reportInputs, /GVWR comparison: Not provided/);
  assert.match(reportInputs, /user-entered values that are not verified/);
});

test("incomplete and invalid weight-balance inputs are disclosed", () => {
  const incomplete = getConversionReportSections(makeReport({
    weightBalanceEstimate: { status: "incomplete", missing: ["Battery weight"] },
  }));
  const invalid = getConversionReportSections(makeReport({
    weightBalanceEstimate: { status: "invalid", errors: ["Wheelbase must be greater than zero."] },
  }));

  assert.ok(incomplete[2].lines.some((line) => line.includes("Battery weight")));
  assert.ok(invalid[2].lines.some((line) => line.includes("Wheelbase must be greater than zero.")));
});

test("weight source URLs are included in reports and blank sources are explicit", () => {
  const inputs = { ...makeReport().weightBalanceInputs, batteryWeightSourceUrl: "", motorWeightSourceUrl: "" };
  const sections = getConversionReportSections(makeReport({ weightBalanceInputs: inputs }));
  const reportInputs = sections[2].lines.join("\n");

  assert.match(reportInputs, /Battery weight source URL: Not provided/);
  assert.match(reportInputs, /Motor weight source URL: Not provided/);
});

test("report lists additional component changes, positions, and user-provided sources", () => {
  const sections = getConversionReportSections(makeReport({
    weightBalanceInputs: {
      ...makeReport().weightBalanceInputs,
      additionalComponents: [{
        name: "Inverter",
        direction: "added",
        weightLb: "100",
        positionIn: "100",
        sourceUrl: "https://supplier.example/inverter.pdf",
      }],
    },
  }));
  const reportInputs = sections[2].lines.join("\n");

  assert.match(reportInputs, /1\. Inverter - added, 100 lb at 100 in/);
  assert.match(reportInputs, /Inverter weight source URL \(user-provided; not independently verified\): https:\/\/supplier\.example\/inverter\.pdf/);
  assert.match(reportInputs, /includes only the entered removed drivetrain, battery, motor, occupants\/cargo, and additional component masses/);
});

test("report discloses entered occupants and cargo in estimates", () => {
  const sections = getConversionReportSections(makeReport({
    weightBalanceInputs: {
      ...makeReport().weightBalanceInputs,
      occupantsCargoWeightLb: "200",
      occupantsCargoPositionIn: "120",
    },
    weightBalanceEstimate: {
      ...makeReport().weightBalanceEstimate,
      frontAxlePercent: 2600 / 4800 * 100,
      rearAxleLoadLb: 2200,
      rearAxlePercent: 2200 / 4800 * 100,
      estimatedVehicleWeightLb: 4800,
      axleRatings: {
        front: makeReport().weightBalanceEstimate.axleRatings.front,
        rear: {
          ratingLb: 2500,
          loadPercent: 88,
          differenceLb: 300,
          exceedsRating: false,
        },
      },
      grossVehicleWeightRating: {
        ratingLb: 4500,
        loadPercent: 4800 / 4500 * 100,
        differenceLb: -300,
        exceedsRating: true,
      },
    },
  }));
  const reportInputs = sections[2].lines.join("\n");

  assert.match(reportInputs, /Occupants and cargo weight: 200 lb/);
  assert.match(reportInputs, /Occupants and cargo position from front axle: 120 in/);
  assert.match(reportInputs, /GVWR comparison: 106\.7% of user-entered 4500 lb rating; estimated weight exceeds the entered rating by 300 lb/);
  assert.match(reportInputs, /includes only the entered removed drivetrain, battery, motor, occupants\/cargo, and additional component masses/);
});

test("PDF rendering splits long reports across pages and adds page numbers", () => {
  const output = [];
  let currentPage = 1;
  const doc = {
    internal: { pageSize: { getHeight: () => 120 } },
    setFontSize() {},
    splitTextToSize(text) {
      const words = text.split(" ");
      const lines = [];
      let line = "";
      for (const word of words) {
        if (`${line} ${word}`.trim().length > 32) {
          lines.push(line);
          line = word;
        } else {
          line = `${line} ${word}`.trim();
        }
      }
      if (line) lines.push(line);
      return lines;
    },
    text(lines, x, y) { output.push({ page: currentPage, lines, x, y }); },
    addPage() { currentPage += 1; },
    getNumberOfPages() { return currentPage; },
    setPage(page) { currentPage = page; },
  };
  const sections = getConversionReportSections(makeReport());

  renderConversionReport(doc, sections);

  assert.ok(currentPage > 1);
  const renderedText = output
    .map(({ lines }) => Array.isArray(lines) ? lines.join(" ") : lines)
    .join(" ")
    .replace(/\s+/g, " ");
  assert.ok(renderedText.includes("Battery position from front axle"), renderedText);
  assert.ok(output.some(({ lines }) => (Array.isArray(lines) ? lines.join(" ") : lines)
    .includes(`page ${currentPage} of ${currentPage}`)));
});

test("jsPDF produces a readable multi-page PDF report", () => {
  const doc = new jsPDF();
  renderConversionReport(doc, getConversionReportSections(makeReport()));

  const pdf = doc.output();
  assert.ok(pdf.startsWith("%PDF-"));
  assert.ok(doc.internal.getNumberOfPages() > 1);
  assert.match(pdf, /CEVOS Conversion Report/);
  assert.match(pdf, /page \d+ of \d+/);
});
