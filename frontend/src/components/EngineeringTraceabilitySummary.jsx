import React, { useEffect, useMemo, useState } from "react";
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
  initialRequirementId: requestedRequirementId = null,
}) {
  const [editorRecord, setEditorRecord] = useState(null);
  const [showEditor, setShowEditor] = useState(false);
  const [initialRequirementId, setInitialRequirementId] = useState(null);
  const [systemFilter, setSystemFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [searchTerm, setSearchTerm] = useState("");
  useEffect(() => {
    if (requestedRequirementId) openRequirement(requestedRequirementId);
  }, [requestedRequirementId]);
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
    setInitialRequirementId(null);
  };

  const openRequirement = (requirementId) => {
    setEditorRecord(null);
    setInitialRequirementId(requirementId);
    setShowEditor(true);
  };

  const visibleRequirements = gaps.requirements.filter((requirement) => {
    const matchesSystem = systemFilter === "All" || requirement.system === systemFilter;
    const matchesStatus = statusFilter === "All" || requirement.status === statusFilter;
    const matchesSearch = !searchTerm.trim()
      || `${requirement.system} ${requirement.label}`.toLowerCase().includes(searchTerm.trim().toLowerCase());
    return matchesSystem && matchesStatus && matchesSearch;
  });

  return (
    <section className="engineering-traceability" aria-labelledby="engineering-traceability-heading">
      <header className="traceability-header">
        <div>
          <p className="vehicle-details-eyebrow">Documentation only</p>
          <h2 id="engineering-traceability-heading">Evidence &amp; Verification Workspace</h2>
        </div>
        {supportedVehicle && (
          <button
            type="button"
            onClick={() => {
              setEditorRecord(null);
              setInitialRequirementId(null);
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
              key={`${editorRecord?.evidenceId ?? "new-evidence"}-${initialRequirementId ?? "all"}`}
              requirements={requirements}
              record={editorRecord}
              initialRequirementId={initialRequirementId}
              onSave={handleSave}
              onCancel={() => {
                setShowEditor(false);
                setEditorRecord(null);
                setInitialRequirementId(null);
              }}
            />
          )}

          <section className="traceability-workspace" aria-labelledby="traceability-inventory-heading">
            <h3 id="traceability-inventory-heading">Evidence Inventory</h3>
            <div className="traceability-workspace-controls">
              <label>
                Search
                <input
                  aria-label="Search evidence requirements"
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder="Requirement or system"
                />
              </label>
              <label>
                System
                <select aria-label="Filter evidence by system" value={systemFilter} onChange={(event) => setSystemFilter(event.target.value)}>
                  <option value="All">All systems</option>
                  {SYSTEMS.map((system) => <option key={system} value={system}>{system}</option>)}
                </select>
              </label>
              <label>
                Requirement status
                <select aria-label="Filter evidence by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                  <option value="All">All statuses</option>
                  <option value="Missing Evidence">Missing Evidence</option>
                  <option value="Verification Needed">Verification Needed</option>
                  <option value="Present Evidence">Present Evidence</option>
                  <option value="Superseded">Superseded</option>
                </select>
              </label>
            </div>
            {visibleRequirements.filter((requirement) => requirement.status === "Missing Evidence").length > 0 && (
              <section className="traceability-priority-actions" aria-label="Highest priority evidence gaps">
                <h4>Recommended evidence actions</h4>
                <ul>
                  {visibleRequirements.filter((requirement) => requirement.status === "Missing Evidence").slice(0, 5).map((requirement) => (
                    <li key={requirement.requirementId}>
                      <span><strong>{requirement.system}:</strong> {requirement.label}</span>
                      <button type="button" onClick={() => openRequirement(requirement.requirementId)}>Add evidence</button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {SYSTEMS.filter((system) => systemFilter === "All" || system === systemFilter).map((system) => {
              const systemRequirements = visibleRequirements.filter((item) => item.system === system);
              const visibleRequirementIds = new Set(systemRequirements.map((item) => item.requirementId));
              const systemRecords = records.filter((record) => (
                record.subject.system === system
                && visibleRequirementIds.has(record.requirementId)
              ));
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
                          <dt>Revision</dt>
                          <dd>{record.source.revision || "Not recorded"}</dd>
                          <dt>Page / Section</dt>
                          <dd>{record.source.pageOrSection || "Not recorded"}</dd>
                          <dt>Observed At</dt>
                          <dd>{record.source.observedAt || "Not recorded"}</dd>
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
                              setInitialRequirementId(null);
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
