import React, { useState } from "react";
import {
  CONFIDENCE_LEVELS,
  SOURCE_CLASSIFICATIONS,
  VERIFICATION_STATUSES,
} from "../services/engineeringTraceability";

const createInitialForm = (record, requirements, initialRequirementId) => ({
  requirementId: record?.requirementId ?? initialRequirementId ?? requirements[0]?.requirementId ?? "",
  sourceClassification: record?.source.classification ?? "",
  confidenceLevel: record?.confidenceLevel == null ? "" : String(record.confidenceLevel),
  verificationStatus: record?.verificationStatus ?? "Unverified",
  title: record?.source.title ?? "",
  issuer: record?.source.issuer ?? "",
  documentNumber: record?.source.documentNumber ?? "",
  revision: record?.source.revision ?? "",
  locator: record?.source.locator ?? "",
  pageOrSection: record?.source.pageOrSection ?? "",
  observedAt: record?.source.observedAt ?? "",
  notes: record?.notes ?? "",
});

export default function EvidenceRecordEditor({
  requirements,
  record = null,
  initialRequirementId = null,
  onSave,
  onCancel,
}) {
  const [form, setForm] = useState(() => createInitialForm(record, requirements, initialRequirementId));
  const update = (field, value) => setForm((current) => ({ ...current, [field]: value }));

  const submit = (event) => {
    event.preventDefault();
    const requirement = requirements.find((item) => item.requirementId === form.requirementId);
    if (!requirement) return;
    onSave({
      evidenceId: record?.evidenceId,
      requirementId: requirement.requirementId,
      subject: record?.subject ?? { system: requirement.system },
      source: {
        classification: form.sourceClassification || null,
        title: form.title || null,
        issuer: form.issuer || null,
        documentNumber: form.documentNumber || null,
        revision: form.revision || null,
        locator: form.locator || null,
        pageOrSection: form.pageOrSection || null,
        observedAt: form.observedAt || null,
      },
      confidenceLevel: form.confidenceLevel === "" ? null : Number(form.confidenceLevel),
      verificationStatus: form.verificationStatus,
      notes: form.notes || null,
    });
  };

  return (
    <form className="traceability-editor" onSubmit={submit}>
      <h4>{record ? "Edit Evidence Record" : "Add Evidence Record"}</h4>
      <label>
        Requirement
        <select
          aria-label="Evidence requirement"
          value={form.requirementId}
          disabled={Boolean(record)}
          required
          onChange={(event) => update("requirementId", event.target.value)}
        >
          {requirements.map((requirement) => (
            <option key={requirement.requirementId} value={requirement.requirementId}>
              {requirement.system}: {requirement.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Source Classification
        <select
          aria-label="Source Classification"
          value={form.sourceClassification}
          onChange={(event) => update("sourceClassification", event.target.value)}
        >
          <option value="">Not classified</option>
          {SOURCE_CLASSIFICATIONS.map((classification) => (
            <option key={classification} value={classification}>{classification}</option>
          ))}
        </select>
      </label>
      <label>
        Confidence Level
        <select
          aria-label="Confidence Level"
          value={form.confidenceLevel}
          onChange={(event) => update("confidenceLevel", event.target.value)}
        >
          <option value="">Not assessed</option>
          {Object.entries(CONFIDENCE_LEVELS).map(([level, description]) => (
            <option key={level} value={level}>Level {level} — {description}</option>
          ))}
        </select>
      </label>
      <label>
        Verification Status
        <select
          aria-label="Verification Status"
          value={form.verificationStatus}
          onChange={(event) => update("verificationStatus", event.target.value)}
        >
          {VERIFICATION_STATUSES.map((status) => (
            <option key={status} value={status}>{status}</option>
          ))}
        </select>
      </label>
      <label>
        Document Title
        <input
          aria-label="Document Title"
          value={form.title}
          onChange={(event) => update("title", event.target.value)}
        />
      </label>
      <label>
        Issuer
        <input
          aria-label="Issuer"
          value={form.issuer}
          onChange={(event) => update("issuer", event.target.value)}
        />
      </label>
      <label>
        Document Number
        <input
          aria-label="Document Number"
          value={form.documentNumber}
          onChange={(event) => update("documentNumber", event.target.value)}
        />
      </label>
      <label>
        Document Revision
        <input
          aria-label="Document Revision"
          value={form.revision}
          onChange={(event) => update("revision", event.target.value)}
        />
      </label>
      <label>
        Locator
        <input
          aria-label="Evidence Locator"
          value={form.locator}
          placeholder="URL or document reference"
          onChange={(event) => update("locator", event.target.value)}
        />
        <span>Reference only. C-EVOS does not upload or store the referenced document.</span>
      </label>
      <label>
        Page or Section
        <input
          aria-label="Page or Section"
          value={form.pageOrSection}
          onChange={(event) => update("pageOrSection", event.target.value)}
        />
      </label>
      <label>
        Observed At
        <input
          aria-label="Observed At"
          type="date"
          value={form.observedAt}
          onChange={(event) => update("observedAt", event.target.value)}
        />
      </label>
      <label>
        Notes
        <textarea
          aria-label="Evidence Notes"
          value={form.notes}
          onChange={(event) => update("notes", event.target.value)}
        />
      </label>
      <div className="traceability-editor-actions">
        <button type="submit">{record ? "Save Evidence Changes" : "Add Evidence"}</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
