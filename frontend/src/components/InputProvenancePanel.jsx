import React from "react";

const ProvenanceSection = ({ title, lines, emptyText }) => (
  <section className="input-provenance-section" aria-labelledby={`provenance-${title.toLowerCase().replaceAll(" ", "-")}`}>
    <h4 id={`provenance-${title.toLowerCase().replaceAll(" ", "-")}`}>{title}</h4>
    {lines.length
      ? <ul>{lines.map((line, index) => <li key={`${title}-${index}`}>{line}</li>)}</ul>
      : <p>{emptyText}</p>}
  </section>
);

export default function InputProvenancePanel({ provenance }) {
  return (
    <section className="input-provenance-panel" aria-labelledby="input-provenance-heading">
      <header>
        <div>
          <p className="vehicle-details-eyebrow">Snapshot guide</p>
          <h3 id="input-provenance-heading">Inputs &amp; Estimates</h3>
        </div>
        <p>Entered or selected values are not verified unless supported by reviewed evidence.</p>
      </header>
      <div className="input-provenance-grid">
        <ProvenanceSection
          title="Manual / Selected Inputs"
          lines={provenance.manualInputs}
          emptyText="No entered inputs are available."
        />
        <ProvenanceSection
          title="Estimated / Derived Outputs"
          lines={provenance.estimatedOutputs}
          emptyText="No estimates are available."
        />
        <ProvenanceSection
          title="Still Needed"
          lines={provenance.stillNeeded}
          emptyText="No missing calculation inputs were reported. Readiness gates and verification requirements may still be open."
        />
      </div>
    </section>
  );
}