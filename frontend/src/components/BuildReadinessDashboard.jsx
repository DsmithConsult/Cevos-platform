import React from "react";
import { calculateEngineeringCompletion } from "../services/engineeringCompletion";
import {
  calculateEvidenceCoverage,
  getRequirementTemplate,
  isQx60Vehicle,
} from "../services/engineeringTraceability";
import ProjectStatusCard from "./ProjectStatusCard";

export default function BuildReadinessDashboard({ build, onNavigate }) {
  const hasSelection = Boolean(build.selectedVehicle && build.selectedBattery && build.selectedMotor);
  const completion = hasSelection ? calculateEngineeringCompletion(build.engineeringCompletionEntries) : null;
  const isQx60 = isQx60Vehicle(build.selectedVehicle);
  const evidenceRecords = build.engineeringTraceabilityRecords ?? [];
  const coverage = isQx60
    ? calculateEvidenceCoverage(getRequirementTemplate(), evidenceRecords).overall
    : null;

  return (
    <section className="build-readiness-dashboard" aria-labelledby="build-readiness-heading">
      <h2 id="build-readiness-heading">Build Readiness Dashboard</h2>
      <p>
        Planning and documentation indicators only. They are not engineering approval,
        fitment, safety, validation, or deployment readiness.
      </p>
      {!build.selectedVehicle ? (
        <p>Choose a vehicle or load the QX60 reference build to begin.</p>
      ) : (
        <>
          <ProjectStatusCard
            readiness={build.readinessEvaluation}
            blockers={build.projectBlockers}
            onAdvance={build.advanceReadinessStage}
          />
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
            <article>
              <h3>Traceability references</h3>
              {coverage ? (
                <>
                  <p>Traceability Coverage: {coverage.percentage}% ({coverage.covered} of {coverage.total} requirements).</p>
                  <p>Measures requirements with an active evidence reference; it does not mean the reference is verified.</p>
                </>
              ) : <p>No evidence template is available for this vehicle.</p>}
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
            <button type="button" onClick={() => onNavigate("compatibility")}>Review build evidence</button>
            <button type="button" onClick={() => onNavigate("analysis")}>Review cost and range</button>
          </div>
        </>
      )}
    </section>
  );
}
