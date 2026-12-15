import { describe, expect, it } from "vitest";
import {
  calculateReadinessConfidence,
  type ReadinessConfidenceInput,
  type ScoredRequirement,
} from "./readinessConfidence";

const requirements: ScoredRequirement[] = [
  { requirementId: "vehicle-build", label: "VIN/build information", system: "Vehicle", impact: "Critical", evidenceRecords: [] },
  { requirementId: "battery-weight", label: "Pack weight", system: "Battery", impact: "High", evidenceRecords: [] },
];

const completeTasks = [
  { id: "task-a", title: "Acquire vehicle", status: "Complete", required: true, priority: "Critical" },
  { id: "task-b", title: "Measure vehicle", status: "Complete", required: true, dependency: "task-a", priority: "High" },
];

const makeInput = (overrides: Partial<ReadinessConfidenceInput> = {}): ReadinessConfidenceInput => ({
  requirements,
  checklistCompletion: 100,
  tasks: completeTasks,
  blockers: [],
  ...overrides,
});

describe("readiness and engineering confidence", () => {
  it("reports requirement coverage and gives verified checklists less than full readiness without evidence", () => {
    const assessment = calculateReadinessConfidence(makeInput());

    expect(assessment.coverage).toEqual({
      totalRequirements: 2,
      supportedRequirements: 0,
      unsupportedRequirements: 2,
      percentage: 0,
    });
    expect(assessment.readinessScore).toBe(50);
    expect(assessment.engineeringConfidence).toBe(10);
    expect(assessment.gapAnalysis.highestImpactMissingEvidence?.requirementId).toBe("vehicle-build");
  });

  it("recalculates readiness, confidence, and recommendations when evidence is added and verified", () => {
    const empty = calculateReadinessConfidence(makeInput());
    const withUnverifiedEvidence = calculateReadinessConfidence(makeInput({
      requirements: [
        { ...requirements[0], evidenceRecords: [{
          requirementId: "vehicle-build",
          verificationStatus: "Unverified",
          confidenceLevel: 3,
          source: { classification: "OEM Service Manual", locator: "doc:build-record" },
        }] },
        requirements[1],
      ],
    }));
    const withVerifiedEvidence = calculateReadinessConfidence(makeInput({
      requirements: [
        { ...requirements[0], evidenceRecords: [{
          requirementId: "vehicle-build",
          verificationStatus: "Verified",
          confidenceLevel: 3,
          source: { classification: "OEM Service Manual", locator: "doc:build-record" },
        }] },
        requirements[1],
      ],
    }));

    expect(withUnverifiedEvidence.coverage.supportedRequirements).toBe(1);
    expect(withUnverifiedEvidence.readinessScore).toBeGreaterThan(empty.readinessScore ?? 0);
    expect(withUnverifiedEvidence.engineeringConfidence).toBeGreaterThan(empty.engineeringConfidence ?? 0);
    expect(withVerifiedEvidence.engineeringConfidence).toBeGreaterThan(withUnverifiedEvidence.engineeringConfidence ?? 0);
    expect(withVerifiedEvidence.recommendations.some((item) => item.kind === "Verification")).toBe(false);
    expect(withVerifiedEvidence.recommendations.some((item) => item.id === "evidence:vehicle-build")).toBe(false);
  });

  it("applies dependency and blocker impacts without counting dependent completion prematurely", () => {
    const assessment = calculateReadinessConfidence(makeInput({
      tasks: [
        { id: "task-a", title: "Acquire vehicle", status: "In Progress", required: true, priority: "Critical" },
        { id: "task-b", title: "Measure vehicle", status: "Complete", required: true, dependency: "task-a", priority: "High" },
      ],
      blockers: [{
        id: "task:task-a",
        title: "Acquire vehicle",
        priority: "Critical",
        source: "Tasks",
        requiredAction: "Identify the donor vehicle.",
      }],
    }));

    expect(assessment.dependencyCompletion).toBe(0);
    expect(assessment.openBlockerCount).toBe(1);
    expect(assessment.blockerPenalty).toBe(4.5);
    const taskRecommendation = assessment.recommendations.find((item) => item.title === "Acquire vehicle");
    expect(taskRecommendation?.blockerRemovalImpact).toBe(3);
    expect(assessment.recommendations[0]?.valueScore).toBeGreaterThanOrEqual(taskRecommendation?.valueScore ?? 0);
    expect(assessment.gapAnalysis.highestImpactBlockedRequirement).toBeNull();
  });

  it("keeps scores responsive to new evidence when blocker adjustment is capped", () => {
    const blockers = Array.from({ length: 15 }, (_, index) => ({
      id: `blocker-${index}`,
      title: `Open blocker ${index}`,
      priority: "Critical",
    }));
    const withoutEvidence = calculateReadinessConfidence(makeInput({
      checklistCompletion: 0,
      tasks: [],
      blockers,
    }));
    const withEvidence = calculateReadinessConfidence(makeInput({
      checklistCompletion: 0,
      tasks: [],
      blockers,
      requirements: [{
        ...requirements[0],
        evidenceRecords: [{
          requirementId: "vehicle-build",
          verificationStatus: "Verified",
          confidenceLevel: 3,
          source: { classification: "OEM Service Manual", locator: "doc:build-record" },
        }],
      }, requirements[1]],
    }));

    expect(withoutEvidence.blockerPenalty).toBe(20);
    expect(withEvidence.readinessScore).toBeGreaterThan(withoutEvidence.readinessScore ?? 0);
    expect(withEvidence.engineeringConfidence).toBeGreaterThan(withoutEvidence.engineeringConfidence ?? 0);
  });

  it("returns unavailable evidence metrics when no vehicle requirement template exists", () => {
    const assessment = calculateReadinessConfidence(makeInput({ requirements: null }));

    expect(assessment.coverage).toEqual({
      totalRequirements: 0,
      supportedRequirements: 0,
      unsupportedRequirements: 0,
      percentage: null,
    });
    expect(assessment.engineeringConfidence).toBeNull();
    expect(assessment.readinessScore).toBe(100);
  });
});