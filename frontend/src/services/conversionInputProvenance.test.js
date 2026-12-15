import assert from "node:assert/strict";
import test from "node:test";
import { getConversionInputProvenance } from "./conversionInputProvenance.js";

test("separates entered inputs, derived estimates, and required follow-up", () => {
  const summary = getConversionInputProvenance({
    vehicle: { year: 2017, make: "Infiniti", model: "QX60" },
    battery: { name: "Pack A" },
    motor: { name: "Motor A" },
    engineeringTraceabilityRecords: [
      { verificationStatus: "Verified", source: { locator: "https://example.test/label" } },
      { verificationStatus: "Unverified", source: { locator: "supplier:pack" } },
    ],
    traceability: {
      missingEvidence: [{ label: "Inverter current limits" }],
    },
    engineeringCompletion: {
      categories: [{ items: [
        { status: "verified" },
        { status: "user-provided" },
        { status: "unknown" },
      ] }],
    },
    weightBalanceInputs: {
      vehicleWeightLb: "4000",
      frontAxleWeightLb: "2300",
      wheelbaseIn: "114",
      batteryWeightLb: "900",
      batteryWeightSourceUrl: "https://example.test/pack",
    },
    weightBalanceEstimate: { status: "incomplete", missing: ["Motor position"] },
    rangeInputs: {
      energyConsumptionKWhPerMile: 0.42,
      efficiencySource: "measured",
      efficiencySourceUrl: "https://example.test/consumption",
      efficiencySourceNotes: "Instrumented road test",
    },
    rangeEstimate: {
      status: "calculated",
      scenarios: { expected: { rangeMiles: 220 } },
      errors: [],
    },
    conversionCostInputs: {
      lineItems: {
        batteryPack: { pricingStatus: "supplier-quote", origin: "user", expected: 10000 },
        motor: { pricingStatus: "estimate", origin: "catalog", expected: 4000 },
        inverter: { pricingStatus: "estimate", origin: "unset", expected: null },
      },
    },
    conversionCostEstimate: {
      status: "incomplete",
      scenarios: { expected: { complete: false, knownSubtotal: 14000 } },
      missing: ["Inverter"],
      errors: [],
    },
    compatibilityAssessment: { label: "Requires additional engineering" },
    readinessConfidence: { readinessScore: 45, engineeringConfidence: 30, coverage: { percentage: 12 } },
    projectHealth: { risk: 70, riskLevel: "High" },
    tasks: [
      { required: true, status: "Complete" },
      { required: true, status: "Blocked" },
    ],
    projectBom: [{ classification: "Selected" }, { classification: "Pending" }],
    projectBomLines: [{ lineStatus: "Estimated" }],
    suppliers: [{ id: "supplier-1" }],
    quotes: [{ id: "quote-1" }],
    blockers: [{ id: "blocker-1" }],
  });

  assert.ok(summary.manualInputs.some((line) => /Vehicle selection: 2017 Infiniti QX60/.test(line)));
  assert.ok(summary.manualInputs.some((line) => /measured/.test(line) && /not independently verified/.test(line)));
  assert.ok(summary.manualInputs.some((line) => /1 supplier-quote lines, 1 catalog estimates/.test(line)));
  assert.ok(summary.estimatedOutputs.some((line) => /expected 220 miles/.test(line)));
  assert.ok(summary.estimatedOutputs.some((line) => /45%/.test(line) && /70% \(High\)/.test(line)));
  assert.ok(summary.stillNeeded.includes("Motor position"));
  assert.ok(summary.stillNeeded.includes("Cost: Inverter"));
  assert.ok(summary.stillNeeded.includes("Evidence: Inverter current limits"));
  assert.ok(summary.stillNeeded.includes("1 required tasks remain incomplete."));
  assert.ok(summary.stillNeeded.includes("1 project blockers are open."));
});

test("labels unknown values instead of fabricating manual or estimated data", () => {
  const summary = getConversionInputProvenance();
  assert.ok(summary.manualInputs.every((line) => typeof line === "string"));
  assert.ok(summary.estimatedOutputs.some((line) => /Not assessed/.test(line)));
  assert.ok(summary.estimatedOutputs.some((line) => /Not calculated: inputs incomplete/.test(line)));
  assert.ok(summary.stillNeeded.includes("Select a vehicle."));
  assert.ok(summary.stillNeeded.includes("Select a battery configuration."));
  assert.ok(summary.stillNeeded.includes("Select a motor configuration."));
});