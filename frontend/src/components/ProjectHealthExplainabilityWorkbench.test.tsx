// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ProjectHealthExplainabilityWorkbench from "./ProjectHealthExplainabilityWorkbench";
import {
  PROJECT_HEALTH_CALIBRATION_STATUS,
  PROJECT_HEALTH_METHODOLOGY_VERSION,
  type ProjectHealth,
} from "../services/projectHealth";
import type { ReadinessConfidenceAssessment } from "../services/readinessConfidence";

afterEach(cleanup);

const health: ProjectHealth = {
  methodologyVersion: PROJECT_HEALTH_METHODOLOGY_VERSION,
  calibrationStatus: PROJECT_HEALTH_CALIBRATION_STATUS,
  readiness: 42,
  confidence: 28,
  coverage: 30,
  risk: 65,
  blockers: 2,
  nextBestAction: "Collect evidence: Cooling loop routing",
  systems: [
    {
      name: "Cooling",
      score: 35,
      status: "critical",
      basis: "Thermal checklist · Cooling BOM",
      drivers: [{
        id: "Cooling:Thermal checklist",
        label: "Thermal checklist",
        score: 0,
        weightShare: 40,
        contribution: 0,
        records: [{
          id: "checklist:motor-cooling",
          kind: "Checklist",
          title: "Cooling requirements",
          status: "Unknown",
          detail: "Engineering checklist item motor-cooling.",
          destination: "evidence",
          relatedId: "motor-cooling",
        }],
      }],
    },
    {
      name: "Procurement",
      score: 40,
      status: "critical",
      basis: "Required-line quote coverage · Approved suppliers",
      drivers: [{
        id: "Procurement:Approved suppliers",
        label: "Approved suppliers",
        score: 0,
        weightShare: 30,
        contribution: 0,
        records: [{
          id: "quote:quote-1",
          kind: "Quote",
          title: "Q-104 Rev B",
          status: "Under Review",
          detail: "Thermal loop supplier · Cooling BOM · USD 1200",
          destination: "procurement",
          relatedId: "quote-1",
        }],
      }],
    },
  ],
  riskLevel: "High",
  confidenceAvailable: true,
  coverageAvailable: true,
  riskFactors: {
    blockerSeverity: 70,
    missingEvidence: 60,
    unsupportedRequirements: 45,
    incompleteDependencies: 30,
  },
  explainability: {
    riskFactors: [
      {
        id: "blockerSeverity",
        label: "Open blocker severity",
        score: 70,
        weight: 35,
        records: [{
          id: "blocker:cooling-review",
          kind: "Blocker",
          title: "Cooling loop routing review",
          status: "Critical",
          detail: "Routing is unresolved. Required action: Record engineer review.",
          priority: "Critical",
          destination: "tasks",
          relatedId: "cooling-review",
        }],
      },
      {
        id: "missingEvidence",
        label: "Missing evidence",
        score: 60,
        weight: 25,
        records: [{
          id: "requirement:cooling-routing",
          kind: "Requirement",
          title: "Cooling loop routing",
          status: "Missing Evidence",
          detail: "Critical-impact cooling requirement has no linked evidence record.",
          priority: "Critical",
          destination: "evidence",
          relatedId: "cooling-routing",
        }],
      },
    ],
  },
};

const assessment: ReadinessConfidenceAssessment = {
  readinessScore: 42,
  engineeringConfidence: 28,
  coverage: { totalRequirements: 10, supportedRequirements: 3, unsupportedRequirements: 7, percentage: 30 },
  evidenceQuality: 25,
  verifiedRequirements: 20,
  checklistCompletion: 48,
  dependencyCompletion: 60,
  openBlockerCount: 2,
  blockerPenalty: 8,
  gapAnalysis: {
    highestImpactMissingEvidence: null,
    highestImpactBlockedRequirement: null,
    readinessImprovementOpportunities: [],
  },
  recommendations: [{
    id: "evidence:cooling-routing",
    kind: "Evidence",
    title: "Collect evidence: Cooling loop routing",
    action: "Record and verify the approved routing drawing.",
    reason: "Critical-impact requirement is unsupported.",
    source: "Traceability",
    requirementId: "cooling-routing",
    priority: "Critical",
    readinessGain: 8,
    confidenceGain: 11,
    blockerRemovalImpact: 3,
    missingEvidenceImpact: 3,
    valueScore: 80,
  }],
};

describe("ProjectHealthExplainabilityWorkbench", () => {
  it("drills from risk and system drivers into their owning workspaces", () => {
    const navigate = vi.fn();
    render(<ProjectHealthExplainabilityWorkbench health={health} assessment={assessment} onNavigate={navigate} />);
    fireEvent.click(screen.getByRole("button", { name: "Explain scores" }));

    expect(screen.getByText("Cooling loop routing review")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Review Evidence Workspace" }));
    expect(navigate).toHaveBeenLastCalledWith("evidence");

    fireEvent.click(screen.getByRole("tab", { name: "Cooling" }));
    expect(screen.getByText("Thermal checklist")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Review Evidence Workspace" }));
    expect(navigate).toHaveBeenLastCalledWith("evidence");

    fireEvent.click(screen.getByRole("tab", { name: "Procurement" }));
    expect(screen.getByText("Q-104 Rev B")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Review Procurement Workspace" }));
    expect(navigate).toHaveBeenLastCalledWith("procurement");
  });

  it("explains recommendation gains and impact before routing to the next action", () => {
    const navigate = vi.fn();
    render(<ProjectHealthExplainabilityWorkbench health={health} assessment={assessment} onNavigate={navigate} />);
    fireEvent.click(screen.getByRole("button", { name: "Explain scores" }));
    fireEvent.click(screen.getByRole("tab", { name: "Next actions" }));

    expect(screen.getByText("+8.0 readiness points · +11.0 confidence points")).toBeTruthy();
    expect(screen.getByText("Impact: Critical-impact requirement is unsupported.")).toBeTruthy();
    expect(screen.getByText("Destination: Evidence Workspace")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Open Evidence Workspace" }));
    expect(navigate).toHaveBeenCalledWith("evidence");
  });
});
