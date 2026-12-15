import { useState } from "react";
import type { ReadinessConfidenceAssessment, ReadinessRecommendation } from "../services/readinessConfidence";
import type {
  ProjectHealth,
  ProjectHealthDestination,
  ProjectHealthReviewItem,
  ProjectHealthRiskExplanation,
  SystemHealth,
  SystemHealthDriver,
} from "../services/projectHealth";

interface ProjectHealthExplainabilityWorkbenchProps {
  health: ProjectHealth;
  assessment: ReadinessConfidenceAssessment;
  onNavigate?: (destination: ProjectHealthDestination) => void;
}

type WorkbenchTab = "risk" | "actions" | `system:${SystemHealth["name"]}`;

const DESTINATION_LABELS: Readonly<Record<ProjectHealthDestination, string>> = Object.freeze({
  evidence: "Evidence Workspace",
  tasks: "Task Management",
  bom: "BOM Management",
  procurement: "Procurement Workspace",
  report: "Project Report",
});

const recommendationDestination = (recommendation: ReadinessRecommendation): ProjectHealthDestination => {
  if (recommendation.kind === "Evidence" || recommendation.kind === "Verification") return "evidence";
  if (recommendation.source === "Tasks") return "tasks";
  if (recommendation.source === "BOM") return "bom";
  if (recommendation.source === "Procurement") return "procurement";
  return "evidence";
};

const RiskRecord = ({
  item,
  onNavigate,
}: {
  item: ProjectHealthReviewItem;
  onNavigate?: (destination: ProjectHealthDestination) => void;
}) => (
  <li className="health-explainability-record">
    <div>
      <div className="health-explainability-record-title">
        <strong>{item.title}</strong>
        <span className="health-explainability-kind">{item.kind}</span>
      </div>
      <p>{item.detail}</p>
      <small>Status: {item.status}{item.priority ? ` · Priority: ${item.priority}` : ""}</small>
    </div>
    {onNavigate && (
      <button type="button" onClick={() => onNavigate(item.destination)}>
        Review {DESTINATION_LABELS[item.destination]}
      </button>
    )}
  </li>
);

const DriverDetails = ({
  driver,
  onNavigate,
}: {
  driver: SystemHealthDriver;
  onNavigate?: (destination: ProjectHealthDestination) => void;
}) => (
  <section className="health-explainability-driver" aria-label={`${driver.label} score contribution`}>
    <header>
      <strong>{driver.label}</strong>
      <span>{Math.round(driver.score)}% input · {driver.weightShare.toFixed(1)}% weight · {driver.contribution.toFixed(1)} points</span>
    </header>
    {driver.records.length ? (
      <ul>{driver.records.map((item) => <RiskRecord item={item} key={item.id} onNavigate={onNavigate} />)}</ul>
    ) : <p className="health-explainability-empty">No project records map to this score input yet.</p>}
  </section>
);

const RiskFactorDetails = ({
  factor,
  onNavigate,
}: {
  factor: ProjectHealthRiskExplanation;
  onNavigate?: (destination: ProjectHealthDestination) => void;
}) => (
  <section className="health-explainability-driver" aria-label={`${factor.label} risk contribution`}>
    <header>
      <strong>{factor.label}</strong>
      <span>{Math.round(factor.score)}% factor · {factor.weight}% risk weight · {(factor.score * factor.weight / 100).toFixed(1)} risk points</span>
    </header>
    {factor.records.length ? (
      <ul>{factor.records.map((item) => <RiskRecord item={item} key={item.id} onNavigate={onNavigate} />)}</ul>
    ) : <p className="health-explainability-empty">No records currently contribute to this risk factor.</p>}
  </section>
);

const RecommendationDetails = ({
  recommendation,
  onNavigate,
}: {
  recommendation: ReadinessRecommendation;
  onNavigate?: (destination: ProjectHealthDestination) => void;
}) => {
  const destination = recommendationDestination(recommendation);
  return (
    <li className="health-explainability-record health-explainability-action">
      <div>
        <div className="health-explainability-record-title">
          <strong>{recommendation.title}</strong>
          <span className="health-explainability-kind">{recommendation.priority} · value {recommendation.valueScore.toFixed(1)}</span>
        </div>
        <p>{recommendation.action}</p>
        <small>
          +{recommendation.readinessGain.toFixed(1)} readiness points · +{recommendation.confidenceGain.toFixed(1)} confidence points
        </small>
        <p className="health-explainability-impact">Impact: {recommendation.reason}</p>
        <small>Destination: {DESTINATION_LABELS[destination]}</small>
      </div>
      {onNavigate && (
        <button type="button" onClick={() => onNavigate(destination)}>
          Open {DESTINATION_LABELS[destination]}
        </button>
      )}
    </li>
  );
};

export default function ProjectHealthExplainabilityWorkbench({
  health,
  assessment,
  onNavigate,
}: ProjectHealthExplainabilityWorkbenchProps) {
  const [activeTab, setActiveTab] = useState<WorkbenchTab>("risk");
  const [expanded, setExpanded] = useState(false);
  const activeSystem = activeTab.startsWith("system:")
    ? health.systems.find((system) => `system:${system.name}` === activeTab) ?? null
    : null;

  return (
    <section className="health-explainability-workbench" aria-labelledby="health-explainability-heading">
      <header className="health-explainability-header">
        <div>
          <h4 id="health-explainability-heading">Explainability &amp; Evidence Review</h4>
          <p>Trace health indicators to supporting project records.</p>
        </div>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="health-explainability-body"
          onClick={() => setExpanded((current) => !current)}
        >
          {expanded ? "Hide review details" : "Explain scores"}
        </button>
      </header>
      {expanded && <div id="health-explainability-body" className="health-explainability-body">
        <div className="health-explainability-tabs" role="tablist" aria-label="Health explanation scope">
          <button type="button" role="tab" aria-selected={activeTab === "risk"} onClick={() => setActiveTab("risk")}>Risk factors</button>
          {health.systems.map((system) => {
            const tab = `system:${system.name}` as const;
            return <button type="button" role="tab" aria-selected={activeTab === tab} key={system.name} onClick={() => setActiveTab(tab)}>{system.name}</button>;
          })}
          <button type="button" role="tab" aria-selected={activeTab === "actions"} onClick={() => setActiveTab("actions")}>Next actions</button>
        </div>

        <div className="health-explainability-content" role="tabpanel">
          {activeTab === "risk" && (
            <>
              <p className="health-explainability-summary">Current project risk: <strong>{health.risk}% · {health.riskLevel}</strong></p>
              {health.explainability.riskFactors.map((factor) => <RiskFactorDetails factor={factor} key={factor.id} onNavigate={onNavigate} />)}
            </>
          )}
          {activeSystem && (
            <>
              <p className="health-explainability-summary">
                {activeSystem.name}: <strong>{Math.round(activeSystem.score)}% · {activeSystem.status}</strong>
              </p>
              {activeSystem.drivers.length
                ? activeSystem.drivers.map((driver) => <DriverDetails driver={driver} key={driver.id} onNavigate={onNavigate} />)
                : <p className="health-explainability-empty">No mapped project records are available for this system.</p>}
            </>
          )}
          {activeTab === "actions" && (
            assessment.recommendations.length ? (
              <ol className="health-explainability-actions">
                {assessment.recommendations.slice(0, 5).map((recommendation) => (
                  <RecommendationDetails recommendation={recommendation} key={recommendation.id} onNavigate={onNavigate} />
                ))}
              </ol>
            ) : <p className="health-explainability-empty">No scored next actions are available from the current project records.</p>
          )}
        </div>
      </div>}
    </section>
  );
}