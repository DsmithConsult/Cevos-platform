import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { ContactShadows, Edges, Grid, OrbitControls } from "@react-three/drei";
import { DoubleSide, Shape } from "three";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";

const INCH_TO_M = 0.0254;
const MM_TO_M = 0.001;
function ImportedCadGeometry({ cadGeometry, wireframe }) {
  const [geometry, setGeometry] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let loadedGeometry = null;

    if (!cadGeometry?.file || cadGeometry.format !== "stl") {
      setGeometry(null);
      return undefined;
    }

    const load = async () => {
      try {
        const buffer = await cadGeometry.file.arrayBuffer();
        const loader = new STLLoader();
        const result = loader.parse(buffer);

        result.computeVertexNormals();

        if (active) {
          loadedGeometry = result;
          setGeometry(result);
          setError("");
        } else {
          result.dispose();
        }
      } catch {
        if (active) {
          setGeometry(null);
          setError("Unable to load imported STL geometry.");
        }
      }
    };

    load();

    return () => {
      active = false;
      loadedGeometry?.dispose();
    };
  }, [cadGeometry]);

  if (!geometry) return null;

  return (
    <mesh geometry={geometry} scale={[0.001, 0.001, 0.001]}>
      <meshStandardMaterial
        color="#38bdf8"
        transparent
        opacity={0.65}
        wireframe={wireframe}
        roughness={0.4}
        metalness={0.2}
      />
    </mesh>
  );
}

const toNumber = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

export function getSilhouetteArchetype(vehicle = {}, exterior = {}) {
  const identity = `${vehicle.make ?? ""} ${vehicle.model ?? ""} ${vehicle.trim ?? ""}`.toLowerCase();
  const bodyStyle = String(vehicle.bodyStyle ?? "").toLowerCase();
  if (/\b(transit|sprinter|promaster|express|e-?350|mt-?45|van|cutaway)\b/.test(identity)
      || /\b(van|cutaway)\b/.test(bodyStyle)) return "Cargo Van / Step Van / Cutaway";
  if (/\b(f-?150|f-?250|silverado|sierra|ram\s*(1500|2500)|tacoma|tundra|colorado|frontier|ranger|pickup|truck)\b/.test(identity)
      || /\b(pickup|truck)\b/.test(bodyStyle)) return "Pickup Truck";
  if (/\b(qx60|explorer|highlander|4runner|wrangler|bronco|tahoe|expedition|yukon|grand cherokee|durango|rav4|cr-?v|equinox|rogue|outback|forester|pilot)\b/.test(identity)
      || /\b(suv|crossover|sport utility|wagon)\b/.test(bodyStyle)) return "SUV / Crossover";
  if (/\b(accord|civic|camry|corolla|model 3|sedan|coupe)\b/.test(identity)
      || /\b(sedan|coupe|saloon)\b/.test(bodyStyle)) return "Sedan / Coupe";
  const height = toNumber(exterior.heightIn);
  const wheelbase = toNumber(exterior.wheelbaseIn);
  if (height > 0 && wheelbase > 0) {
    const proportion = height / wheelbase;
    if (proportion >= 0.68) return "Cargo Van / Step Van / Cutaway";
    if (proportion >= 0.58) return "SUV / Crossover";
    return "Sedan / Coupe";
  }
  return "Generic Reference";
}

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

export function getSilhouetteDimensions(exterior = {}) {
  const dimension = (value, fallback) => {
    const meters = inchesToMeters(value);
    return meters > 0 ? meters : fallback;
  };
  return {
    length: dimension(exterior.lengthIn, 4.83),
    width: dimension(exterior.widthIn, 1.83),
    height: dimension(exterior.heightIn, 1.42),
    wheelbase: dimension(exterior.wheelbaseIn, 2.79),
  };
}

const SILHOUETTE_PROFILES = {
  "Pickup Truck": [[-0.5, 0], [0.5, 0], [0.5, 0.42], [0.42, 0.53], [0.22, 0.56], [0.13, 0.91], [0.05, 1], [-0.19, 1], [-0.25, 0.91], [-0.25, 0.48], [-0.5, 0.48]],
  "Cargo Van / Step Van / Cutaway": [[-0.5, 0], [0.5, 0], [0.5, 0.33], [0.45, 0.43], [0.34, 0.45], [0.25, 0.91], [0.18, 1], [-0.48, 1], [-0.5, 0.93]],
  "SUV / Crossover": [[-0.5, 0], [0.5, 0], [0.5, 0.35], [0.42, 0.47], [0.25, 0.51], [0.12, 0.9], [0.03, 1], [-0.34, 1], [-0.45, 0.88], [-0.5, 0.38]],
  "Sedan / Coupe": [[-0.5, 0], [0.5, 0], [0.5, 0.35], [0.42, 0.46], [0.24, 0.49], [0.09, 0.94], [0, 1], [-0.21, 1], [-0.34, 0.54], [-0.47, 0.47], [-0.5, 0.35]],
  "Generic Reference": [[-0.5, 0], [0.5, 0], [0.5, 0.5], [0.3, 0.55], [0.15, 1], [-0.3, 1], [-0.5, 0.5]],
};

function VehicleShell({ exterior, archetype, wireframe, onInspect }) {
  const { length, width, height, wheelbase } = getSilhouetteDimensions(exterior);
  const wheelRadius = Math.min(0.34, height * 0.22);
  const wheelWidth = Math.min(0.22, width * 0.14);
  const axleOffset = wheelbase / 2;
  const shape = useMemo(() => {
    const profile = SILHOUETTE_PROFILES[archetype];
    const result = new Shape();
    profile.forEach(([x, y], index) => {
      if (index === 0) result.moveTo(x * length, y * height);
      else result.lineTo(x * length, y * height);
    });
    result.closePath();
    return result;
  }, [archetype, length, height]);
  const hasFrameRails = ["Pickup Truck", "Cargo Van / Step Van / Cutaway"].includes(archetype);

  return (
    <group>
      <mesh
        position={[0, 0, -width / 2]}
        onClick={(event) => {
          event.stopPropagation();
          onInspect({
            name: `${archetype} illustrative exterior`,
            dimensions: { lengthIn: exterior.lengthIn, widthIn: exterior.widthIn, heightIn: exterior.heightIn, wheelbaseIn: exterior.wheelbaseIn },
            state: "planning",
          });
        }}
      >
        <extrudeGeometry args={[shape, { depth: width, bevelEnabled: false }]} />
        <meshPhysicalMaterial
          color="#94a3b8"
          transparent
          opacity={wireframe ? 0.32 : 0.10}
          wireframe={wireframe}
          depthWrite={false}
          roughness={0.45}
          metalness={0.25}
          side={DoubleSide}
        />
        <Edges color="#94a3b8" threshold={25} transparent opacity={0.45} />
      </mesh>
      {hasFrameRails && [-1, 1].map((side) => (
        <mesh key={`rail-${side}`} position={[0, height * 0.12, side * width * 0.28]}>
          <boxGeometry args={[wheelbase, height * 0.055, width * 0.045]} />
          <meshStandardMaterial color="#94a3b8" transparent opacity={wireframe ? 0.7 : 0.45} wireframe={wireframe} depthWrite={false} />
        </mesh>
      ))}
      {[-axleOffset, axleOffset].flatMap((x) => [-1, 1].map((side) => (
        <mesh
          key={`${x}-${side}`}
          position={[x, wheelRadius, side * (width / 2 - wheelWidth / 2)]}
          rotation={[Math.PI / 2, 0, 0]}
        >
          <cylinderGeometry args={[wheelRadius, wheelRadius, wheelWidth, 24]} />
          <meshStandardMaterial color="#64748b" transparent opacity={wireframe ? 0.2 : 0.78} wireframe={wireframe} />
        </mesh>
      )))}
    </group>
  );
}

function ViewControls({ exterior, cameraPreset }) {
  const { camera, size } = useThree();
  const controls = useRef();
  const { length, width, height, wheelbase } = getSilhouetteDimensions(exterior);
  const radius = Math.hypot(Math.max(length, wheelbase) / 2, width / 2, height / 2);
  const verticalHalfAngle = camera.fov * Math.PI / 360;
  const horizontalHalfAngle = Math.atan(Math.tan(verticalHalfAngle) * Math.max(size.width / Math.max(size.height, 1), 0.01));
  const distance = radius / Math.sin(Math.min(verticalHalfAngle, horizontalHalfAngle)) * 1.15;

  useEffect(() => {
    const directions = {
      iso: [1, 0.75, 1], top: [0, 1, 0.001], side: [0, 0, 1], front: [1, 0, 0],
    };
    const direction = directions[cameraPreset] ?? directions.iso;
    const magnitude = Math.hypot(...direction);
    camera.position.set(direction[0] / magnitude * distance, height / 2 + direction[1] / magnitude * distance, direction[2] / magnitude * distance);
    camera.lookAt(0, height / 2, 0);
    camera.updateProjectionMatrix();
    if (controls.current) {
      controls.current.target.set(0, height / 2, 0);
      controls.current.update();
    }
  }, [camera, cameraPreset, distance, height]);

  return <OrbitControls ref={controls} makeDefault minDistance={0.5} maxDistance={distance * 3} />;
}

function Scene({ configuration, cadGeometry, weightBalanceInputs, batteryOffset, motorOffset, explode, wireframe, onInspect, cameraPreset }) {
  const exterior = configuration?.vehicleGeometry?.exteriorDimensions ?? {};
  const archetype = getSilhouetteArchetype(configuration?.vehicle, exterior);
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
  const presetId = weightBalanceInputs?.batteryInstallationPreset || "";
  const presetZonesMap = {
    "2-zone-tunnel-rear": [
      { zoneName: "Tunnel Spine Pack", lengthMm: 1650, widthMm: 420, heightMm: 190, pos: [-0.05, 0.20, 0] },
      { zoneName: "Rear Cargo Well Pack", lengthMm: 1100, widthMm: 880, heightMm: 210, pos: [-vehicleLength * 0.30, 0.22, 0] },
    ],
    "3-zone-front-tunnel-rear": [
      { zoneName: "Front Bay Cradle", lengthMm: 850, widthMm: 700, heightMm: 240, pos: [vehicleLength * 0.24, 0.40, 0] },
      { zoneName: "Center Tunnel Spine", lengthMm: 1750, widthMm: 450, heightMm: 200, pos: [-0.05, 0.20, 0] },
      { zoneName: "Rear Fuel/Cargo Well", lengthMm: 1150, widthMm: 900, heightMm: 220, pos: [-vehicleLength * 0.30, 0.22, 0] },
    ],
  };
  const activePresetZones = presetId === "1-zone-underfloor"
    ? null
    : (presetZonesMap[presetId] || (packaging.enclosureLayout === "split-multi-zone" && Array.isArray(packaging.installationZones) && packaging.installationZones.length > 0 ? packaging.installationZones : null));
  const isSplitLayout = Array.isArray(activePresetZones) && activePresetZones.length > 0;
  const splitZones = isSplitLayout
    ? activePresetZones.map((zone, idx) => {
        const zl = mmToMeters(zone.lengthMm) ?? 0.8;
        const zw = mmToMeters(zone.widthMm) ?? 0.6;
        const zh = mmToMeters(zone.heightMm) ?? 0.2;
        const defaultX = idx === 0 ? vehicleLength * 0.24 : idx === 1 ? -0.05 : -vehicleLength * 0.30;
        const defaultY = idx === 0 ? zh * 0.5 + 0.28 : zh * 0.5 + 0.10;
        return {
          name: zone.zoneName || `Battery Zone ${idx + 1}`,
          dimensions: [zl, zh, zw],
          position: zone.pos || [defaultX, defaultY, 0],
          rawDimensions: { lengthMm: zone.lengthMm, widthMm: zone.widthMm, heightMm: zone.heightMm },
        };
      })
    : [];
  const totalZoneVolumeL = isSplitLayout
    ? packaging.installationZones.reduce((sum, z) => sum + ((toNumber(z.lengthMm) ?? 0) * (toNumber(z.widthMm) ?? 0) * (toNumber(z.heightMm) ?? 0)) / 1e6, 0)
    : 0;
  const packVolumeL = (batteryLength * batteryWidth * batteryHeight) * 1000;
  const interference = isSplitLayout
    ? packVolumeL > totalZoneVolumeL * 0.85
    : (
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
      <VehicleShell exterior={exterior} archetype={archetype} wireframe={wireframe} onInspect={onInspect} />
      <ImportedCadGeometry
  cadGeometry={cadGeometry}
  wireframe={wireframe}
/>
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
      {isSplitLayout ? splitZones.map((zone, idx) => (
        <PartBox
          key={zone.name}
          name={`${battery.name || "Split Pack"} — ${zone.name}`}
          dimensions={zone.dimensions}
          position={zone.position}
          placementOffset={idx === 1 ? batteryOffset : { x: 0, y: 0, z: 0 }}
          state={batteryState}
          explode={explode}
          wireframe={wireframe}
          onInspect={(part) => onInspect({ ...part, massLb: batteryMass ? Math.round(batteryMass / splitZones.length) : null, dimensions: zone.rawDimensions })}
        />
      )) : (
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
      )}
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
      <ViewControls exterior={exterior} cameraPreset={cameraPreset} />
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

export default function CadPackagingViewport({ configuration = {}, cadGeometry = null, weightBalanceInputs, batteryOffset = { x: 0, y: 0, z: 0 }, motorOffset = { x: 0, y: 0, z: 0 }, onPlacementChange }) {
  const [explode, setExplode] = useState(1);
  const [wireframe, setWireframe] = useState(false);
  const [cameraPreset, setCameraPreset] = useState("iso");
  const [inspected, setInspected] = useState(null);
  const archetype = getSilhouetteArchetype(configuration?.vehicle, configuration?.vehicleGeometry?.exteriorDimensions);
  const archetypeLabel = archetype === "Pickup Truck" ? "Pickup Truck (Ladder Frame)" : archetype;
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

  return (
    <section className="cad-viewport" aria-labelledby="cad-viewport-heading">
      <header className="cad-viewport-header">
        <div>
          <p className="vehicle-details-eyebrow">Planning visualization</p>
          <h3 id="cad-viewport-heading">Packaging Viewport</h3>
        </div>
        <div className="cad-viewport-badges">
          <span className="cad-viewport-badge cad-viewport-badge-planning">3D Planning Visualization</span>
          <span className="cad-viewport-badge cad-viewport-badge-planning">3D Planning Silhouette: {archetypeLabel} · Illustrative reference</span>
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
            camera={{ position: [6, 4.5, 6], fov: 38, near: 0.01, far: 1000 }}
            shadows
            dpr={[1, 1.5]}
            gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
            onCreated={({ gl }) => {
              gl.domElement.setAttribute("aria-label", "Interactive 3D packaging visualization");
              gl.domElement.setAttribute("role", "img");
            }}
          >
            <Scene configuration={configuration} cadGeometry={cadGeometry} weightBalanceInputs={weightBalanceInputs} batteryOffset={batteryOffset} motorOffset={motorOffset} explode={explode} wireframe={wireframe} onInspect={setInspected} cameraPreset={cameraPreset} />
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
