import React, { useState } from "react";
import { calculateEngineeringCompletion } from "../services/engineeringCompletion";
import {
  analyzeEvidenceGaps,
  getRequirementTemplate,
  isQx60Vehicle,
} from "../services/engineeringTraceability";
import { calculateReadinessConfidence } from "../services/readinessConfidence";
import { getConversionInputProvenance } from "../services/conversionInputProvenance";
import {
  calculateProjectHealth,
  calculateProjectHealthTimeline,
} from "../services/projectHealth";
import ProjectHealthDashboard from "./ProjectHealthDashboard";
import InputProvenancePanel from "./InputProvenancePanel";

export default function BuildReadinessDashboard({ build, onNavigate, revisionHistory = [] }) {
  const [expanded, setExpanded] = useState(false);
  const hasSelection = Boolean(build.selectedVehicle && build.selectedBattery && build.selectedMotor);
  const completion = hasSelection ? calculateEngineeringCompletion(build.engineeringCompletionEntries) : null;
  const isQx60 = isQx60Vehicle(build.selectedVehicle);
  const evidenceRecords = build.engineeringTraceabilityRecords ?? [];
  const traceability = isQx60
    ? analyzeEvidenceGaps(getRequirementTemplate(), evidenceRecords)
    : null;
  const readinessConfidence = calculateReadinessConfidence({
    requirements: traceability?.requirements ?? null,
    checklistCompletion: completion?.percentage ?? null,
    tasks: build.conversionTasks ?? [],
    blockers: build.projectBlockers ?? [],
  });
  const projectHealth = calculateProjectHealth({
    assessment: readinessConfidence,
    requirements: traceability?.requirements ?? null,
    blockers: build.projectBlockers ?? [],
    tasks: build.conversionTasks ?? [],
    completionEntries: build.engineeringCompletionEntries ?? {},
    bom: build.projectBom ?? [],
    bomLines: build.projectBomLines ?? [],
    suppliers: build.suppliers ?? [],
    quotes: build.quotes ?? [],
  });
  const healthTimeline = calculateProjectHealthTimeline(revisionHistory);
  const inputProvenance = getConversionInputProvenance({
    vehicle: build.selectedVehicle,
    battery: build.selectedBattery,
    motor: build.selectedMotor,
    engineeringTraceabilityRecords: evidenceRecords,
    traceability,
    completionEntries: build.engineeringCompletionEntries ?? {},
    weightBalanceInputs: build.weightBalanceInputs,
    weightBalanceEstimate: build.weightBalanceEstimate,
    rangeInputs: build.rangeInputs,
    rangeEstimate: build.rangeEstimate,
    conversionCostInputs: build.conversionCostInputs,
    conversionCostEstimate: build.conversionCostEstimate,
    compatibilityAssessment: build.compatibilityAssessment,
    readinessConfidence,
    projectHealth,
    tasks: build.conversionTasks,
    projectBom: build.projectBom,
    projectBomLines: build.projectBomLines,
    suppliers: build.suppliers,
    quotes: build.quotes,
    blockers: build.projectBlockers,
    conflictDispositions: build.conflictDispositions,
  });

  return (
    <section className="build-readiness-dashboard" aria-labelledby="build-readiness-heading">
      <h2 id="build-readiness-heading">Build Readiness Dashboard</h2>
      <div className="readiness-status-bar">
        <div>
          {!build.selectedVehicle ? (
            <p>Choose a vehicle or load the QX60 reference build to begin.</p>
          ) : (
            <>
              <strong>{build.readinessEvaluation.currentStage}</strong>
              <span>
                {completion?.readiness || "READINESS"} · {projectHealth.readiness}% readiness · {projectHealth.blockers} open blockers
                {` · Range: ${Number.isFinite(build.estimatedRange) ? `${build.estimatedRange} miles estimated` : build.rangeEstimate.status === "invalid" ? "Not available (estimate incomplete or invalid)" : "additional inputs required"}`}
                {` · Cost: ${Number.isFinite(build.estimatedCost) ? `$${build.estimatedCost.toLocaleString()} estimated` : build.conversionCostEstimate.status === "invalid" ? "Not available (estimate incomplete or invalid)" : "additional inputs required"}`}
              </span>
            </>
          )}
        </div>
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((visible) => !visible)}
        >
          {expanded ? "Collapse Readiness & Health" : "Expand Readiness & Health"}
        </button>
      </div>
      {expanded && <>
      <p>
        Planning and documentation indicators only. They are not engineering approval,
        fitment, safety, validation, or deployment readiness.
      </p>
      {!build.selectedVehicle ? (
        <p>Choose a vehicle or load the QX60 reference build to begin.</p>
      ) : (
        <>
          <ProjectHealthDashboard
            health={projectHealth}
            assessment={readinessConfidence}
            timeline={healthTimeline}
            readiness={build.readinessEvaluation}
            blockers={build.projectBlockers}
            onAdvance={build.advanceReadinessStage}
            onNavigate={onNavigate}
          />
          <InputProvenancePanel provenance={inputProvenance} />
          <div className="build-readiness-grid">
            <article>
              <h3>Compatibility screening</h3>
              <p>Screening: {build.compatibilityAssessment.label}</p>
              <p>Missing evidence: {build.compatibilityAssessment.missingEvidence.length}</p>
            </article>
            <article>
              <h3>Engineering checklist</h3>
              {completion ? (
                <>
                  <p>Engineering Completion: {completion.percentage}%.</p>
                  <p>Measures the user-reported engineering checklist status, not verification coverage.</p>
                  <p>Checklist readiness: {completion.readiness}.</p>
                </>
              ) : <p>Select a battery and motor to begin the checklist.</p>}
            </article>
            {isQx60 && (
              <article>
                <h3>Vehicle Verification</h3>
                <p>23.8% (5 of 21 fields), verified at model level only.</p>
                <p>Measures fields verified against the QX60 vehicle matrix; vehicle access is required for instance verification.</p>
              </article>
            )}
            <article>
              <h3>Range and cost</h3>
              <p>Range: {Number.isFinite(build.estimatedRange) ? `${build.estimatedRange} miles estimated` : build.rangeEstimate.status === "invalid" ? "inputs need correction" : "additional inputs required"}.</p>
              <p>Cost: {Number.isFinite(build.estimatedCost) ? `$${build.estimatedCost.toLocaleString()} estimated` : build.conversionCostEstimate.status === "invalid" ? "inputs need correction" : "additional inputs required"}.</p>
            </article>
          </div>
          <p>Checklist statuses are user-reported and do not indicate engineering approval.</p>
          <div className="build-readiness-actions">
            <button type="button" onClick={() => onNavigate("evidence")}>Review build evidence</button>
            <button type="button" onClick={() => onNavigate("analysis")}>Review cost and range</button>
          </div>
        </>
      )}
      </>}
    </section>
  );
}
