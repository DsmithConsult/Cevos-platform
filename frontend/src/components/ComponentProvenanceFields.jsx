import React, { useState } from "react";
import { COMPONENT_VERIFICATION_STATUSES } from "../data/componentProvenance.js";

export default function ComponentProvenanceFields({
  label,
  provenance,
  onChange,
}) {
  const [expanded, setExpanded] = useState(false);
  const prefix = label.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return (
    <section className="component-provenance-fields">
      <button
        type="button"
        className="component-provenance-toggle"
        aria-expanded={expanded}
        aria-controls={`component-provenance-${prefix}`}
        onClick={() => setExpanded((current) => !current)}
      >
        {expanded ? `Hide ${label} source & review` : `Edit ${label} source & review`}
      </button>
      {expanded && <div id={`component-provenance-${prefix}`} className="component-provenance-grid">
        <label>
          {label} source URL
          <input
            aria-label={`${label} source URL`}
            type="url"
            value={provenance?.sourceUrl ?? ""}
            onChange={(event) => onChange("sourceUrl", event.target.value || null)}
          />
        </label>
        <label>
          {label} source type
          <input
            aria-label={`${label} source type`}
            value={provenance?.sourceType ?? ""}
            onChange={(event) => onChange("sourceType", event.target.value || null)}
            placeholder="Manufacturer datasheet, measured, catalog..."
          />
        </label>
        <label>
          {label} verification status
          <select
            aria-label={`${label} verification status`}
            value={provenance?.verificationStatus ?? "Unreviewed"}
            onChange={(event) => onChange("verificationStatus", event.target.value)}
          >
            {COMPONENT_VERIFICATION_STATUSES.map((status) => (
              <option key={status} value={status}>{status}</option>
            ))}
          </select>
        </label>
        <label>
          {label} last reviewed date
          <input
            aria-label={`${label} last reviewed date`}
            type="date"
            value={provenance?.lastReviewedDate ?? ""}
            onChange={(event) => onChange("lastReviewedDate", event.target.value || null)}
          />
        </label>
      </div>}
      <small id={`component-provenance-note-${prefix}`}>
        Review status and date are entered manually. CEVOS does not fetch or independently validate source links.
      </small>
    </section>
  );
}