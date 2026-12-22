import React from "react";
import { getBatteryPackagingChecks } from "../services/batteryConfiguration.js";

const valueLabel = (value, unit) => Number.isFinite(value) ? `${value} ${unit}` : "Not entered";

export default function BatteryPackagingReadiness({
  battery,
  availablePackEnvelope,
  massBudgetLb,
  clearanceMm,
  mountingStatus = "unknown",
  mountingNotes,
  serviceAccessStatus = "unknown",
  serviceAccessNotes,
  enclosureLayout,
  installationZones,
}) {
  const checks = getBatteryPackagingChecks(battery, availablePackEnvelope, massBudgetLb, { clearanceMm, enclosureLayout, installationZones });
  return (
    <section className="battery-packaging-readiness" aria-labelledby="battery-packaging-readiness-heading">
      <h4 id="battery-packaging-readiness-heading">Packaging Readiness</h4>
      <p>Preliminary input comparison only. Exact equality is Marginal; required clearances reduce the entered envelope. Mounting, tolerance, and geometry analysis remain incomplete.</p>
      <div className="battery-packaging-checks">
        {checks.map((check) => (
          <article className={`battery-packaging-check battery-packaging-${check.status.toLowerCase().replaceAll(" ", "-")}`} key={check.label}>
            <header>
              <strong>{check.label}</strong>
              <span>{check.status}</span>
            </header>
            <p>Battery: {valueLabel(check.value, check.unit)}</p>
            <p>{check.label === "Mass Fit" ? "Entered mass budget" : check.label === "Split-Zone Volume Fit" ? "Net split-zone volume (85% eff.)" : "Entered envelope limit"}: {valueLabel(check.limit, check.unit)}</p>
            <small>Battery value provenance: {check.provenance} · {check.detail}</small>
          </article>
        ))}
      </div>
      <dl className="battery-packaging-metadata">
        <div><dt>Mounting interface</dt><dd>{mountingStatus}</dd></div>
        <div><dt>Service access</dt><dd>{serviceAccessStatus}</dd></div>
      </dl>
      {(mountingNotes || serviceAccessNotes) && (
        <p className="battery-packaging-notes">
          {mountingNotes && <>Mounting notes: {mountingNotes}</>}
          {mountingNotes && serviceAccessNotes && " · "}
          {serviceAccessNotes && <>Service-access notes: {serviceAccessNotes}</>}
        </p>
      )}
    </section>
  );
}