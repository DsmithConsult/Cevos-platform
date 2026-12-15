import React, { useMemo, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { ContactShadows, Grid, OrbitControls } from "@react-three/drei";

const INCH_TO_M = 0.0254;
const MM_TO_M = 0.001;

const toNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const statusColor = {
  measured: "#4ade80",
  verified: "#4ade80",
  fits: "#4ade80",
  planning: "#facc15",
  unverified: "#facc15",
  unknown: "#facc15",
  interference: "#f87171",
};

const verificationStatus = (part) => {
  const provenance = part?.configuration?.specificationProvenance ?? part?.specificationProvenance ?? {};
  const statuses = Object.values(provenance)
    .map((entry) => entry?.status)
    .filter(Boolean);
  if (statuses.length === 0) return "unknown";
  if (statuses.every((status) => ["verified", "measured"].includes(String(status).toLowerCase()))) return "measured";
  return "planning";
};

const inchesToMeters = (value) => {
  const number = toNumber(value);
  return number == null ? null : number * INCH_TO_M;
};

const mmToMeters = (value) => {
  const number = toNumber(value);
  return number == null ? null : number * MM_TO_M;
};

function PartBox({ name, dimensions, position, placementOffset = { x: 0, y: 0, z: 0 }, state, explode, wireframe, onInspect }) {
  const safeDimensions = dimensions.map((value) => Math.max(value ?? 0.1, 0.1));
  const safePosition = [
    position[0] + (placementOffset.x || 0) * MM_TO_M,
    position[1] + (placementOffset.y || 0) * MM_TO_M,
    position[2] + (placementOffset.z || 0) * MM_TO_M,
  ];
  const color = statusColor[state] || statusColor.planning;

  return (
    <group position={safePosition}>
      <mesh
        castShadow
        receiveShadow
        onClick={(event) => {
          event.stopPropagation();
          onInspect({ name, dimensions, state });
        }}
      >
        <boxGeometry args={safeDimensions} />
        <meshStandardMaterial
          color={color}
          transparent
          opacity={wireframe ? 0.15 : 0.72}
          wireframe={wireframe}
          roughness={0.28}
          metalness={0.35}
        />
      </mesh>
    </group>
  );
}

function VehicleShell({ exterior, wireframe, onInspect }) {
  const length = inchesToMeters(exterior.lengthIn) ?? 4.83;
  const width = inchesToMeters(exterior.widthIn) ?? 1.83;
  const height = inchesToMeters(exterior.heightIn) ?? 1.42;
  const wheelbase = inchesToMeters(exterior.wheelbaseIn) ?? 2.79;
  const wheelRadius = 0.34;
  const wheelWidth = 0.22;
  const axleOffset = wheelbase / 2;

  return (
    <group>
      <mesh
        position={[0, height * 0.44, 0]}
        onClick={(event) => {
          event.stopPropagation();
          onInspect({
            name: "Vehicle exterior",
            dimensions: { lengthIn: exterior.lengthIn, widthIn: exterior.widthIn, heightIn: exterior.heightIn, wheelbaseIn: exterior.wheelbaseIn },
            state: "planning",
          });
        }}
      >
        <boxGeometry args={[length, height * 0.72, width]} />
        <meshPhysicalMaterial
          color="#94a3b8"
          transparent
          opacity={wireframe ? 0.08 : 0.12}
          wireframe={wireframe}
          roughness={0.45}
          metalness={0.25}
          side={2}
        />
      </mesh>
      {[-axleOffset, axleOffset].flatMap((x) => [-1, 1].map((side) => (
        <mesh
          key={`${x}-${side}`}
          position={[x, wheelRadius, side * (width * 0.46)]}
          rotation={[Math.PI / 2, 0, 0]}
        >
          <cylinderGeometry args={[wheelRadius, wheelRadius, wheelWidth, 24]} />
          <meshStandardMaterial color="#64748b" transparent opacity={wireframe ? 0.2 : 0.78} wireframe={wireframe} />
        </mesh>
      )))}
    </group>
  );
}

function Scene({ configuration, batteryOffset, motorOffset, explode, wireframe, onInspect }) {
  const exterior = configuration?.vehicleGeometry?.exteriorDimensions ?? {};
  const packaging = configuration?.packagingInputs ?? {};
  const envelope = packaging.availablePackEnvelope ?? {};
  const clearance = packaging.clearanceMm ?? {};
  const battery = configuration?.components?.battery ?? {};
  const motor = configuration?.components?.motor ?? {};
  const inverter = configuration?.components?.inverter ?? {};

  const vehicleLength = inchesToMeters(exterior.lengthIn) ?? 4.83;
  const batteryConfiguration = battery.configuration ?? {};
  const batteryDimensions = battery.dimensions ?? batteryConfiguration.dimensions ?? {};
  const batteryLength = mmToMeters(batteryDimensions.lengthMm ?? null) ?? 0.9;
  const batteryWidth = mmToMeters(batteryDimensions.widthMm ?? null) ?? 0.7;
  const batteryHeight = mmToMeters(batteryDimensions.heightMm ?? null) ?? 0.3;

  const motorMass = toNumber(motor.motorMassLb);
  const batteryMass = toNumber(battery.weightLb);
  const envelopeLength = mmToMeters(envelope.lengthMm);
  const envelopeWidth = mmToMeters(envelope.widthMm);
  const envelopeHeight = mmToMeters(envelope.heightMm);
  const requiredLength = batteryLength + (2 * (mmToMeters(clearance.lengthMm) ?? 0)) + (Math.abs(batteryOffset.x || 0) * MM_TO_M * 2);
  const requiredWidth = batteryWidth + (2 * (mmToMeters(clearance.widthMm) ?? 0)) + (Math.abs(batteryOffset.y || 0) * MM_TO_M * 2);
  const requiredHeight = batteryHeight + (2 * (mmToMeters(clearance.heightMm) ?? 0)) + (Math.abs(batteryOffset.z || 0) * MM_TO_M * 2);
  const interference = (
    (envelopeLength != null && requiredLength > envelopeLength)
    || (envelopeWidth != null && requiredWidth > envelopeWidth)
    || (envelopeHeight != null && requiredHeight > envelopeHeight)
  );
  const batteryState = interference
    ? "interference"
    : verificationStatus(battery) === "measured" ? "measured" : "planning";
  const motorState = verificationStatus(motor) === "measured" ? "measured" : "planning";
  const inverterState = verificationStatus(inverter) === "measured" ? "measured" : "planning";
  const envelopeState = interference ? "interference" : envelopeLength == null && envelopeWidth == null && envelopeHeight == null ? "planning" : "planning";

  const envelopeSize = [
    envelopeLength ?? 1.2,
    envelopeHeight ?? 0.35,
    envelopeWidth ?? 0.8,
  ];

  return (
    <>
      <color attach="background" args={["#101418"]} />
      <ambientLight intensity={0.75} />
      <hemisphereLight intensity={0.7} color="#bae6fd" groundColor="#111827" />
      <directionalLight position={[4, 7, 5]} intensity={1.4} castShadow />
      <Grid
        position={[0, -0.02, 0]}
        args={[Math.max(vehicleLength * 1.25, 6), Math.max(vehicleLength * 1.25, 6)]}
        cellSize={0.25}
        sectionSize={1}
        cellColor="#334155"
        sectionColor="#475569"
        fadeDistance={12}
        fadeStrength={1}
        infiniteGrid
      />
      <VehicleShell exterior={exterior} wireframe={wireframe} onInspect={onInspect} />
      <mesh
        position={[-0.15, envelopeSize[1] * 0.5 + 0.08, 0]}
        onClick={(event) => {
          event.stopPropagation();
          onInspect({
            name: "Available Pack Envelope",
            dimensions: envelope,
            clearance,
            state: envelopeState,
          });
        }}
      >
        <boxGeometry args={envelopeSize} />
        <meshStandardMaterial
          color={statusColor[envelopeState]}
          transparent
          opacity={wireframe ? 0.12 : 0.24}
          wireframe={wireframe}
          depthWrite={!wireframe}
        />
      </mesh>
      <PartBox
        name={battery.name || "Battery Pack"}
        dimensions={[batteryLength, batteryHeight, batteryWidth]}
        position={[-0.15, batteryHeight * 0.5 + 0.08, 0]}
        placementOffset={batteryOffset}
        state={batteryState}
        explode={explode}
        wireframe={wireframe}
        onInspect={(part) => onInspect({ ...part, massLb: batteryMass, dimensions: batteryDimensions })}
      />
      <PartBox
        name={motor.name || "Motor / Drive Unit"}
        dimensions={[0.58, 0.34, 0.34]}
        position={[vehicleLength * 0.22, 0.34, 0]}
        placementOffset={motorOffset}
        state={motorState}
        explode={explode}
        wireframe={wireframe}
        onInspect={(part) => onInspect({ ...part, massLb: motorMass, dimensions: motor })}
      />
      <PartBox
        name={inverter.exactPartNumber || "Inverter"}
        dimensions={[0.42, 0.18, 0.28]}
        position={[vehicleLength * -0.28, 0.42, 0.48]}
        state={inverterState}
        explode={explode}
        wireframe={wireframe}
        onInspect={(part) => onInspect({ ...part, dimensions: inverter })}
      />
      <ContactShadows position={[0, -0.01, 0]} opacity={0.45} scale={Math.max(vehicleLength * 1.3, 6)} blur={2.4} />
      <OrbitControls makeDefault minDistance={2} maxDistance={12} />
    </>
  );
}

function WebGlFallback({ configuration }) {
  const exterior = configuration?.vehicleGeometry?.exteriorDimensions ?? {};
  const packaging = configuration?.packagingInputs ?? {};
  const envelope = packaging.availablePackEnvelope ?? {};
  const battery = configuration?.components?.battery ?? {};
  const motor = configuration?.components?.motor ?? {};
  const inverter = configuration?.components?.inverter ?? {};

  return (
    <div className="cad-viewport-fallback" role="img" aria-label="Planning visualization unavailable without WebGL">
      <div className="cad-viewport-fallback-shell">
        <strong>3D preview unavailable</strong>
        <span>WebGL is unavailable; showing configuration summary only.</span>
      </div>
      <dl>
        <div><dt>Vehicle</dt><dd>{exterior.lengthIn || "?"} × {exterior.widthIn || "?"} × {exterior.heightIn || "?"} in</dd></div>
        <div><dt>Available envelope</dt><dd>{envelope.lengthMm || "?"} × {envelope.widthMm || "?"} × {envelope.heightMm || "?"} mm</dd></div>
        <div><dt>Battery</dt><dd>{battery.name || "Not selected"} · {battery.weightLb || "?"} lb</dd></div>
        <div><dt>Motor</dt><dd>{motor.name || "Not selected"} · {motor.motorMassLb || "?"} lb</dd></div>
        <div><dt>Inverter</dt><dd>{inverter.exactPartNumber || "Not provided"}</dd></div>
      </dl>
    </div>
  );
}

export default function CadPackagingViewport({ configuration = {}, batteryOffset = { x: 0, y: 0, z: 0 }, motorOffset = { x: 0, y: 0, z: 0 }, onPlacementChange }) {
  const [explode, setExplode] = useState(1);
  const [wireframe, setWireframe] = useState(false);
  const [cameraPreset, setCameraPreset] = useState("iso");
  const [inspected, setInspected] = useState(null);
  const [webGlAvailable] = useState(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return false;
    if (/jsdom/i.test(globalThis.navigator?.userAgent || "")) return false;
    if (!window.WebGLRenderingContext && !window.WebGL2RenderingContext) return false;
    try {
      const canvas = document.createElement("canvas");
      return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
    } catch {
      return false;
    }
  });

  const camera = useMemo(() => ({
    iso: [6, 4.5, 6],
    top: [0, 8, 0.01],
    side: [8, 1.5, 0],
    front: [0, 1.5, 8],
  }[cameraPreset] || [6, 4.5, 6]), [cameraPreset]);

  return (
    <section className="cad-viewport" aria-labelledby="cad-viewport-heading">
      <header className="cad-viewport-header">
        <div>
          <p className="vehicle-details-eyebrow">Planning visualization</p>
          <h3 id="cad-viewport-heading">Packaging Viewport</h3>
        </div>
        <div className="cad-viewport-badges">
          <span className="cad-viewport-badge cad-viewport-badge-planning">3D Planning Visualization</span>
          <span className="cad-viewport-badge cad-viewport-badge-measured">Measured Donor CAD: Not Available</span>
        </div>
      </header>

      <div className="cad-viewport-toolbar" aria-label="3D viewport controls">
        {[["iso", "3D Iso"], ["top", "Top"], ["side", "Side"], ["front", "Front"]].map(([id, label]) => (
          <button key={id} type="button" aria-pressed={cameraPreset === id} onClick={() => setCameraPreset(id)}>{label}</button>
        ))}
        <label>
          Explode View
          <input type="range" min="1" max="2" step="0.05" value={explode} onChange={(event) => setExplode(Number(event.target.value))} />
        </label>
        <button type="button" aria-pressed={wireframe} onClick={() => setWireframe((value) => !value)}>
          {wireframe ? "X-Ray" : "Wireframe / X-Ray"}
        </button>
        {["Battery", "Motor"].map((part) => {
          const offset = part === "Battery" ? batteryOffset : motorOffset;
          const axisLabels = { x: "X", y: "Y", z: "Z" };
          return (
            <fieldset className="cad-placement-offsets" key={part}>
              <legend>{part} offset</legend>
              {["x", "y", "z"].map((axis) => (
                <label key={axis}>
                  {axisLabels[axis]} (mm)
                  <input
                    type="range"
                    aria-label={`${part} ${axis.toUpperCase()} offset (mm)`}
                    min="-500"
                    max="500"
                    step="10"
                    value={offset[axis] || 0}
                    onChange={(event) => onPlacementChange?.(part.toLowerCase(), axis, Number(event.target.value))}
                  />
                  <output>{offset[axis] || 0}</output>
                </label>
              ))}
            </fieldset>
          );
        })}
      </div>

      <div className="cad-viewport-stage">
        {webGlAvailable ? (
          <Canvas
            camera={{ position: camera, fov: 38, near: 0.01, far: 100 }}
            shadows
            dpr={[1, 1.5]}
            gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
            onCreated={({ gl }) => {
              gl.domElement.setAttribute("aria-label", "Interactive 3D packaging visualization");
              gl.domElement.setAttribute("role", "img");
            }}
          >
            <Scene configuration={configuration} batteryOffset={batteryOffset} motorOffset={motorOffset} explode={explode} wireframe={wireframe} onInspect={setInspected} />
          </Canvas>
        ) : (
          <WebGlFallback configuration={configuration} />
        )}
      </div>

      <aside className="cad-viewport-inspector" aria-live="polite">
        {inspected ? (
          <>
            <strong>{inspected.name}</strong>
            <span>{typeof inspected.dimensions === "object" ? Object.entries(inspected.dimensions).map(([key, value]) => `${key}: ${value ?? "?"}`).join(" · ") : "Dimensions unavailable"}</span>
            {inspected.massLb != null && <span>Mass: {inspected.massLb} lb</span>}
            <span>State: {inspected.state}</span>
          </>
        ) : (
          <span>Select a vehicle, envelope, or component to inspect dimensions and mass.</span>
        )}
      </aside>

      <div className="cad-viewport-legend" aria-label="Visualization status legend">
        <span><i className="cad-state-measured" /> Measured / verified / fits</span>
        <span><i className="cad-state-planning" /> Unverified planning assumption</span>
        <span><i className="cad-state-interference" /> Dimensional interference</span>
      </div>
    </section>
  );
}
