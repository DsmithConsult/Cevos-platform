import type { ReadinessConfidenceAssessment } from "../services/readinessConfidence";
import type { ProjectHealth, ProjectHealthDestination } from "../services/projectHealth";
import type { ReadinessDestination } from "./ReadinessConfidencePanel";
import ProjectStatusCard from "./ProjectStatusCard";

interface ProjectOverviewProps {
  health?: ProjectHealth | null;
  assessment?: ReadinessConfidenceAssessment | null;
  blockers?: ProjectOverviewBlocker[];
  readiness: {
    currentStage: string;
    nextStage: string | null;
    requirementsToAdvance: string[];
    advancementBlockers: ProjectOverviewBlocker[];
    blockingItems: ProjectOverviewBlocker[];
    canAdvance: boolean;
    missingRequirements: string[];
    recommendedActions: Array<{ title: string; action: string; reason: string; blockerId: string | null }>;
  };
  onAdvance?: () => void;
  onNavigate?: (destination: ReadinessDestination) => void;
  compact?: boolean;
}

interface ProjectOverviewBlocker {
  id: string;
  title: string;
  reason: string;
  impact: string;
  requiredAction: string;
  priority: string;
  source: string;
  stage?: string;
}

const formatPercent = (value: number | null, available = true): string => (
  !available || value == null ? "N/A" : `${Math.round(value)}%`
);

const destinationFor = (health: ProjectHealth): ReadinessDestination => {
  const action = health.nextBestAction.toLowerCase();
  if (/evidence|verify|verification|source|documentation/.test(action)) return "evidence";
  if (/task|acquisition|install|review/.test(action)) return "tasks";
  if (/bom|part|component/.test(action)) return "bom";
  if (/supplier|quote|procurement/.test(action)) return "procurement" as ProjectHealthDestination;
  return "report";
};

export default function ProjectOverview({
  health,
  assessment,
  readiness,
  blockers,
  onAdvance,
  onNavigate,
  compact = false,
}: ProjectOverviewProps) {
  const projectBlockers = blockers ?? [];
  const summaryMetrics = health ? [
    { label: "Readiness", value: formatPercent(health.readiness) },
    { label: "Confidence", value: formatPercent(health.confidence, health.confidenceAvailable) },
    {
      label: "Coverage",
      value: formatPercent(health.coverage, health.coverageAvailable),
      detail: assessment
        ? assessment.coverage.totalRequirements > 0
          ? `${assessment.coverage.supportedRequirements} supported · ${assessment.coverage.unsupportedRequirements} unsupported of ${assessment.coverage.totalRequirements} requirements`
          : "No applicable evidence template"
        : "Requirement coverage details unavailable.",
    },
    { label: "Open Blockers", value: String(health.blockers) },
  ] : [{ label: "Open Blockers", value: String(projectBlockers.length) }];
  const nextBestAction = health?.nextBestAction || readiness.recommendedActions[0]?.action || "No prioritized action available";
  const firstAction = assessment?.recommendations[0];
  const firstBlocker = blockers?.find((blocker) => blocker.id === readiness.recommendedActions[0]?.blockerId);
  const actionDestination = health
    ? destinationFor(health)
    : firstBlocker?.source === "Tasks" ? "tasks"
      : firstBlocker?.source === "BOM" ? "bom"
        : firstBlocker?.source === "Traceability" ? "evidence"
          : firstBlocker?.source === "Procurement" ? "procurement"
            : "report";

  return (
    <section className={`project-overview${compact ? " project-overview-compact" : ""}`} aria-labelledby="project-overview-heading">
      <header className="project-overview-header">
        <div>
          <p className="vehicle-details-eyebrow">Program Overview</p>
          <h3 id="project-overview-heading">Project Overview</h3>
        </div>
        <div className="project-overview-stage">
          <span>Project Stage</span>
          <strong>{readiness.currentStage}</strong>
          {readiness.nextStage && <small>Next: {readiness.nextStage}</small>}
        </div>
      </header>

      <dl className="project-overview-metrics">
        {summaryMetrics.map((metric) => (
          <div key={metric.label}>
            <dt>{metric.label}</dt>
            <dd>
              {metric.value}
              {metric.detail && <small>{metric.detail}</small>}
            </dd>
          </div>
        ))}
      </dl>

      <section className="project-overview-action" aria-labelledby={compact ? undefined : "project-overview-action-heading"}>
        {!compact && <h4 id="project-overview-action-heading">Highest Value Action</h4>}
        <strong>{nextBestAction}</strong>
        {firstAction && (
          <small>
            +{firstAction.readinessGain.toFixed(1)} readiness points ·
            {" "}+{firstAction.confidenceGain.toFixed(1)} confidence points ·
            {" "}{firstAction.reason}
          </small>
        )}
        {onNavigate && (
          <button type="button" onClick={() => onNavigate(actionDestination)}>
            Open {actionDestination === "evidence" ? "Evidence Workspace"
              : actionDestination === "tasks" ? "Task Management"
                : actionDestination === "bom" ? "BOM Management"
                  : actionDestination === "procurement" ? "Procurement Workspace" : "Project Report"}
          </button>
        )}
      </section>

      <details className="project-overview-gate">
        <summary>Readiness gate and blocker details · {projectBlockers.length} open</summary>
        <ProjectStatusCard readiness={readiness} blockers={projectBlockers} onAdvance={onAdvance} />
      </details>
    </section>
  );
}