const formatValue = (value, unit = "") => (
  Number.isFinite(value) ? `${value} ${unit}`.trim() : "Not provided"
);

const formatStatus = (value) => value || "Unknown";

function ValueList({ rows }) {
  return (
    <dl className="cad-preparation-values">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function dimensionRows(dimensions, provenance = {}) {
  return [
    ["Length", "lengthMm"],
    ["Width", "widthMm"],
    ["Height", "heightMm"],
  ].map(([label, key]) => [
    `${label} (mm)`,
    `${formatValue(dimensions?.[key])} · ${formatStatus(provenance[key]?.status)}`,
  ]);
}

export default function CadPreparationWorkspace({ configuration, onReviewEvidence }) {
  const packaging = configuration.packagingInputs ?? {};
  const battery = configuration.components?.battery ?? {};
  const motor = configuration.components?.motor ?? {};
  const inverter = configuration.components?.inverter ?? {};
  const batteryConfiguration = battery.configuration ?? {};
  const batteryIdentity = batteryConfiguration.exactIdentity ?? battery.exactIdentity ?? {};
  const motorConfiguration = motor.configuration ?? {};
  const motorIdentity = motorConfiguration.exactIdentity ?? motor.exactIdentity ?? {};
  const motorProvenance = motor.specificationProvenance ?? {};
  const exterior = configuration.vehicleGeometry?.exteriorDimensions ?? {};
  const donorGeometry = configuration.vehicleGeometry?.donorSpecificGeometry ?? {};
  const dataNeeded = configuration.fitment?.nextDataNeeded ?? configuration.fitment?.blockers ?? [];
  const engineeringEvidence = Array.isArray(configuration.engineeringEvidence)
    ? configuration.engineeringEvidence
    : [];
  const donorEvidence = engineeringEvidence.filter((record) => (
    ["Physical Measurement", "Shop Record", "Engineering Review"].includes(record.source?.classification)
  ));
  const componentEvidence = configuration.componentEvidence ?? {};
  const evidenceLabels = { battery: "Battery Evidence", motor: "Motor Evidence", inverter: "Inverter Evidence" };
  const componentEvidenceEntries = Object.values(componentEvidence).flatMap((requirements) => Object.values(requirements));
  const missingComponentEvidence = componentEvidenceEntries.some((records) => records.length === 0);
  const firstMissingRequirementId = Object.values(componentEvidence)
    .flatMap((requirements) => Object.entries(requirements))
    .find(([, records]) => records.length === 0)?.[0] ?? null;

  return (
    <section className="cad-preparation-workspace" aria-labelledby="cad-preparation-heading">
      <header className="cad-preparation-header">
        <div>
          <p className="vehicle-details-eyebrow">Revision-pinned preparation</p>
          <h3 id="cad-preparation-heading">CAD Preparation</h3>
        </div>
        <strong className="cad-preparation-status">Fitment: Not Performed</strong>
      </header>
      <p className="cad-preparation-disclaimer">
        This view organizes available references and assumptions. It does not create donor geometry
        or establish battery fitment.
      </p>

      <div className="cad-preparation-grid">
        <article className="cad-preparation-section">
          <h4>Vehicle Reference</h4>
          <p>Vehicle exterior dimensions are references, not donor-specific internal measurements.</p>
          <ValueList rows={[
            ["Length (in)", formatValue(exterior.lengthIn)],
            ["Width (in)", formatValue(exterior.widthIn)],
            ["Height (in)", formatValue(exterior.heightIn)],
            ["Wheelbase (in)", formatValue(exterior.wheelbaseIn)],
          ]} />
        </article>

        <article className="cad-preparation-section cad-preparation-missing">
          <h4>Donor Geometry</h4>
          <strong>{donorGeometry.status === "not-provided" ? "Not provided" : formatStatus(donorGeometry.status)}</strong>
          <ValueList rows={[
            ["Geometry basis", formatStatus(donorGeometry.basis)],
            ["Internal dimensions", donorGeometry.dimensions ? "Provided" : "Not provided"],
            ["Mounting datums", donorGeometry.mountingDatums ? "Provided" : "Not provided"],
            ["Evidence records", String(donorGeometry.evidenceIds?.length ?? 0)],
          ]} />
        </article>

        <article className="cad-preparation-section">
          <h4>Battery Package</h4>
          <strong>{battery.name || "No battery selected"}</strong>
          <ValueList rows={[
            ...dimensionRows(batteryDimensions(battery, batteryConfiguration), batteryConfiguration.specificationProvenance),
            ["Mass (lb)", `${formatValue(battery.weightLb)} · ${formatStatus(batteryConfiguration.specificationProvenance?.packWeightLb?.status)}`],
            ["Chemistry", battery.chemistry || "Unknown"],
            ["Exact model / SKU", `${batteryIdentity.modelSku || "Not provided"} · ${formatStatus(batteryConfiguration.specificationProvenance?.exactIdentityModelSku?.status)}`],
            ["Datasheet", batteryIdentity.documentUrl || "Not provided"],
          ]} />
        </article>

        <article className="cad-preparation-section">
          <h4>Motor Reference</h4>
          <strong>{motor.name || "No motor selected"}</strong>
          <ValueList rows={[
            ["Power (kW)", `${formatValue(motor.powerKW)} · ${formatStatus(motorProvenance.power?.status)}`],
            ["Torque (Nm)", `${formatValue(motor.torqueNm)} · ${formatStatus(motorProvenance.torque?.status)}`],
            ["Mass (lb)", `${formatValue(motor.motorMassLb)} · ${formatStatus(motorProvenance.weightLb?.status)}`],
            ["Voltage (V)", `${formatValue(motor.voltageV)} · ${formatStatus(motorProvenance.voltageV?.status)}`],
            ["Cooling", `${motor.coolingMethod || "Not provided"} · ${formatStatus(motorProvenance.coolingMethod?.status)}`],
            ["Exact model / SKU", `${motorIdentity.modelSku || "Not provided"} · ${formatStatus(motorProvenance.exactIdentityModelSku?.status)}`],
            ["Datasheet", motorIdentity.documentUrl || "Not provided"],
          ]} />
        </article>

        <article className="cad-preparation-section">
          <h4>Inverter Reference</h4>
          <strong>{inverter.exactPartNumber || "Exact part number not provided"}</strong>
          <ValueList rows={[
            ["Exact part number", inverter.exactPartNumber || "Not provided"],
            ["Datasheet / drawing", inverter.datasheetReference || "Not provided"],
            ["Datasheet URL", inverter.datasheetUrl || "Not provided"],
            ["Document revision", inverter.documentRevision || "Not provided"],
            ["Verification status", formatStatus(inverter.verificationStatus)],
          ]} />
        </article>

        <article className="cad-preparation-section">
          <h4>Packaging Assumptions</h4>
          <p>Available envelope values are user-entered and unverified.</p>
          <ValueList rows={[
            ["Available length (mm)", formatValue(packaging.availablePackEnvelope?.lengthMm)],
            ["Available width (mm)", formatValue(packaging.availablePackEnvelope?.widthMm)],
            ["Available height (mm)", formatValue(packaging.availablePackEnvelope?.heightMm)],
            ["Clearance length (mm)", formatValue(packaging.clearanceMm?.lengthMm)],
            ["Clearance width (mm)", formatValue(packaging.clearanceMm?.widthMm)],
            ["Clearance height (mm)", formatValue(packaging.clearanceMm?.heightMm)],
            ["Mass budget (lb)", formatValue(packaging.batteryWeightBudgetLb)],
            ["Mounting status", formatStatus(packaging.mountingStatus)],
            ["Service access status", formatStatus(packaging.serviceAccessStatus)],
          ]} />
        </article>

        <article className="cad-preparation-section">
          <h4>Linked Engineering Evidence</h4>
          {donorEvidence.length ? (
            <ul className="cad-preparation-evidence">
              {donorEvidence.map((record) => (
                <li key={record.evidenceId}>
                  <strong>{record.evidenceId}</strong>
                  <span>{record.requirementId}</span>
                  <span>{record.verificationStatus}</span>
                  <small>{record.source?.classification || "Source classification unknown"} · {record.source?.locator || "No locator"}</small>
                </li>
              ))}
            </ul>
          ) : <p>No physical-measurement, shop-record, or engineering-review evidence is linked.</p>}
        </article>

        <article className="cad-preparation-section">
          <h4>Component Evidence Readiness</h4>
          {Object.entries(evidenceLabels).map(([component, label]) => (
            <div className="cad-preparation-component-evidence" key={component}>
              <strong>{label}</strong>
              <ul>
                {Object.entries(componentEvidence[component] ?? {}).map(([requirementId, records]) => (
                  <li key={requirementId}>
                    <span>{requirementId}</span>
                    <small>{records.length ? records.map((record) => `${record.evidenceId} · ${record.verificationStatus}`).join(", ") : "No linked evidence"}</small>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {missingComponentEvidence && onReviewEvidence && (
            <button type="button" onClick={() => onReviewEvidence(firstMissingRequirementId)}>Review Evidence</button>
          )}
        </article>

        <article className="cad-preparation-section cad-preparation-blockers">
          <h4>Needed Before Fitment Review</h4>
          <ul>{dataNeeded.map((item) => <li key={item}>{item}</li>)}</ul>
        </article>
      </div>
    </section>
  );
}

const batteryDimensions = (battery, configuration) => (
  battery.dimensions ?? configuration.dimensions ?? null
);