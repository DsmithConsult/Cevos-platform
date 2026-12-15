// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import ProjectOverview from "./ProjectOverview";
import { PROJECT_HEALTH_CALIBRATION_STATUS, PROJECT_HEALTH_METHODOLOGY_VERSION, type ProjectHealth } from "../services/projectHealth";
import type { ReadinessConfidenceAssessment } from "../services/readinessConfidence";

const health: ProjectHealth = {
  methodologyVersion: PROJECT_HEALTH_METHODOLOGY_VERSION,
  calibrationStatus: PROJECT_HEALTH_CALIBRATION_STATUS,
  readiness: 55,
  confidence: 43,
  coverage: 30,
  risk: 60,
  blockers: 2,
  nextBestAction: "Collect evidence: VIN/build information",
  systems: [],
  riskLevel: "High",
  confidenceAvailable: true,
  coverageAvailable: true,
  riskFactors: { blockerSeverity: 30, missingEvidence: 70, unsupportedRequirements: 40, incompleteDependencies: 60 },
  explainability: { riskFactors: [] },
};

const assessment: ReadinessConfidenceAssessment = {
  readinessScore: 55,
  engineeringConfidence: 43,
  coverage: { totalRequirements: 10, supportedRequirements: 3, unsupportedRequirements: 7, percentage: 30 },
  evidenceQuality: 25,
  verifiedRequirements: 20,
  checklistCompletion: 60,
  dependencyCompletion: 70,
  openBlockerCount: 2,
  blockerPenalty: 5,
  gapAnalysis: { highestImpactMissingEvidence: null, highestImpactBlockedRequirement: null, readinessImprovementOpportunities: [] },
  recommendations: [{
    id: "evidence:vehicle-build",
    kind: "Evidence",
    title: "Collect evidence: VIN/build information",
    action: "Collect build record",
    reason: "Critical vehicle requirement is unsupported.",
    source: "Traceability",
    requirementId: "vehicle-build",
    priority: "Critical",
    readinessGain: 4,
    confidenceGain: 8,
    blockerRemovalImpact: 3,
    missingEvidenceImpact: 3,
    valueScore: 60,
  }],
};

const readiness = {
  currentStage: "Research Phase",
  nextStage: "Vehicle Located",
  requirementsToAdvance: ["Vehicle acquisition task complete"],
  advancementBlockers: [],
  blockingItems: [],
  canAdvance: false,
  missingRequirements: ["Identify donor vehicle"],
  recommendedActions: [],
};

const blockers = [{
  id: "vehicle:located",
  title: "Identify donor vehicle",
  reason: "No physical donor exists.",
  impact: "Instance verification remains unavailable.",
  requiredAction: "Identify donor vehicle.",
  priority: "Critical",
  source: "Tasks",
}];

afterEach(cleanup);

it("displays consolidated project metrics and keeps readiness gate details accessible", () => {
  render(<ProjectOverview health={health} assessment={assessment} readiness={readiness} blockers={blockers} />);

  const overview = screen.getByRole("region", { name: "Project Overview" });
  expect(within(overview).getAllByText("Research Phase")).toHaveLength(2);
  expect(within(overview).getByText("55%")).toBeTruthy();
  expect(within(overview).getByText("43%")).toBeTruthy();
  expect(within(overview).getByText("30%")).toBeTruthy();
  expect(within(overview).getByText("2")).toBeTruthy();
  expect(screen.getByText("Collect evidence: VIN/build information")).toBeTruthy();
  expect(screen.getByText(/Readiness gate and blocker details/)).toBeTruthy();
});

it("uses the same summary component in compact package/workspace contexts", () => {
  const navigate = vi.fn();
  render(<ProjectOverview health={health} assessment={assessment} readiness={readiness} blockers={blockers} compact onNavigate={navigate} />);
  fireEvent.click(screen.getByRole("button", { name: "Open Evidence Workspace" }));
  expect(navigate).toHaveBeenCalledWith("evidence");
  const gateSummary = screen.getByText(/Readiness gate and blocker details/);
  expect(gateSummary.closest("details")?.open).toBe(false);
});