import { buildCadAssemblyArchive } from "../services/cadAssemblyArchive.js";
import {
  readCadManifest,
  createCadGeometryRecord,
} from "../services/cadExchange";
import { buildCadEngineeringManifest } from "../services/cadExportManifest";
import React, { useState } from "react";
import CadPackagingViewport from "./CadPackagingViewport";
import { getCadPlacementOffsets, getWeightBalanceEstimate, updateCadPlacementOffset } from "../services/weightBalance";

const formatValue = (value, unit = "") => (
  Number.isFinite(value) ? `${value} ${unit}`.trim() : "Not provided"
);

const formatStatus = (value) => value || "Unknown";

const safeNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const downloadTextFile = (contents, fileName, mimeType) => {
  if (typeof Blob === "undefined" || typeof document === "undefined") return;
  const blob = new Blob([contents], { type: mimeType });
  if (typeof URL?.createObjectURL !== "function") return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  if (typeof URL?.revokeObjectURL === "function") URL.revokeObjectURL(url);
};

const boxTriangles = (center, size) => {
  const [cx, cy, cz] = center;
  const [lx, ly, lz] = size;
  const x1 = cx - lx / 2;
  const x2 = cx + lx / 2;
  const y1 = cy - ly / 2;
  const y2 = cy + ly / 2;
  const z1 = cz - lz / 2;
  const z2 = cz + lz / 2;
  const faces = [
    [[x1,y1,z1],[x2,y1,z1],[x2,y2,z1],[x1,y2,z1]],
    [[x1,y1,z2],[x1,y2,z2],[x2,y2,z2],[x2,y1,z2]],
    [[x1,y1,z1],[x1,y1,z2],[x2,y1,z2],[x2,y1,z1]],
    [[x2,y2,z1],[x2,y2,z2],[x1,y2,z2],[x1,y2,z1]],
    [[x1,y1,z1],[x1,y2,z1],[x1,y2,z2],[x1,y1,z2]],
    [[x2,y1,z1],[x2,y1,z2],[x2,y2,z2],[x2,y2,z1]],
  ];
  return faces.flatMap((face) => [[face[0],face[1],face[2]], [face[0],face[2],face[3]]]);
};

const triangleNormal = ([a,b,c]) => {
  const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2];
  const vx = c[0]-a[0], vy = c[1]-a[1], vz = c[2]-a[2];
  const nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx;
  const length = Math.sqrt(nx*nx+ny*ny+nz*nz) || 1;
  return [nx/length,ny/length,nz/length];
};

const buildStlLayout = (configuration, batteryOffset, motorOffset) => {
  const exterior = configuration?.vehicleGeometry?.exteriorDimensions ?? {};
  const packaging = configuration?.packagingInputs ?? {};
  const envelope = packaging.availablePackEnvelope ?? {};
  const battery = configuration?.components?.battery ?? {};
  const motor = configuration?.components?.motor ?? {};
  const inverter = configuration?.components?.inverter ?? {};
  const batteryConfiguration = battery.configuration ?? {};
  const batteryDimensions = battery.dimensions ?? batteryConfiguration.dimensions ?? {};
  const vehicleLength = (safeNumber(exterior.lengthIn) ?? 190) * 25.4;
  const vehicleWidth = (safeNumber(exterior.widthIn) ?? 72) * 25.4;
  const vehicleHeight = (safeNumber(exterior.heightIn) ?? 56) * 25.4;
  const batterySize = [
    safeNumber(batteryDimensions.lengthMm) ?? 900,
    safeNumber(batteryDimensions.widthMm) ?? 700,
    safeNumber(batteryDimensions.heightMm) ?? 300,
  ];
  const motorSize = [580, 340, 340];
  const inverterSize = [420, 180, 280];
  const envelopeSize = [
    safeNumber(envelope.lengthMm) ?? 1200,
    safeNumber(envelope.widthMm) ?? 800,
    safeNumber(envelope.heightMm) ?? 350,
  ];
  const solids = [
    ["Vehicle_Envelope_Planning_Only", [0,0,vehicleHeight/2], [vehicleLength,vehicleWidth,vehicleHeight]],
    ["Available_Pack_Envelope", [-150,0,envelopeSize[2]/2], envelopeSize],
    ...(packaging.enclosureLayout === "split-multi-zone" && Array.isArray(packaging.installationZones) && packaging.installationZones.length
      ? packaging.installationZones.map((z, idx) => {
          const zSize = [safeNumber(z.lengthMm) ?? 800, safeNumber(z.widthMm) ?? 600, safeNumber(z.heightMm) ?? 200];
          const xPos = idx === 0 ? vehicleLength * 0.24 : idx === 1 ? -50 + batteryOffset.x : -vehicleLength * 0.30;
          const zPos = idx === 0 ? zSize[2] / 2 + 280 : zSize[2] / 2 + 100 + (idx === 1 ? batteryOffset.z : 0);
          return [`Battery_Zone_${idx + 1}`, [xPos, idx === 1 ? batteryOffset.y : 0, zPos], zSize];
        })
      : [["Battery_Pack", [-150+batteryOffset.x,batteryOffset.y,batterySize[2]/2+batteryOffset.z], batterySize]]),
    ["Motor_Drive_Unit", [vehicleLength*0.22+motorOffset.x,motorOffset.y,motorSize[2]/2+motorOffset.z], motorSize],
    ["Inverter", [-vehicleLength*0.28,480,inverterSize[2]/2], inverterSize],
  ];
  const lines = ["solid CEVOS_Planning_Only"];
  for (const [, center, size] of solids) {
    for (const triangle of boxTriangles(center, size)) {
      lines.push(`  facet normal ${triangleNormal(triangle).join(" ")}`, `    outer loop`);
      for (const vertex of triangle) lines.push(`      vertex ${vertex.join(" ")}`);
      lines.push(`    endloop`, `  endfacet`);
    }
  }
  lines.push("endsolid CEVOS_Planning_Only");
  return lines.join("\n");
};

const dxfLine = (x1,y1,x2,y2) => ["0","LINE","8","Packaging","10",String(x1),"20",String(y1),"11",String(x2),"21",String(y2)].join("\n");

const buildDxfLayout = (configuration, batteryOffset, motorOffset) => {
  const exterior = configuration?.vehicleGeometry?.exteriorDimensions ?? {};
  const packaging = configuration?.packagingInputs ?? {};
  const envelope = packaging.availablePackEnvelope ?? {};
  const battery = configuration?.components?.battery ?? {};
  const motor = configuration?.components?.motor ?? {};
  const batteryConfiguration = battery.configuration ?? {};
  const batteryDimensions = battery.dimensions ?? batteryConfiguration.dimensions ?? {};
  const vehicleLength = (safeNumber(exterior.lengthIn) ?? 190) * 25.4;
  const vehicleWidth = (safeNumber(exterior.widthIn) ?? 72) * 25.4;
  const batteryLength = safeNumber(batteryDimensions.lengthMm) ?? 900;
  const batteryWidth = safeNumber(batteryDimensions.widthMm) ?? 700;
  const batteryHeight = safeNumber(batteryDimensions.heightMm) ?? 300;
  const motorLength = 580;
  const motorWidth = 340;
  const envelopeLength = safeNumber(envelope.lengthMm) ?? 1200;
  const envelopeWidth = safeNumber(envelope.widthMm) ?? 800;
  const topEntities = [
    dxfLine(-vehicleLength/2,-vehicleWidth/2,vehicleLength/2,-vehicleWidth/2),
    dxfLine(vehicleLength/2,-vehicleWidth/2,vehicleLength/2,vehicleWidth/2),
    dxfLine(vehicleLength/2,vehicleWidth/2,-vehicleLength/2,vehicleWidth/2),
    dxfLine(-vehicleLength/2,vehicleWidth/2,-vehicleLength/2,-vehicleWidth/2),
    dxfLine(-150-envelopeLength/2,-envelopeWidth/2,-150+envelopeLength/2,-envelopeWidth/2),
    dxfLine(-150+envelopeLength/2,-envelopeWidth/2,-150+envelopeLength/2,envelopeWidth/2),
    dxfLine(-150+envelopeLength/2,envelopeWidth/2,-150-envelopeLength/2,envelopeWidth/2),
    dxfLine(-150-envelopeLength/2,envelopeWidth/2,-150-envelopeLength/2,-envelopeWidth/2),
  ];
  const batteryX = -150+batteryOffset.x;
  const batteryY = batteryOffset.y;
  topEntities.push(
    dxfLine(batteryX-batteryLength/2,batteryY-batteryWidth/2,batteryX+batteryLength/2,batteryY-batteryWidth/2),
    dxfLine(batteryX+batteryLength/2,batteryY-batteryWidth/2,batteryX+batteryLength/2,batteryY+batteryWidth/2),
    dxfLine(batteryX+batteryLength/2,batteryY+batteryWidth/2,batteryX-batteryLength/2,batteryY+batteryWidth/2),
    dxfLine(batteryX-batteryLength/2,batteryY+batteryWidth/2,batteryX-batteryLength/2,batteryY-batteryWidth/2),
  );
  const motorX = vehicleLength*0.22+motorOffset.x;
  const motorY = motorOffset.y;
  topEntities.push(
    dxfLine(motorX-motorLength/2,motorY-motorWidth/2,motorX+motorLength/2,motorY-motorWidth/2),
    dxfLine(motorX+motorLength/2,motorY-motorWidth/2,motorX+motorLength/2,motorY+motorWidth/2),
    dxfLine(motorX+motorLength/2,motorY+motorWidth/2,motorX-motorLength/2,motorY+motorWidth/2),
    dxfLine(motorX-motorLength/2,motorY+motorWidth/2,motorX-motorLength/2,motorY-motorWidth/2),
  );
  const text = [
    "999","CEVOS 3D Planning Visualization - Not Measured Donor CAD",
    "999","Vehicle envelope and component blocks are planning references only",
    "0","TEXT","8","Annotations","10","0","20",String(vehicleWidth/2+100),"40","50","1","Vehicle length mm",
    "0","TEXT","8","Annotations","10",String(batteryX),"20",String(batteryY+batteryWidth/2+80),"40","40","1",`Battery ${batteryLength} x ${batteryWidth} x ${batteryHeight} mm`,
  ].join("\n");
  return `0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n${topEntities.join("\n")}\n${text}\n0\nENDSEC\n0\nEOF\n`;
};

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

export default function CadPreparationWorkspace({ configuration, onReviewEvidence, onEditManualInputs, weightBalanceInputs, initialWeightBalanceInputs, weightBalanceEstimate, onPlacementChange }) {
  const [localInputs, setLocalInputs] = useState(() => initialWeightBalanceInputs ?? {});
  const [cadGeometry, setCadGeometry] = useState(null);
const [cadManifest, setCadManifest] = useState(null);
const [cadImportError, setCadImportError] = useState("");
const [cadImportMessage, setCadImportMessage] = useState("");
const handleGeometryImport = (event) => {
  const file = event.target.files?.[0];
  if (!file) return;

  try {
    const record = createCadGeometryRecord(file);
    setCadGeometry(record);
    setCadImportError("");
    setCadImportMessage(`${file.name} imported as unverified geometry.`);
  } catch (error) {
    setCadImportError(error.message);
    setCadImportMessage("");
  }

  event.target.value = "";
};

const handleManifestImport = async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;

  try {
    const manifest = await readCadManifest(file);
    setCadManifest(manifest);
    setCadImportError("");
    setCadImportMessage(`${file.name} engineering manifest imported.`);
  } catch (error) {
    setCadImportError(error.message);
    setCadImportMessage("");
  }

  event.target.value = "";
};
  const inputs = weightBalanceInputs ?? localInputs;
  const estimate = weightBalanceEstimate ?? getWeightBalanceEstimate(inputs);
  const offsets = getCadPlacementOffsets(inputs);
  const toViewportOffset = ({ xMm, yMm, zMm }) => ({ x: xMm, y: yMm, z: zMm });
  const batteryOffset = toViewportOffset(offsets.battery);
  const motorOffset = toViewportOffset(offsets.motor);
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
  const currentBatteryDimensions = batteryDimensions(battery, batteryConfiguration);
  const envelopeLength = safeNumber(packaging.availablePackEnvelope?.lengthMm);
  const envelopeWidth = safeNumber(packaging.availablePackEnvelope?.widthMm);
  const envelopeHeight = safeNumber(packaging.availablePackEnvelope?.heightMm);
  const batteryLength = safeNumber(currentBatteryDimensions?.lengthMm) ?? 900;
  const batteryWidth = safeNumber(currentBatteryDimensions?.widthMm) ?? 700;
  const batteryHeight = safeNumber(currentBatteryDimensions?.heightMm) ?? 300;
  const clearanceLength = safeNumber(packaging.clearanceMm?.lengthMm) ?? 0;
  const clearanceWidth = safeNumber(packaging.clearanceMm?.widthMm) ?? 0;
  const clearanceHeight = safeNumber(packaging.clearanceMm?.heightMm) ?? 0;
  const liveClearance = {
    x: envelopeLength == null ? null : envelopeLength - batteryLength - (clearanceLength * 2) - (Math.abs(batteryOffset.x) * 2),
    y: envelopeWidth == null ? null : envelopeWidth - batteryWidth - (clearanceWidth * 2) - (Math.abs(batteryOffset.y) * 2),
    z: envelopeHeight == null ? null : envelopeHeight - batteryHeight - (clearanceHeight * 2) - (Math.abs(batteryOffset.z) * 2),
  };

  const handlePlacementChange = (part, axis, value) => {
    if (onPlacementChange) onPlacementChange(part, axis, value);
    else setLocalInputs((current) => updateCadPlacementOffset(current, part, axis, value));
  };

    const handleExport = (format) => {
    const contents = format === "stl"
      ? buildStlLayout(configuration, batteryOffset, motorOffset)
      : buildDxfLayout(configuration, batteryOffset, motorOffset);

    downloadTextFile(
      contents,
      `CEVOS-CAD-${format === "stl" ? "planning-layout.stl" : "packaging-footprint.dxf"}`,
      format === "stl" ? "model/stl" : "application/dxf",
    );
  };
const handleManifestExport = () => {
  const manifest = buildCadEngineeringManifest(
    configuration,
    batteryOffset,
    motorOffset,
  );

  downloadTextFile(
    JSON.stringify(manifest, null, 2),
    "CEVOS-CAD-engineering-manifest.json",
    "application/json",
  );
};

  const handleAssemblyArchiveExport = async () => {
  try {
    const blob = await buildCadAssemblyArchive(configuration, {
      batteryOffset,
      motorOffset,
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "CEVOS-CAD-assembly.zip";

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);
  } catch (error) {
    console.error("CAD assembly export failed:", error);
  }
};

  return (
    <section className="cad-preparation-workspace" aria-labelledby="cad-preparation-heading">
      <header className="cad-preparation-header">
        <div>
          <p className="vehicle-details-eyebrow">Revision-pinned preparation</p>
          <h3 id="cad-preparation-heading">CAD Preparation</h3>
        </div>
        <strong className="cad-preparation-status">Fitment: Not Performed</strong>
      </header>
      <section className="cad-manual-priority-banner" role="status" aria-label="Manual Measurement & Input Priority">
        <div>
          <p className="vehicle-details-eyebrow">Physical measurement priority</p>
          <h4>Manual Measurement &amp; Input Priority</h4>
          <p>
            3D visualization uses planning assumptions until physical donor measurements are entered.
            The following inputs still require manual donor data:
          </p>
          <ul>
            {!donorGeometry.dimensions && <li>Donor internal dimensions</li>}
            {!donorGeometry.mountingDatums && <li>Mounting datums</li>}
            {!safeNumber(packaging.availablePackEnvelope?.lengthMm) && <li>Available pack envelope length</li>}
            {!safeNumber(packaging.availablePackEnvelope?.widthMm) && <li>Available pack envelope width</li>}
            {!safeNumber(packaging.availablePackEnvelope?.heightMm) && <li>Available pack envelope height</li>}
            {!safeNumber(packaging.clearanceMm?.lengthMm) && <li>Length clearance margin</li>}
            {!safeNumber(packaging.clearanceMm?.widthMm) && <li>Width clearance margin</li>}
            {!safeNumber(packaging.clearanceMm?.heightMm) && <li>Height clearance margin</li>}
          </ul>
        </div>
        <div className="cad-manual-priority-actions">
          {onEditManualInputs && (
            <button type="button" onClick={onEditManualInputs}>Enter / Edit Manual Packaging Inputs</button>
          )}
          {onReviewEvidence && (
            <button type="button" onClick={() => onReviewEvidence(null)}>Review Evidence &amp; Verification</button>
          )}
        </div>
      </section>

      <p className="cad-preparation-disclaimer">
        This view organizes available references and assumptions. It does not create donor geometry
        or establish battery fitment.
      </p>

      <section className="cad-fabrication-toolbar" aria-label="CAD and Fabrication Export">
        <div>
          <p className="vehicle-details-eyebrow">CAD & Fabrication Export</p>
          <strong>Planning handoff: Fitment not performed</strong>
        </div>
        <div>
          <button type="button" aria-label="Download STL" onClick={() => handleExport("stl")}>Download STL</button>
          <button type="button" aria-label="Download DXF" onClick={() => handleExport("dxf")}>Download DXF</button>
          <button
  type="button"
  aria-label="Download Engineering Manifest"
  onClick={handleManifestExport}
>
  Download Engineering Manifest
</button>
<button
  type="button"
  aria-label="Download CAD Assembly ZIP"
  onClick={handleAssemblyArchiveExport}
>
  Download CAD Assembly ZIP
</button>
        </div>
      </section>
<section className="cad-exchange-panel" aria-label="FreeCAD exchange">
  <h4>FreeCAD Engineering Exchange</h4>
  <p>
    Import geometry and engineering records returned from FreeCAD.
    Imported files remain unverified until engineering review.
  </p>

  <label>
    Import 3D Geometry (STL, STEP, STP)
    <input
      type="file"
      accept=".stl,.step,.stp"
      onChange={handleGeometryImport}
    />
  </label>

  <label>
    Import Engineering Manifest (JSON)
    <input
      type="file"
      accept=".json,application/json"
      onChange={handleManifestImport}
    />
  </label>

  {cadGeometry && (
    <p>
      Geometry: <strong>{cadGeometry.fileName}</strong>
      {" — "}{cadGeometry.format.toUpperCase()}
      {" — "}{cadGeometry.verificationStatus}
    </p>
  )}

  {cadManifest && (
    <p>
      Manifest: <strong>{cadManifest.fileName}</strong>
      {" — "}{cadManifest.verificationStatus}
    </p>
  )}

  {cadImportMessage && <p role="status">{cadImportMessage}</p>}
  {cadImportError && <p role="alert">{cadImportError}</p>}
</section>
      <CadPackagingViewport
  configuration={configuration}
    cadGeometry={cadGeometry}
        weightBalanceInputs={weightBalanceInputs}
        batteryOffset={batteryOffset}
        motorOffset={motorOffset}
        onPlacementChange={handlePlacementChange}
      />

      <section className="cad-axle-telemetry" aria-labelledby="cad-axle-heading">
        <header>
          <h4 id="cad-axle-heading">Axle Load &amp; Weight Distribution Telemetry</h4>
          <strong className="cad-viewport-badge cad-viewport-badge-planning">Unverified planning inputs</strong>
        </header>
        <p>Scale weights and wheelbase are user inputs, not independently verified. Positive X moves toward the front; Y and Z do not affect this static two-axle estimate. Entered component positions describe the current slider placement.</p>
        {estimate.status === "calculated" ? (
          <dl>
            <div><dt>Front / Rear Weight Split</dt><dd>{estimate.frontAxlePercent.toFixed(1)}% / {estimate.rearAxlePercent.toFixed(1)}%</dd></div>
            <div><dt>Estimated Front / Rear Axle Loads</dt><dd>{Math.round(estimate.frontAxleLoadLb).toLocaleString()} lb / {Math.round(estimate.rearAxleLoadLb).toLocaleString()} lb</dd></div>
            <div><dt>GVWR Margin</dt><dd>{estimate.grossVehicleWeightRating ? `${Math.round(estimate.grossVehicleWeightRating.differenceLb).toLocaleString()} lb` : "Not provided"}</dd></div>
          </dl>
        ) : (
          <p>{estimate.status === "invalid" ? `Invalid inputs: ${estimate.errors.join(" ")}` : `Inputs needed: ${(estimate.missing ?? []).join(", ")}`}</p>
        )}
      </section>

      <section className="cad-live-clearance" aria-label="Live packaging clearance margins">
        <h4>Live Clearance Margins</h4>
        <div>
          <span>X: {liveClearance.x == null ? "Not provided" : `${Math.round(liveClearance.x)} mm remaining`}</span>
          <span>Y: {liveClearance.y == null ? "Not provided" : `${Math.round(liveClearance.y)} mm remaining`}</span>
          <span>Z: {liveClearance.z == null ? "Not provided" : `${Math.round(liveClearance.z)} mm remaining`}</span>
        </div>
      </section>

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