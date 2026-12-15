import { describe, expect, it } from "vitest";
import {
  calculateProjectHealth,
  calculateProjectHealthTimeline,
  PROJECT_HEALTH_CALIBRATION_STATUS,
  PROJECT_HEALTH_METHODOLOGY_VERSION,
  PROJECT_HEALTH_RISK_WEIGHTS,
  PROJECT_HEALTH_RISK_THRESHOLDS,
  SYSTEM_HEALTH_WEIGHTS,
  SYSTEM_HEALTH_THRESHOLDS,
  type ProjectHealthInput,
  type ProjectHealthTask,
} from "./projectHealth";
import { calculateReadinessConfidence } from "./readinessConfidence";
import type { ScoredRequirement } from "./readinessConfidence";

const requirements: ScoredRequirement[] = [
  { requirementId: "vehicle-build", label: "VIN/build information", system: "Vehicle", impact: "Critical", evidenceRecords: [] },
  { requirementId: "battery-weight", label: "Pack weight", system: "Battery", impact: "High", evidenceRecords: [] },
];

const tasks: ProjectHealthTask[] = [{ id: "task-1", title: "Prepare build", status: "In Progress", required: true, categoryId: "build-preparation", priority: "High" }];

const assessment = calculateReadinessConfidence({
  requirements,
  checklistCompletion: 50,
  tasks,
  blockers: [{ id: "evidence:vehicle-build", title: "VIN/build information", priority: "Critical", source: "Traceability" }],
});

const makeHealth = (overrides: Partial<ProjectHealthInput> = {}) => calculateProjectHealth({
  assessment,
  requirements,
  blockers: [{ id: "evidence:vehicle-build", title: "VIN/build information", priority: "Critical", source: "Traceability" }],
  tasks,
  completionEntries: {},
  bom: [
    { id: "battery", category: "Battery", classification: "Selected" },
    { id: "cooling", category: "Cooling Components", classification: "Estimated" },
    { id: "safety", category: "Safety Components", classification: "Estimated" },
  ],
  bomLines: [{ id: "battery-line", category: "Battery", lineStatus: "Selected", required: true }],
  suppliers: [{ id: "supplier-1", onboardingStatus: "Prospect" }],
  quotes: [],
  ...overrides,
});

describe("project health model", () => {
  it("exposes normalized policy weights and ordered thresholds for review", () => {
    expect(Object.values(PROJECT_HEALTH_RISK_WEIGHTS).reduce((sum, weight) => sum + weight, 0)).toBe(1);
    expect(Object.values(SYSTEM_HEALTH_WEIGHTS).map((weights) => (
      Object.values(weights).reduce((sum, weight) => sum + weight, 0)
    ))).toEqual([10, 10, 10, 10, 10, 10]);
    expect(PROJECT_HEALTH_RISK_THRESHOLDS.low).toBeLessThan(PROJECT_HEALTH_RISK_THRESHOLDS.medium);
    expect(PROJECT_HEALTH_RISK_THRESHOLDS.medium).toBeLessThan(PROJECT_HEALTH_RISK_THRESHOLDS.high);
    expect(SYSTEM_HEALTH_THRESHOLDS.warning).toBeLessThan(SYSTEM_HEALTH_THRESHOLDS.healthy);
  });

  it("returns the required project metrics, risk factors, and six system scores", () => {
    const health = makeHealth();

    expect(health.methodologyVersion).toBe(PROJECT_HEALTH_METHODOLOGY_VERSION);
    expect(health.readiness).toBe(assessment.readinessScore);
    expect(health.confidence).toBe(assessment.engineeringConfidence);
    expect(health.coverage).toBe(0);
    expect(health.blockers).toBe(1);
    expect(health.nextBestAction).toBe(assessment.recommendations[0]?.title);
    expect(health.risk).toBeGreaterThan(0);
    expect(health.riskLevel).toBe("High");
    expect(health.systems.map((system) => system.name)).toEqual([
      "Battery", "Powertrain", "Cooling", "HV Safety", "Procurement", "Installation",
    ]);
    expect(health.systems.every((system) => system.score >= 0 && system.score <= 100)).toBe(true);
    expect(health.systems.find((system) => system.name === "Cooling")?.status).toBe("critical");
    expect(health.systems.find((system) => system.name === "Battery")?.drivers.length).toBeGreaterThan(0);
    expect(health.explainability.riskFactors).toHaveLength(4);
  });

  it("reduces risk when evidence is verified and blockers/dependencies are cleared", () => {
    const baseline = makeHealth();
    const evidence = {
      requirementId: "vehicle-build",
      verificationStatus: "Verified" as const,
      confidenceLevel: 3 as const,
      source: { classification: "OEM Service Manual", locator: "record:vin" },
    };
    const improvedRequirements = [
      { ...requirements[0], evidenceRecords: [evidence] },
      { ...requirements[1], evidenceRecords: [{ ...evidence, requirementId: "battery-weight", source: { classification: "Supplier Datasheet", locator: "doc:pack" } }] },
    ];
    const improvedAssessment = calculateReadinessConfidence({
      requirements: improvedRequirements,
      checklistCompletion: 100,
      tasks: [{ ...tasks[0], status: "Complete" }],
      blockers: [],
    });
    const improved = makeHealth({
      assessment: improvedAssessment,
      requirements: improvedRequirements,
      blockers: [],
      tasks: [{ ...tasks[0], status: "Complete" }],
      completionEntries: {},
    });

    expect(improved.coverage).toBe(100);
    expect(improved.risk).toBeLessThan(baseline.risk);
    expect(improved.confidence).toBeGreaterThan(baseline.confidence);
  });

  it("includes blocker severity, missing and unsupported evidence, and dependencies in risk", () => {
    const activeUnverifiedEvidence = {
      requirementId: "vehicle-build",
      verificationStatus: "Unverified" as const,
      confidenceLevel: 1 as const,
      source: { classification: "Legacy Estimate", locator: "estimate:build-record" },
    };
    const requirementsWithUnverifiedEvidence = [
      { ...requirements[0], evidenceRecords: [activeUnverifiedEvidence] },
      requirements[1],
    ];
    const inputAssessment = calculateReadinessConfidence({
      requirements: requirementsWithUnverifiedEvidence,
      checklistCompletion: 50,
      tasks,
      blockers: [{ id: "evidence:vehicle-build", title: "VIN/build information", priority: "Critical" }],
    });
    const health = makeHealth({
      assessment: inputAssessment,
      requirements: requirementsWithUnverifiedEvidence,
    });

    expect(health.riskFactors.blockerSeverity).toBeGreaterThan(0);
    expect(health.riskFactors.missingEvidence).toBeGreaterThan(0);
    expect(health.riskFactors.unsupportedRequirements).toBeGreaterThan(0);
    expect(health.riskFactors.incompleteDependencies).toBeGreaterThan(0);
  });

  it("retains source references behind system drivers and risk factors", () => {
    const health = makeHealth();
    const batteryEvidence = health.systems.find((system) => system.name === "Battery")
      ?.drivers.find((driver) => driver.label === "Battery evidence");
    const missingEvidence = health.explainability.riskFactors.find((factor) => factor.id === "missingEvidence");
    const blockerSeverity = health.explainability.riskFactors.find((factor) => factor.id === "blockerSeverity");
    const approvedSuppliers = health.systems.find((system) => system.name === "Procurement")
      ?.drivers.find((driver) => driver.label === "Approved suppliers");

    expect(batteryEvidence?.records.some((record) => record.kind === "Requirement" && record.relatedId === "battery-weight")).toBe(true);
    expect(missingEvidence?.records.some((record) => record.relatedId === "battery-weight")).toBe(true);
    expect(blockerSeverity?.records.some((record) => record.relatedId === "evidence:vehicle-build")).toBe(true);
    expect(approvedSuppliers?.records[0]).toMatchObject({
      kind: "Supplier",
      relatedId: "supplier-1",
      destination: "procurement",
    });
  });

  it("derives trend points from revision snapshots without requiring persisted health fields", () => {
    const revision = (number: number, savedAt: string, records: unknown[]) => ({
      revision: number,
      revisionId: `revision-${number}`,
      savedAt,
      snapshot: {
        vehicleId: "qx60",
        vehicleConfiguration: { id: "qx60", canonicalId: "infiniti-qx60-2017", make: "Infiniti", model: "QX60", year: 2017 },
        batteryId: "battery-1",
        batteryConfiguration: { id: "battery-1", name: "Battery" },
        motorId: "motor-1",
        motorConfiguration: { id: "motor-1", name: "Motor" },
        buildReadinessStatus: "Research Phase",
        engineeringCompletionRecords: {},
        engineeringTraceability: { schemaVersion: 1, records },
        conversionTasks: [],
        projectBom: [],
        projectBomLines: [],
        suppliers: [],
        quotes: [],
        conflictDispositions: {},
        acceptanceItems: {},
      },
    });
    const history = calculateProjectHealthTimeline([
      revision(2, "2026-12-02T12:00:00.000Z", [{
        schemaVersion: 1,
        evidenceId: "evidence-build",
        requirementId: "vehicle-build",
        subject: { system: "Vehicle", vehicleId: "qx60" },
        source: { classification: "OEM Service Manual", locator: "record:vin" },
        confidenceLevel: 1,
        verificationStatus: "Unverified",
        createdAt: "2026-12-02T12:00:00.000Z",
        updatedAt: "2026-12-02T12:00:00.000Z",
        verificationHistory: [],
      }]),
      revision(1, "2026-12-01T12:00:00.000Z", []),
    ]);

    expect(history).toHaveLength(2);
      expect(history.every((point) => point.methodologyVersion === PROJECT_HEALTH_METHODOLOGY_VERSION
        && point.calibrationStatus === PROJECT_HEALTH_CALIBRATION_STATUS)).toBe(true);
    expect(history[0].revision).toBe(1);
    expect(history[0].coverage).toBe(0);
    expect(history[1].coverage).toBe(6);
    expect(history[1].confidence).toBeGreaterThan(history[0].confidence ?? 0);
  });
});