 const numberOrNull = (value) => {
  const number = Number(value);
  return value !== null && value !== undefined && value !== "" && Number.isFinite(number)
    ? number
    : null;
};

const componentRecord = (component = {}, dimensions = {}, planningDimensions = {}, identity = {}, provenance = {}) => {
  const suppliedDimensionsMm = {
    length: numberOrNull(dimensions.lengthMm),
    width: numberOrNull(dimensions.widthMm),
    height: numberOrNull(dimensions.heightMm),
  };

  const suppliedCount = Object.values(suppliedDimensionsMm)
    .filter((value) => value !== null).length;

  const dimensionSource = suppliedCount === 3
    ? "component-data-complete"
    : suppliedCount > 0
      ? "component-data-partial"
      : "planning-fallback";

  return {
    name: component.name ?? null,
    identity: {
      modelSku: identity.modelSku ?? null,
      documentUrl: identity.documentUrl ?? null,
    },
    suppliedDimensionsMm,
    exportedPlanningDimensionsMm: planningDimensions,
    dimensionSource,
    specificationProvenance: provenance,
  };
};

export function buildCadEngineeringManifest(configuration = {}, batteryOffset = {}, motorOffset = {}) {
  const vehicleGeometry = configuration.vehicleGeometry ?? {};
  const exterior = vehicleGeometry.exteriorDimensions ?? {};
  const donorGeometry = vehicleGeometry.donorSpecificGeometry ?? {};
  const packaging = configuration.packagingInputs ?? {};
  const components = configuration.components ?? {};

  const battery = components.battery ?? {};
  const motor = components.motor ?? {};
  const inverter = components.inverter ?? {};

  const batteryConfiguration = battery.configuration ?? {};
  const batteryDimensions = battery.dimensions ?? batteryConfiguration.dimensions ?? {};
  const batteryIdentity = batteryConfiguration.exactIdentity ?? battery.exactIdentity ?? {};
  const motorConfiguration = motor.configuration ?? {};
  const motorIdentity = motorConfiguration.exactIdentity ?? motor.exactIdentity ?? {};

  const vehicleLength = numberOrNull(exterior.lengthIn);
  const vehicleWidth = numberOrNull(exterior.widthIn);
  const vehicleHeight = numberOrNull(exterior.heightIn);

  const batteryLength = numberOrNull(batteryDimensions.lengthMm);
  const batteryWidth = numberOrNull(batteryDimensions.widthMm);
  const batteryHeight = numberOrNull(batteryDimensions.heightMm);

  return {
    schema: "CEVOS-CAD-ENGINEERING-MANIFEST",
    schemaVersion: "1.0.0",
    generatedAt: new Date().toISOString(),

    project: {
      name: "C-EVOS",
      geometryScope: "planning-only",
      fitmentStatus: "not-performed",
      donorGeometryStatus: donorGeometry.status ?? "not-verified",
    },

    units: {
      geometry: "mm",
      sourceVehicleDimensions: "in",
      placementOffsets: "mm",
    },

    coordinateSystem: {
      axes: ["X", "Y", "Z"],
      positiveDirections: "Not independently verified; interpret using the originating C-EVOS application.",
    },

    vehicle: {
      geometryBasis: vehicleGeometry.basis ?? null,
      exteriorDimensionsIn: {
        length: vehicleLength,
        width: vehicleWidth,
        height: vehicleHeight,
      },
      donorSpecificGeometry: donorGeometry,
    },

    packagingInputs: packaging,

    components: {
      battery: componentRecord(
        battery,
        batteryDimensions,
        {
          length: batteryLength ?? 900,
          width: batteryWidth ?? 700,
          height: batteryHeight ?? 300,
        },
        batteryIdentity,
        batteryConfiguration.specificationProvenance ?? {},
      ),

      motor: componentRecord(
        motor,
        motor.dimensions ?? motorConfiguration.dimensions ?? {},
        { length: 580, width: 340, height: 340 },
        motorIdentity,
        motor.specificationProvenance ?? {},
      ),

      inverter: componentRecord(
        inverter,
        inverter.dimensions ?? {},
        { length: 420, width: 180, height: 280 },
        inverter.exactIdentity ?? {},
        inverter.specificationProvenance ?? {},
      ),
    },

    placementOffsets: {
      battery: {
        x: numberOrNull(batteryOffset.x),
        y: numberOrNull(batteryOffset.y),
        z: numberOrNull(batteryOffset.z),
      },
      motor: {
        x: numberOrNull(motorOffset.x),
        y: numberOrNull(motorOffset.y),
        z: numberOrNull(motorOffset.z),
      },
    },

    engineeringLimitations: [
      "This manifest describes a conceptual planning export.",
      "Planning fallback dimensions are not supplier-verified specifications.",
      "Donor-specific internal geometry and mounting datums require physical measurement.",
      "No component fitment, structural integrity, clearance, or service-access approval is implied.",
    ],
  };
}
