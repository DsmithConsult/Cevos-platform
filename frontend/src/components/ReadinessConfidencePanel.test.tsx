// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ReadinessConfidencePanel, { type ReadinessDestination } from "./ReadinessConfidencePanel";
import type { ReadinessConfidenceAssessment } from "../services/readinessConfidence";

afterEach(cleanup);

const assessment: ReadinessConfidenceAssessment = {
  readinessScore: 42.6,
  engineeringConfidence: 28.5,
  coverage: {
    totalRequirements: 17,
    supportedRequirements: 5,
    unsupportedRequirements: 12,
    percentage: 29,
  },
  evidenceQuality: 31.2,
  verifiedRequirements: 18.4,
  checklistCompletion: 54,
  dependencyCompletion: 75,
  openBlockerCount: 3,
  blockerPenalty: 7.5,
  gapAnalysis: {
    highestImpactMissingEvidence: {
      requirementId: "vehicle-build",
      label: "VIN/build information",
      system: "Vehicle",
      impact: "Critical",
      blockerCount: 1,
    },
    highestImpactBlockedRequirement: null,
    readinessImprovementOpportunities: [],
  },
  recommendations: [{
    id: "evidence:vehicle-build",
    kind: "Evidence",
    title: "Collect evidence: VIN/build information",
    action: "Record and verify the build record.",
    reason: "Critical-impact requirement is unsupported.",
    source: "Traceability",
    requirementId: "vehicle-build",
    priority: "Critical",
    readinessGain: 4.2,
    confidenceGain: 5.1,
    blockerRemovalImpact: 3,
    missingEvidenceImpact: 3,
    valueScore: 72.4,
  }],
};

describe("ReadinessConfidencePanel", () => {
  it("renders all six decision widgets and metric context", () => {
    render(<ReadinessConfidencePanel assessment={assessment} />);

    expect(screen.getByText("Readiness Score")).toBeTruthy();
    expect(screen.getByText("Engineering Confidence")).toBeTruthy();
    expect(screen.getByText("Evidence Coverage")).toBeTruthy();
    expect(screen.getByText("Open Blockers")).toBeTruthy();
    expect(screen.getByText("Top Gap")).toBeTruthy();
    expect(screen.getByText("Highest Value Next Action")).toBeTruthy();
    expect(screen.getByText("43%")).toBeTruthy();
    expect(screen.getByText("5 supported · 12 unsupported of 17 requirements")).toBeTruthy();
    expect(screen.getByText("VIN/build information")).toBeTruthy();
    expect(screen.getByText("Impact: Critical-impact requirement is unsupported.")).toBeTruthy();
    expect(screen.getByText("Destination: Evidence Workspace")).toBeTruthy();
  });

  it("routes evidence recommendations to the Evidence workspace", () => {
    const destinations: ReadinessDestination[] = [];
    const navigate = vi.fn((destination: ReadinessDestination) => destinations.push(destination));
    render(<ReadinessConfidencePanel assessment={assessment} onNavigate={navigate} />);

    fireEvent.click(screen.getByRole("button", { name: "Open Evidence Workspace" }));
    expect(destinations).toEqual(["evidence"]);
  });

  it("shows unavailable coverage without inventing requirements", () => {
    render(<ReadinessConfidencePanel assessment={{
      ...assessment,
      readinessScore: 50,
      engineeringConfidence: null,
      coverage: { totalRequirements: 0, supportedRequirements: 0, unsupportedRequirements: 0, percentage: null },
      evidenceQuality: null,
      verifiedRequirements: null,
      gapAnalysis: {
        highestImpactMissingEvidence: null,
        highestImpactBlockedRequirement: null,
        readinessImprovementOpportunities: [],
      },
      recommendations: [],
    }} />);

    expect(screen.getAllByText("N/A")).toHaveLength(2);
    expect(screen.getByText("No open evidence or requirement gaps.")).toBeTruthy();
    expect(screen.getByText("No scored actions remain.")).toBeTruthy();
  });
});