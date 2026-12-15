// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import ProjectHealthDashboard from "./ProjectHealthDashboard";
import {
  PROJECT_HEALTH_CALIBRATION_STATUS,
  PROJECT_HEALTH_METHODOLOGY_VERSION,
  type ProjectHealth,
} from "../services/projectHealth";
import type { ReadinessConfidenceAssessment } from "../services/readinessConfidence";
import type { ProjectHealthRevisionPoint } from "../services/projectHealth";

afterEach(cleanup);

const health: ProjectHealth = {
  methodologyVersion: PROJECT_HEALTH_METHODOLOGY_VERSION,
  calibrationStatus: PROJECT_HEALTH_CALIBRATION_STATUS,
  readiness: 55,
  confidence: 40,
  coverage: 30,
  risk: 62,
  blockers: 3,
  nextBestAction: "Verify pack dimensions",
  systems: ["Battery", "Powertrain", "Cooling", "HV Safety", "Procurement", "Installation"].map((name) => ({
    name: name as ProjectHealth["systems"][number]["name"],
    score: name === "Cooling" ? 0 : 55,
    status: name === "Cooling" ? "warning" : "warning",
    basis: name === "Cooling" ? "No mapped project data yet" : "Evidence · checklist",
    drivers: [],
  })),
  riskLevel: "High",
  confidenceAvailable: true,
  coverageAvailable: true,
  riskFactors: {
    blockerSeverity: 70,
    missingEvidence: 60,
    unsupportedRequirements: 45,
    incompleteDependencies: 30,
  },
  explainability: { riskFactors: [] },
};

const assessment: ReadinessConfidenceAssessment = {
  readinessScore: 55,
  engineeringConfidence: 40,
  coverage: { totalRequirements: 10, supportedRequirements: 3, unsupportedRequirements: 7, percentage: 30 },
  evidenceQuality: 35,
  verifiedRequirements: 20,
  checklistCompletion: 60,
  dependencyCompletion: 70,
  openBlockerCount: 3,
  blockerPenalty: 7.5,
  gapAnalysis: {
    highestImpactMissingEvidence: null,
    highestImpactBlockedRequirement: null,
    readinessImprovementOpportunities: [],
  },
  recommendations: [],
};

const timeline: ProjectHealthRevisionPoint[] = [
  { methodologyVersion: PROJECT_HEALTH_METHODOLOGY_VERSION, calibrationStatus: PROJECT_HEALTH_CALIBRATION_STATUS, revision: 1, revisionId: "revision-1", savedAt: "2026-12-01T10:00:00.000Z", readiness: 45, confidence: 25, coverage: 10 },
  { methodologyVersion: PROJECT_HEALTH_METHODOLOGY_VERSION, calibrationStatus: PROJECT_HEALTH_CALIBRATION_STATUS, revision: 2, revisionId: "revision-2", savedAt: "2026-12-02T10:00:00.000Z", readiness: 55, confidence: 40, coverage: 30 },
];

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

describe("ProjectHealthDashboard", () => {
  it("displays project risk, all six system-health states, and revision trends together", () => {
    render(<ProjectHealthDashboard health={health} assessment={assessment} timeline={timeline} readiness={readiness} blockers={[]} />);

    expect(screen.getByRole("heading", { name: "Project Health Dashboard" })).toBeTruthy();
    expect(screen.getByText(`Scoring method v${PROJECT_HEALTH_METHODOLOGY_VERSION}`)).toBeTruthy();
    expect(screen.getByText(`Calibration status: ${PROJECT_HEALTH_CALIBRATION_STATUS}`)).toBeTruthy();
    expect(screen.getByText(new RegExp(`scoring method v${PROJECT_HEALTH_METHODOLOGY_VERSION}`))).toBeTruthy();
    expect(screen.getByText("62% · High")).toBeTruthy();
    expect(screen.getByText("3 open blockers")).toBeTruthy();
    for (const name of ["Battery", "Powertrain", "Cooling", "HV Safety", "Procurement", "Installation"]) {
      expect(screen.getAllByText(name).length).toBeGreaterThan(0);
    }
    expect(screen.getByText(/No mapped project data yet/)).toBeTruthy();
    expect(screen.getByText("Readiness trend")).toBeTruthy();
    expect(screen.getByText("Confidence trend")).toBeTruthy();
    expect(screen.getByText("Coverage trend")).toBeTruthy();
    expect(screen.getByText("Revision 1")).toBeTruthy();
    expect(screen.getByText("Revision 2")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Explainability & Evidence Review" })).toBeTruthy();
  });

  it("shows an empty state when no saved revisions exist", () => {
    render(<ProjectHealthDashboard health={health} assessment={assessment} timeline={[]} readiness={readiness} blockers={[]} />);
    expect(screen.getByText("Save a project revision to begin tracking health trends.")).toBeTruthy();
  });

  it("renders a trend marker when only one revision is available", () => {
    const { container } = render(<ProjectHealthDashboard health={health} assessment={assessment} timeline={[timeline[0]]} readiness={readiness} blockers={[]} />);
    expect(container.querySelectorAll(".readiness-timeline-chart circle")).toHaveLength(3);
  });
});