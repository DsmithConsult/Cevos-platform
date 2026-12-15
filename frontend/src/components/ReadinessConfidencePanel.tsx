import type { ReadinessConfidenceAssessment, ReadinessRecommendation } from "../services/readinessConfidence";

export type ReadinessDestination = "evidence" | "tasks" | "bom" | "procurement" | "report";

interface ReadinessConfidencePanelProps {
  assessment: ReadinessConfidenceAssessment;
  onNavigate?: (destination: ReadinessDestination) => void;
}

const formatPercent = (value: number | null): string => (
  value == null ? "N/A" : `${Math.round(value)}%`
);

const formatGain = (value: number): string => `+${value.toFixed(1)} pts`;

const getRecommendationDestination = (recommendation: ReadinessRecommendation): ReadinessDestination => {
  if (recommendation.kind === "Evidence" || recommendation.kind === "Verification") return "evidence";
  if (recommendation.source === "Tasks") return "tasks";
  if (recommendation.source === "BOM") return "bom";
  if (recommendation.source === "Procurement") return "procurement";
  if (recommendation.source === "Traceability") return "evidence";
  return "report";
};

const DESTINATION_LABELS: Readonly<Record<ReadinessDestination, string>> = Object.freeze({
  evidence: "Evidence Workspace",
  tasks: "Task Management",
  bom: "BOM Management",
  procurement: "Procurement Workspace",
  report: "Project Report",
});

const getTopGap = (assessment: ReadinessConfidenceAssessment) => (
  assessment.gapAnalysis.highestImpactMissingEvidence
  ?? assessment.gapAnalysis.highestImpactBlockedRequirement
);

export default function ReadinessConfidencePanel({
  assessment,
  onNavigate,
}: ReadinessConfidencePanelProps) {
  const topGap = getTopGap(assessment);
  const nextAction = assessment.recommendations[0] ?? null;
  const actionDestination = nextAction ? getRecommendationDestination(nextAction) : null;

  return (
    <section className="readiness-confidence-panel" aria-labelledby="readiness-confidence-heading">
      <header className="readiness-confidence-heading">
        <div>
          <p className="vehicle-details-eyebrow">Derived engineering indicators</p>
          <h3 id="readiness-confidence-heading">Readiness &amp; Confidence</h3>
        </div>
        <p className="readiness-confidence-disclaimer">
          Planning estimates only; they do not establish fitment, safety, validation, or engineering approval.
        </p>
      </header>

      <div className="readiness-confidence-grid">
        <article className="readiness-confidence-card">
          <h4>Readiness Score</h4>
          <strong>{formatPercent(assessment.readinessScore)}</strong>
          <small>Checklist, evidence, dependency completion, and blocker-adjusted</small>
        </article>
        <article className="readiness-confidence-card">
          <h4>Engineering Confidence</h4>
          <strong>{formatPercent(assessment.engineeringConfidence)}</strong>
          <small>Evidence support, source quality, and verification state</small>
        </article>
        <article className="readiness-confidence-card">
          <h4>Evidence Coverage</h4>
          <strong>{formatPercent(assessment.coverage.percentage)}</strong>
          <small>{assessment.coverage.totalRequirements > 0
            ? `${assessment.coverage.supportedRequirements} supported · ${assessment.coverage.unsupportedRequirements} unsupported of ${assessment.coverage.totalRequirements} requirements`
            : "No applicable evidence template"}</small>
        </article>
        <article className="readiness-confidence-card">
          <h4>Open Blockers</h4>
          <strong>{assessment.openBlockerCount}</strong>
          <small>{assessment.blockerPenalty.toFixed(1)}% open-blocker adjustment</small>
        </article>
        <article className="readiness-confidence-card readiness-confidence-gap">
          <h4>Top Gap</h4>
          {topGap ? (
            <>
              <strong>{topGap.label}</strong>
              <small>{topGap.impact ?? "Medium"} impact · {topGap.blockerCount > 0 ? "Blocked requirement" : "Evidence unsupported"}</small>
              {onNavigate && (
                <button type="button" onClick={() => onNavigate("evidence")}>Review evidence</button>
              )}
            </>
          ) : <p>No open evidence or requirement gaps.</p>}
        </article>
        <article className="readiness-confidence-card readiness-confidence-next-action">
          <h4>Highest Value Next Action</h4>
          {nextAction ? (
            <>
              <strong>{nextAction.title}</strong>
              <small>
                {formatGain(nextAction.readinessGain)} readiness · {formatGain(nextAction.confidenceGain)} confidence
              </small>
              <small>Impact: {nextAction.reason}</small>
              {actionDestination && <small>Destination: {DESTINATION_LABELS[actionDestination]}</small>}
              <button
                type="button"
                onClick={() => actionDestination && onNavigate?.(actionDestination)}
                disabled={!onNavigate}
              >
                {actionDestination ? `Open ${DESTINATION_LABELS[actionDestination]}` : "Open action"}
              </button>
            </>
          ) : <p>No scored actions remain.</p>}
        </article>
      </div>
      <p className="readiness-confidence-method-note">
        Action gains are estimates based on recorded project state and are not guaranteed outcomes.
      </p>
    </section>
  );
}