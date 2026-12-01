import React, { useMemo, useState } from "react";
import EvidenceRecordEditor from "./EvidenceRecordEditor";
import {
  analyzeEvidenceGaps,
  calculateEvidenceCoverage,
  getRequirementTemplate,
  isQx60Vehicle,
} from "../services/engineeringTraceability";

const SYSTEMS = ["Vehicle", "Battery", "Motor", "Inverter"];

const formatCoverage = (coverage) => (
  coverage.percentage == null ? "Not applicable" : `${coverage.percentage}%`
);

export default function EngineeringTraceabilitySummary({
  vehicle,
  records = [],
  onSaveEvidence,
}) {
  const [editorRecord, setEditorRecord] = useState(null);
  const [showEditor, setShowEditor] = useState(false);
  const supportedVehicle = isQx60Vehicle(vehicle);
  const template = useMemo(
    () => (supportedVehicle ? getRequirementTemplate() : null),
    [supportedVehicle],
  );
  const requirements = template?.requirements ?? [];
  const gaps = useMemo(
    () => analyzeEvidenceGaps(requirements, records),
    [requirements, records],
  );
  const coverage = useMemo(
    () => calculateEvidenceCoverage(requirements, records),
    [requirements, records],
  );

  const handleSave = (record) => {
    onSaveEvidence(record);
    setShowEditor(false);
    setEditorRecord(null);
  };

  return (
    <section className="engineering-traceability" aria-labelledby="engineering-traceability-heading">
      <header className="traceability-header">
        <div>
          <p className="vehicle-details-eyebrow">Documentation only</p>
          <h2 id="engineering-traceability-heading">Engineering Traceability Summary</h2>
        </div>
        {supportedVehicle && (
          <button
            type="button"
            onClick={() => {
              setEditorRecord(null);
              setShowEditor(true);
            }}
          >
            Add Evidence
          </button>
        )}
      </header>

      <p className="traceability-disclaimer">
        Coverage indicates documentation completeness and does not indicate engineering approval,
        safety, validation, or readiness.
      </p>

      {!supportedVehicle ? (
        <p role="status">The current evidence requirement template is available for the 2017 Infiniti QX60.</p>
      ) : (
        <>
          <section aria-labelledby="traceability-coverage-heading">
            <h3 id="traceability-coverage-heading">Traceability Coverage</h3>
            <div className="traceability-coverage-grid">
              {SYSTEMS.map((system) => (
                <article className="traceability-coverage-card" key={system}>
                  <span>{system} Coverage</span>
                  <strong>{formatCoverage(coverage.bySystem[system])}</strong>
                  <small>
                    {coverage.bySystem[system].covered} of {coverage.bySystem[system].total} requirements
                  </small>
                </article>
              ))}
              <article className="traceability-coverage-card traceability-overall-card">
                <span>Overall Coverage</span>
                <strong>{formatCoverage(coverage.overall)}</strong>
                <small>
                  {coverage.overall.covered} of {coverage.overall.total} requirements
                </small>
              </article>
            </div>
          </section>

          <section aria-labelledby="traceability-gap-heading">
            <h3 id="traceability-gap-heading">Evidence Gap Analysis</h3>
            <div className="traceability-gap-grid">
              <div>
                <h4>Present Evidence ({gaps.presentEvidence.length})</h4>
                {gaps.presentEvidence.length ? (
                  <ul>
                    {gaps.presentEvidence.map((item) => (
                      <li key={item.requirementId}>{item.system}: {item.label}</li>
                    ))}
                  </ul>
                ) : <p>No evidence references recorded.</p>}
              </div>
              <div>
                <h4>Verification Needed ({gaps.verificationNeeded.length})</h4>
                {gaps.verificationNeeded.length ? (
                  <ul>
                    {gaps.verificationNeeded.map((item) => (
                      <li key={item.requirementId}>{item.system}: {item.label}</li>
                    ))}
                  </ul>
                ) : <p>No active evidence is awaiting verification.</p>}
              </div>
              <div>
                <h4>Missing Evidence ({gaps.missingEvidence.length})</h4>
                {gaps.missingEvidence.length ? (
                  <ul>
                    {gaps.missingEvidence.map((item) => (
                      <li key={item.requirementId}>{item.system}: {item.label}</li>
                    ))}
                  </ul>
                ) : <p>No required evidence references are missing.</p>}
              </div>
            </div>
          </section>

          {showEditor && (
            <EvidenceRecordEditor
              key={editorRecord?.evidenceId ?? "new-evidence"}
              requirements={requirements}
              record={editorRecord}
              onSave={handleSave}
              onCancel={() => {
                setShowEditor(false);
                setEditorRecord(null);
              }}
            />
          )}

          <section aria-labelledby="traceability-inventory-heading">
            <h3 id="traceability-inventory-heading">Evidence Inventory</h3>
            {SYSTEMS.map((system) => {
              const systemRequirements = gaps.requirements.filter((item) => item.system === system);
              const systemRecords = records.filter((record) => record.subject.system === system);
              return (
                <section className="traceability-system" key={system} aria-labelledby={`traceability-${system.toLowerCase()}`}>
                  <h4 id={`traceability-${system.toLowerCase()}`}>{system}</h4>
                  {systemRecords.length === 0 ? (
                    <p>No evidence records.</p>
                  ) : systemRecords.map((record) => {
                    const requirement = systemRequirements.find(
                      (item) => item.requirementId === record.requirementId,
                    );
                    return (
                      <article className="traceability-record" key={record.evidenceId}>
                        <div className="traceability-record-heading">
                          <strong>{requirement?.label ?? record.requirementId}</strong>
                        </div>
                        <dl>
                          <dt>Source Classification</dt>
                          <dd>{record.source.classification || "Not classified"}</dd>
                          <dt>Confidence Level</dt>
                          <dd>{record.confidenceLevel == null ? "Not assessed" : `Level ${record.confidenceLevel}`}</dd>
                          <dt>Verification Status</dt>
                          <dd>{record.verificationStatus}</dd>
                          <dt>Locator</dt>
                          <dd>{record.source.locator || "No reference recorded"}</dd>
                          <dt>Notes</dt>
                          <dd>{record.notes || "None"}</dd>
                          <dt>Superseded Status</dt>
                          <dd>{record.verificationStatus === "Superseded" ? "Superseded" : "Current"}</dd>
                        </dl>
                        {record.verificationStatus !== "Superseded" && (
                          <button
                            type="button"
                            aria-label={`Edit evidence ${record.evidenceId}`}
                            onClick={() => {
                              setEditorRecord(record);
                              setShowEditor(true);
                            }}
                          >
                            Edit Evidence
                          </button>
                        )}
                      </article>
                    );
                  })}
                </section>
              );
            })}
          </section>
        </>
      )}
    </section>
  );
}
