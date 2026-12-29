
const DEFAULT_MOTOR_SIZE = [580, 340, 340];
const DEFAULT_INVERTER_SIZE = [420, 180, 280];

const numberOr = (value, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
};

const makeBoxTriangles = (center, size) => {
  const [cx, cy, cz] = center;
  const [x, y, z] = size.map((value) => value / 2);

  const v = [
    [cx-x, cy-y, cz-z], [cx+x, cy-y, cz-z],
    [cx+x, cy+y, cz-z], [cx-x, cy+y, cz-z],
    [cx-x, cy-y, cz+z], [cx+x, cy-y, cz+z],
    [cx+x, cy+y, cz+z], [cx-x, cy+y, cz+z],
  ];

  const faces = [
    [0, 2, 1], [0, 3, 2],
    [4, 5, 6], [4, 6, 7],
    [0, 1, 5], [0, 5, 4],
    [1, 2, 6], [1, 6, 5],
    [2, 3, 7], [2, 7, 6],
    [3, 0, 4], [3, 4, 7],
  ];

  return faces.map((face) => face.map((index) => v[index]));
};

const normalFor = (triangle) => {
  const [a, b, c] = triangle;
  const u = b.map((value, i) => value - a[i]);
  const v = c.map((value, i) => value - a[i]);

  const normal = [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0],
  ];

  const length = Math.hypot(...normal) || 1;
  return normal.map((value) => value / length);
};

const trianglesToStl = (name, triangles) => {
  const lines = [`solid ${name}`];

  for (const triangle of triangles) {
    lines.push(
      `  facet normal ${normalFor(triangle).join(" ")}`,
      "    outer loop",
    );

    for (const vertex of triangle) {
      lines.push(`      vertex ${vertex.join(" ")}`);
    }

    lines.push("    endloop", "  endfacet");
  }

  lines.push(`endsolid ${name}`);
  return lines.join("\n");
};

export function buildCadAssemblyExport(
  configuration,
  { batteryOffset = {}, motorOffset = {} } = {},
) {
  const exterior = configuration?.vehicleGeometry?.exteriorDimensions ?? {};
  const packaging = configuration?.packagingInputs ?? {};
  const zones = Array.isArray(packaging.installationZones)
    ? packaging.installationZones
    : [];

  const vehicleLength = numberOr(exterior.lengthIn, 190) * 25.4;
  const vehicleWidth = numberOr(exterior.widthIn, 72) * 25.4;
  const vehicleHeight = numberOr(exterior.heightIn, 56) * 25.4;

  const objects = [
    {
      id: "vehicle-reference-envelope",
      name: "Vehicle_Reference_Envelope",
      center: [0, 0, vehicleHeight / 2],
      size: [vehicleLength, vehicleWidth, vehicleHeight],
      role: "vehicle-reference",
    },
  ];

  if (packaging.enclosureLayout === "split-multi-zone" && zones.length) {
    zones.forEach((zone, index) => {
      const size = [
        numberOr(zone.lengthMm, 800),
        numberOr(zone.widthMm, 600),
        numberOr(zone.heightMm, 200),
      ];

      const x = (
  index === 0
    ? vehicleLength * 0.24
    : index === 1
      ? -50
      : -vehicleLength * 0.30
) + (batteryOffset.x ?? 0);

const y = batteryOffset.y ?? 0;
const zOffset = batteryOffset.z ?? 0;

      objects.push({
        id: `battery-zone-${index + 1}`,
        name: `Battery_Zone_${index + 1}`,
       center: [x, y, size[2] / 2 + zOffset],
        size,
        role: "battery-enclosure-planning",
      });
    });
  }

  objects.push(
    {
      id: "motor-drive-unit",
      name: "Motor_Drive_Unit",
      center: [
  vehicleLength * 0.22 + (motorOffset.x ?? 0),
  motorOffset.y ?? 0,
  DEFAULT_MOTOR_SIZE[2] / 2 + (motorOffset.z ?? 0),
],
      size: DEFAULT_MOTOR_SIZE,
      role: "motor-planning",
    },
    {
      id: "inverter",
      name: "Inverter",
      center: [-vehicleLength * 0.28, 480, DEFAULT_INVERTER_SIZE[2] / 2],
      size: DEFAULT_INVERTER_SIZE,
      role: "inverter-planning",
    },
  );

  const files = objects.map((object) => ({
    fileName: `${object.id}.stl`,
    content: trianglesToStl(
      object.name,
      makeBoxTriangles(object.center, object.size),
    ),
  }));

  const manifest = {
    schema: "CEVOS-CAD-ASSEMBLY",
    schemaVersion: "1.0.0",
    units: "mm",
    geometryScope: "planning-only",
    fitmentStatus: "not-performed",
    coordinateSystem: {
      origin: "Front axle centerline at vehicle centerline and ground level",
  axes: ["X", "Y", "Z"],
  directions: {
    positiveX: "Toward front bumper",
    negativeX: "Toward rear bumper",
    positiveY: "Vehicle left",
    negativeY: "Vehicle right",
    positiveZ: "Upward from ground",
    negativeZ: "Below ground",
  },
  groundPlane: "Z = 0 mm",
  units: "mm",
  verificationStatus: "Planning convention; physical donor datums not verified",
},

factoryReferenceDimensions: {
  source: {
    document: "2016 Infiniti QX60 Body Repair Manual",
    revision: "April 2016",
    pages: [45, 49, 50, 51],
  },
  application: {
    targetVehicle: "2017 Infiniti QX60",
    sourceModelYear: 2016,
    compatibilityStatus: "Not independently verified",
    classification: "Provisional factory reference data",
  },
  underbodyPoints: [
    {
      point: "A/a",
      xMm: 497.0,
      xSymmetrical: true,
      yMm: -555.5,
      zMm: 330.0,
      holeDiameterMm: 12.0,
      yCoordinateStatus: "Confirm against original diagram",
    },
    {
      point: "B/b",
      xMm: 327.0,
      xSymmetrical: true,
      yMm: 395.89,
      zMm: 143.8,
      holeDiameterMm: 12.0,
    },
  ],
  coordinateTransformation: {
    status: "Provisional; not applied to geometry",
    axisMapping: {
      factoryXPositive: "Vehicle right",
      factoryYPositive: "Vehicle rear",
      factoryZPositive: "Upward",
      cevosXPositive: "Vehicle front",
      cevosYPositive: "Vehicle left",
      cevosZPositive: "Upward",
    },
    equations: {
      cevosX: "-factoryY + deltaX",
      cevosY: "-factoryX + deltaY",
      cevosZ: "factoryZ + deltaZ",
    },
    horizontalOrigin: {
      assumption:
        "Factory X=0 and Y=0 reference lines intersect at front axle centerline and vehicle centerline.",
      deltaXmm: 0,
      deltaYmm: 0,
      status: "Provisional; physical datum not independently verified",
    },
    verticalOrigin: {
      deltaZmm: null,
      status: "Unresolved",
      reason:
        "Factory imaginary base line has not been located relative to the actual ground plane.",
    },
    factoryBaseLineOffsetFromDesignDatumMm: -200,
    geometryTransformationApplied: false,
  },
  groundClearanceReference: {
    valueMm: 165,
    valueInches: 6.5,
    classification: "Published 2016 model-year minimum ground clearance",
    measurementReference: "Lowest vehicle point to ground",
    datumRelationship: "Not established",
    compatibilityStatus: "Not independently verified for 2017",
  },
  datumNote:
    "Factory Z imaginary base line is 200 mm below the design datum line.",
  limitations: [
    "2016 factory dimensions have not been independently verified for the 2017 model.",
    "Factory coordinates have not yet been transformed into the C-EVOS ground-plane datum.",
    "The 165 mm ground-clearance reference does not establish design-datum height.",
    "A/a lateral coordinate requires confirmation against the original diagram.",
    "No CAD geometry transformation has been applied.",
  ],
},
groundReferencedMeasurementModel: {
  modelName: "C-EVOS QX60 Ground-Referenced Measurement Model",
  targetVehicle: "2017 Infiniti QX60 AWD",

  coordinateSystem: {
    origin: "Front axle centerline, vehicle centerline, ground plane",
    units: "mm",
    axes: {
      x: "Positive toward front bumper; negative toward rear bumper",
      y: "Positive toward vehicle left; negative toward vehicle right",
      z: "Positive upward from ground plane",
    },
    groundPlaneZMm: 0,
    verificationStatus: "Planning convention; physical donor not measured",
  },

  referenceMeasurements: {
    frontAxleCenterline: {
      status: "Reference origin; physical location pending",
    },
    vehicleCenterline: {
      status: "Reference origin; physical location pending",
    },
    frontUnderbodyHeightMm: null,
    rearUnderbodyHeightMm: null,
    batteryMountingHeightsMm: [],
    motorMountingHeightMm: null,
    inverterMountingHeightMm: null,
  },

  measurementRequirements: [
    "Establish a level ground plane beneath the vehicle.",
    "Record tire size, tire pressure, vehicle loading, and suspension condition.",
    "Measure underbody and structural mounting points vertically from the ground plane.",
    "Record longitudinal and lateral coordinates relative to the front axle and vehicle centerlines.",
    "Record measurement instrument and measurement uncertainty.",
  ],

  measurementStatus: "Awaiting physical donor measurements",

  geometryIntegration: {
    appliedToExistingCadGeometry: false,
    existingStlFilesModified: false,
    manufacturingApproval: false,
  },

  limitations: [
    "No physical 2017 QX60 donor measurements have been recorded.",
    "The 165 mm ground-clearance reference is not a substitute for individual mounting-point measurements.",
    "Suspension loading and tire conditions can change measured underbody heights.",
    "Factory body-alignment references remain separate from ground-referenced measurements.",
  ],
},
objects: objects.map((object, index) => ({
      id: object.id,
      name: object.name,
      fileName: files[index].fileName,
      role: object.role,
      centerMm: object.center,
      dimensionsMm: object.size,
      geometryType: "rectangular-planning-solid",
    })),
    limitations: [
      "Geometry is conceptual planning geometry, not measured donor CAD.",
      "Rectangular solids are not detailed component designs.",
      "No fitment, clearance, structural, or service-access approval is implied.",
    ],
  };

  return { files, manifest };
}
