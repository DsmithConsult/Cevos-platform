import { useRef } from "react";
import { calculateEngineeringCompletion, EVIDENCE_STATUSES } from "../services/engineeringCompletion";
import { getEngineeringCompletionSuggestedEvidence } from "../services/engineeringCompletionEvidence";

export default function EngineeringCompletion({ entries, onChange, enabled, evidenceContext }) {
  const categoryRefs = useRef({});
  const statusRefs = useRef({});
  const result = calculateEngineeringCompletion(entries);
  const missingById = Object.fromEntries(result.missingItems.map((item) => [item.id, item]));
  const showAction = (item) => {
    const category = categoryRefs.current[item.categoryId];
    if (category) category.open = true;
    statusRefs.current[item.id]?.focus();
    statusRefs.current[item.id]?.scrollIntoView?.({ block: "center", behavior: "smooth" });
  };
  return (
    <section className="engineering-completion" aria-labelledby="engineering-completion-title">
      <h2 id="engineering-completion-title">Engineering Completion</h2>
      <p>Overall Progress: <strong>{result.percentage}%</strong> ({result.total} required items)</p>
      <progress aria-label="Overall engineering completion" value={result.percentage} max="100" />
      <p><strong>Evidence readiness: {result.readiness}</strong> — {result.rationale}</p>
      <p>
        Completeness is based on user-reported statuses, not engineering validity, fitment, safety,
        or approval. “Verified” is a user claim, not independently checked by C-EVOS. Qualified
        engineering review is still required.
      </p>
      <p>
        Credits: Unknown 0%, Legacy-Unverified 25%, User-Provided 50%, Verified 100%.
        RED means a Tier A planning item is missing; PLANNING means all Tier A planning items are
        User-Provided or Verified; YELLOW requires all planning items, and GREEN also requires all
        review items, to be User-Provided or Verified.
      </p>
      <p>
        This checklist is independent of catalog provenance and calculator inputs; it starts Unknown.
        Statuses are tracked separately for each vehicle, battery, and motor selection. Changing a
        specification without changing its ID does not update the checklist; review it whenever inputs
        or evidence change. Record evidence references. It is saved with the project in the
        configured browser or API storage when you save; it is not included in the PDF report.
      </p>
      {!enabled && <p>Select a vehicle, battery, and motor to record evidence for this build.</p>}
      {enabled && (
        <section aria-labelledby="completion-actions-title">
          <h3 id="completion-actions-title">Top 3 Next Actions</h3>
          <p>
            Missing means Unknown or Legacy-Unverified. Actions are ranked by tier (A: high impact,
            B: engineering detail, C: documentation), then by gain to User-Provided, then checklist
            order. Gains are estimated overall percentage points before display rounding.
            Each entry is counted separately, including repeated usable-capacity evidence.
          </p>
          <p>
            These items support the listed workflows; they do not automatically unlock calculations.
            Other inputs may be needed and must be entered separately in the relevant tools.
          </p>
          {result.topActions.length ? (
            <ol>
              {result.topActions.map((item) => (
                <li key={item.id}>
                  <strong>{item.categoryLabel}: {item.label}</strong> — Tier {item.tier};
                  {" "}{item.status === "unknown" ? "Unknown" : "Legacy-Unverified"};
                  {" "}+{item.gain.toFixed(2)} percentage points to User-Provided.
                  <p>Why: {item.why} Supports: {item.supports} Typical source: {item.source}</p>
                  <button type="button" className="completion-action-button" onClick={() => showAction(item)}>
                    Record {item.categoryLabel}: {item.label} evidence
                  </button>
                </li>
              ))}
            </ol>
          ) : <p>No Unknown or Legacy-Unverified items remain in this checklist.</p>}
        </section>
      )}
      {result.categories.map((category) => (
        <details key={category.id} className="engineering-completion-category"
          ref={(element) => { categoryRefs.current[category.id] = element; }}>
          <summary>
            {category.label} — {category.percentage}%{" "}
            <progress aria-label={`${category.label} completion`} value={category.percentage} max="100" />
          </summary>
          <p>
            Required: {category.total} · Unknown: {category.counts.unknown} · Legacy-Unverified:{" "}
            {category.counts["legacy-unverified"]} · User-Provided: {category.counts["user-provided"]} ·
            Verified: {category.counts.verified}
          </p>
          {category.invalidItems.length > 0 && (
            <p role="alert">Unrecognized saved statuses for {category.invalidItems.join(", ")} count as Unknown. Review and update them.</p>
          )}
          {category.items.map((item) => (
            <div className="engineering-completion-item" key={item.id}>
              <div>
                <strong>Tier {item.tier} — {item.tier === "A" ? "High Impact" : item.tier === "B" ? "Engineering Detail" : "Documentation"}</strong>
                <SuggestedEvidence
                  item={item}
                  evidence={getEngineeringCompletionSuggestedEvidence(item.id, {
                    ...evidenceContext,
                    completionEntry: entries?.[item.id],
                  })}
                />
                {missingById[item.id] && (
                  <p>
                    Why: {item.why} Supports: {item.supports} Typical source: {item.source}
                    {" "}Estimated gain to User-Provided: +{missingById[item.id].gain.toFixed(2)} percentage points.
                  </p>
                )}
              </div>
              <label>
                {item.label} status
                <select
                  aria-label={`${category.label}: ${item.label} status`}
                  ref={(element) => { statusRefs.current[item.id] = element; }}
                  value={item.status}
                  disabled={!enabled}
                  onChange={(event) => onChange(item.id, { status: event.target.value, notes: item.notes })}
                >
                  {EVIDENCE_STATUSES.map((status) => (
                    <option key={status.id} value={status.id}>{status.label}</option>
                  ))}
                </select>
              </label>
              <label>
                Evidence reference or notes
                <textarea
                  aria-label={`${category.label}: ${item.label} evidence reference or notes`}
                  value={item.notes}
                  disabled={!enabled}
                  onChange={(event) => onChange(item.id, { status: item.status, notes: event.target.value })}
                />
              </label>
            </div>
          ))}
        </details>
      ))}
    </section>
  );
}

function SuggestedEvidence({ item, evidence }) {
  if (!evidence) return null;
  const hasRecords = ["catalog", "userEntered", "verified"].some((group) => evidence[group]?.length);
  if (!hasRecords && !evidence.discrepancies?.length) return null;
  return (
    <div className="completion-suggested-evidence" aria-label={`${item.label} suggested evidence`}>
      <strong>Suggested Evidence — does not change checklist status or readiness</strong>
      {evidence.discrepancies?.map((discrepancy) => (
        <p className="completion-evidence-discrepancy" role="note" key={discrepancy}>
          Catalog discrepancy: {discrepancy}
        </p>
      ))}
      {[
        ["catalog", "Catalog value"],
        ["userEntered", "User-entered value"],
        ["verified", "Verified value"],
      ].map(([group, label]) => evidence[group]?.length > 0 && (
        <div key={group}>
          <strong>{label}</strong>
          <ul>
            {evidence[group].map((record, index) => (
              <li key={`${record.label}-${index}`} className={record.discrepancy ? "completion-evidence-discrepancy" : undefined}>
                {record.label}: {record.value} · Status: {EVIDENCE_STATUSES.find(({ id }) => id === record.status)?.label || (record.status === "estimated" ? "Estimated" : record.status)} · Source type: {record.sourceType}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
