import type { ReadinessConfidenceAssessment } from "../services/readinessConfidence";
import type { ProjectHealth, ProjectHealthRevisionPoint } from "../services/projectHealth";
import type { ReadinessDestination } from "./ReadinessConfidencePanel";
import ProjectHealthExplainabilityWorkbench from "./ProjectHealthExplainabilityWorkbench";
import ProjectOverview from "./ProjectOverview";

interface ProjectHealthDashboardProps {
  health: ProjectHealth;
  assessment: ReadinessConfidenceAssessment;
  timeline: ProjectHealthRevisionPoint[];
  readiness: Parameters<typeof ProjectOverview>[0]["readiness"];
  blockers: Parameters<typeof ProjectOverview>[0]["blockers"];
  onAdvance?: () => void;
  onNavigate?: (destination: ReadinessDestination) => void;
}

type TrendMetric = "readiness" | "confidence" | "coverage";

const TREND_SERIES: Array<{ key: TrendMetric; label: string; className: string }> = [
  { key: "readiness", label: "Readiness trend", className: "health-trend-readiness" },
  { key: "confidence", label: "Confidence trend", className: "health-trend-confidence" },
  { key: "coverage", label: "Coverage trend", className: "health-trend-coverage" },
];

const formatPercent = (value: number | null): string => value == null ? "N/A" : `${Math.round(value)}%`;

const trendPoints = (timeline: ProjectHealthRevisionPoint[], metric: TrendMetric): string => (
  timeline.flatMap((point, index) => {
    const value = point[metric];
    if (value == null) return [];
    const x = timeline.length === 1 ? 50 : index / (timeline.length - 1) * 100;
    const y = 100 - value;
    return [`${x},${y}`];
  }).join(" ")
);

export default function ProjectHealthDashboard({
  health,
  assessment,
  timeline,
  readiness,
  blockers,
  onAdvance,
  onNavigate,
}: ProjectHealthDashboardProps) {
  return (
    <section className="project-health-dashboard" aria-labelledby="project-health-heading">
      <header className="project-health-header">
        <div>
          <p className="vehicle-details-eyebrow">Program overview</p>
          <h3 id="project-health-heading">Project Health Dashboard</h3>
        </div>
        <div className="project-health-header-meta">
          <span className="project-health-method-version">Scoring method v{health.methodologyVersion}</span>
          <span className="project-health-calibration-status">Calibration status: {health.calibrationStatus}</span>
          <span className={`project-risk-status project-risk-${health.riskLevel.toLowerCase()}`}>
            {health.riskLevel} Risk
          </span>
        </div>
      </header>

      <ProjectOverview
        health={health}
        assessment={assessment}
        readiness={readiness}
        blockers={blockers}
        onAdvance={onAdvance}
        onNavigate={onNavigate}
      />

      <section className="project-risk-panel" aria-labelledby="project-risk-heading">
        <div className="project-risk-summary">
          <div>
            <h4 id="project-risk-heading">Project Risk</h4>
            <strong>{health.risk}% · {health.riskLevel}</strong>
            <small>Composite of blockers, missing and unsupported evidence, and incomplete dependencies</small>
          </div>
          <span className={`project-risk-status project-risk-${health.riskLevel.toLowerCase()}`}>
            {health.blockers} open {health.blockers === 1 ? "blocker" : "blockers"}
          </span>
        </div>
        <dl className="project-risk-factors">
          <div><dt>Blocker severity</dt><dd>{Math.round(health.riskFactors.blockerSeverity)}%</dd></div>
          <div><dt>Missing evidence</dt><dd>{Math.round(health.riskFactors.missingEvidence)}%</dd></div>
          <div><dt>Unsupported requirements</dt><dd>{Math.round(health.riskFactors.unsupportedRequirements)}%</dd></div>
          <div><dt>Incomplete dependencies</dt><dd>{Math.round(health.riskFactors.incompleteDependencies)}%</dd></div>
        </dl>
      </section>

      <section className="system-health-panel" aria-labelledby="system-health-heading">
        <header>
          <div>
            <h4 id="system-health-heading">System Health</h4>
            <p>Progress is based on available evidence, checklist, tasks, BOM, and procurement records.</p>
          </div>
          <ul className="system-health-legend" aria-label="System health status legend">
            <li><span className="system-health-dot system-health-healthy" />Healthy</li>
            <li><span className="system-health-dot system-health-warning" />Warning</li>
            <li><span className="system-health-dot system-health-critical" />Critical</li>
          </ul>
        </header>
        <div className="system-health-grid">
          {health.systems.map((system) => (
            <article className={`system-health-item system-health-${system.status}`} key={system.name}>
              <div className="system-health-item-heading">
                <strong>{system.name}</strong>
                <span>{system.status}</span>
              </div>
              <progress
                aria-label={`${system.name} progress`}
                max="100"
                value={system.score}
              />
              <small>{Math.round(system.score)}% · {system.basis}</small>
            </article>
          ))}
        </div>
      </section>

      <ProjectHealthExplainabilityWorkbench
        health={health}
        assessment={assessment}
        onNavigate={onNavigate}
      />

      <section className="readiness-timeline" aria-labelledby="readiness-timeline-heading">
        <header>
          <div>
            <h4 id="readiness-timeline-heading">Readiness Timeline</h4>
            <p>Derived from saved revisions with scoring method v{health.methodologyVersion} ({health.calibrationStatus}); no health metrics are persisted.</p>
          </div>
          <ul className="readiness-timeline-legend">
            {TREND_SERIES.map((series) => <li className={series.className} key={series.key}>{series.label}</li>)}
          </ul>
        </header>
        {timeline.length === 0 ? (
          <p className="readiness-timeline-empty">Save a project revision to begin tracking health trends.</p>
        ) : (
          <>
            <svg
              className="readiness-timeline-chart"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              role="img"
              aria-label="Readiness, confidence, and evidence coverage across saved project revisions"
            >
              <title>Project health trends across saved revisions</title>
              {[25, 50, 75].map((level) => (
                <line key={level} x1="0" x2="100" y1={100 - level} y2={100 - level} />
              ))}
              {TREND_SERIES.map((series) => (
                <g key={series.key}>
                  <polyline
                    className={series.className}
                    points={trendPoints(timeline, series.key)}
                  />
                  {timeline.map((point, index) => {
                    const value = point[series.key];
                    if (value == null) return null;
                    return (
                      <circle
                        className={series.className}
                        key={`${series.key}-${point.revision}`}
                        cx={timeline.length === 1 ? 50 : index / (timeline.length - 1) * 100}
                        cy={100 - value}
                        r="1.2"
                      />
                    );
                  })}
                </g>
              ))}
            </svg>
            <ol className="readiness-timeline-revisions">
              {timeline.map((point) => (
                <li key={point.revisionId ?? point.revision}>
                  <strong>Revision {point.revision}</strong>
                  <time dateTime={point.savedAt}>{point.savedAt ? new Date(point.savedAt).toLocaleDateString() : "Date unavailable"}</time>
                  <span>Readiness {formatPercent(point.readiness)}</span>
                  <span>Confidence {formatPercent(point.confidence)}</span>
                  <span>Coverage {formatPercent(point.coverage)}</span>
                </li>
              ))}
            </ol>
          </>
        )}
      </section>
    </section>
  );
}