import React from "react";
import { COMPONENT_ENTRY_STATUSES } from "../data/componentProvenance.js";
import ComponentProvenanceFields from "./ComponentProvenanceFields";

const MOTOR_FIELDS = [
  ["power", "Power", "kW", "number"],
  ["torque", "Torque", "Nm", "number"],
  ["voltageV", "Nominal voltage", "V", "number"],
  ["weightLb", "Motor mass", "lb", "number"],
  ["coolingMethod", "Cooling method", "", "text"],
];

export default function MotorConfiguration({
  motor,
  evidenceRecords = [],
  onChange,
  onNavigate,
  isDemoBuild = false,
}) {
  if (!motor) return null;
  const linkedEvidence = evidenceRecords.filter((record) => (
    record.subject?.system === "Motor"
    && (!record.subject?.componentId || String(record.subject.componentId) === String(motor.id))
  ));

  return (
    <section className="motor-configuration" aria-labelledby="motor-configuration-heading">
      <header>
        <p className="vehicle-details-eyebrow">Reusable component record</p>
        <h3 id="motor-configuration-heading">Motor Details · {motor.name}</h3>
      </header>
      <p>Catalog values are not automatically verified. Keep unknown fields blank until supported by a source.</p>
      <label>
        Classify new entries as
        <select
          aria-label="Classify new motor entries as"
          value={motor.entryStatus ?? "user-provided"}
          onChange={(event) => onChange("entryStatus", event.target.value)}
        >
          {COMPONENT_ENTRY_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
        </select>
      </label>
      <ComponentProvenanceFields
        label="Motor record"
        provenance={motor}
        onChange={(field, value) => onChange(field, value)}
      />
      <div className="motor-configuration-grid">
        {MOTOR_FIELDS.map(([field, label, unit, type]) => {
          const provenance = motor.specificationProvenance?.[field] ?? {};
          return (
            <div className="battery-specification-field" key={field}>
              <label>
                {label}{unit ? ` (${unit})` : ""}
                <input
                  aria-label={unit ? `${label} (${unit})` : label}
                  type={type}
                  min={type === "number" ? "0" : undefined}
                  step={type === "number" ? "any" : undefined}
                  value={motor[field] ?? ""}
                  onChange={(event) => onChange(
                    field,
                    type === "number"
                      ? event.target.value === "" ? null : Number(event.target.value)
                      : event.target.value || null,
                  )}
                />
                <small>{isDemoBuild ? "Sample Baseline" : `${provenance.status ?? "unknown"} · ${provenance.verificationStatus ?? "Unreviewed"}`}</small>
              </label>
              <ComponentProvenanceFields
                label={label}
                provenance={provenance}
                onChange={(property, value) => onChange(`specificationProvenance.${field}.${property}`, value)}
              />
            </div>
          );
        })}
      </div>

      <div className="motor-supplier-fields">
        <label>
          Supplier name
          <input aria-label="Motor supplier name" value={motor.supplier?.name ?? ""} onChange={(event) => onChange("supplier.name", event.target.value || null)} />
        </label>
        <ComponentProvenanceFields
          label="Supplier name"
          provenance={motor.specificationProvenance?.supplierName}
          onChange={(property, value) => onChange(`specificationProvenance.supplierName.${property}`, value)}
        />
        <label>
          Supplier URL
          <input aria-label="Motor supplier URL" type="url" value={motor.supplier?.url ?? ""} onChange={(event) => onChange("supplier.url", event.target.value || null)} />
        </label>
        <h4>Exact component identity</h4>
        <label>
          Manufacturer
          <input aria-label="Motor manufacturer" value={motor.exactIdentity?.manufacturer ?? ""} onChange={(event) => onChange("exactIdentity.manufacturer", event.target.value || null)} />
        </label>
        <ComponentProvenanceFields label="Motor manufacturer" provenance={motor.specificationProvenance?.exactIdentityManufacturer} onChange={(property, value) => onChange(`specificationProvenance.exactIdentityManufacturer.${property}`, value)} />
        <label>
          Exact model / SKU
          <input aria-label="Motor exact model or SKU" value={motor.exactIdentity?.modelSku ?? ""} onChange={(event) => onChange("exactIdentity.modelSku", event.target.value || null)} />
        </label>
        <ComponentProvenanceFields label="Motor exact model or SKU" provenance={motor.specificationProvenance?.exactIdentityModelSku} onChange={(property, value) => onChange(`specificationProvenance.exactIdentityModelSku.${property}`, value)} />
        <label>
          Datasheet title
          <input aria-label="Motor datasheet title" value={motor.exactIdentity?.datasheetTitle ?? ""} onChange={(event) => onChange("exactIdentity.datasheetTitle", event.target.value || null)} />
        </label>
        <ComponentProvenanceFields label="Motor datasheet title" provenance={motor.specificationProvenance?.exactIdentityDatasheetTitle} onChange={(property, value) => onChange(`specificationProvenance.exactIdentityDatasheetTitle.${property}`, value)} />
        <label>
          Document revision
          <input aria-label="Motor document revision" value={motor.exactIdentity?.documentRevision ?? ""} onChange={(event) => onChange("exactIdentity.documentRevision", event.target.value || null)} />
        </label>
        <ComponentProvenanceFields label="Motor document revision" provenance={motor.specificationProvenance?.exactIdentityDocumentRevision} onChange={(property, value) => onChange(`specificationProvenance.exactIdentityDocumentRevision.${property}`, value)} />
        <label>
          Datasheet URL (HTTPS)
          <input aria-label="Motor datasheet URL" type="url" value={motor.exactIdentity?.documentUrl ?? ""} onChange={(event) => onChange("exactIdentity.documentUrl", event.target.value || null)} />
        </label>
        <ComponentProvenanceFields label="Motor datasheet URL" provenance={motor.specificationProvenance?.exactIdentityDocumentUrl} onChange={(property, value) => onChange(`specificationProvenance.exactIdentityDocumentUrl.${property}`, value)} />
        <ComponentProvenanceFields
          label="Supplier URL"
          provenance={motor.specificationProvenance?.supplierUrl}
          onChange={(property, value) => onChange(`specificationProvenance.supplierUrl.${property}`, value)}
        />
      </div>

      <section className="component-evidence-links" aria-labelledby="motor-evidence-links-heading">
        <h4 id="motor-evidence-links-heading">Evidence Links</h4>
        {linkedEvidence.length ? (
          <ul>{linkedEvidence.map((record) => (
            <li key={record.evidenceId}>
              <strong>{record.requirementId}</strong> · {record.verificationStatus} · {record.source?.locator || "No locator"}
            </li>
          ))}</ul>
        ) : <p>No evidence records are linked to this motor.</p>}
        {onNavigate && <button type="button" onClick={() => onNavigate("evidence")}>Review Evidence</button>}
      </section>
    </section>
  );
}