
export const GROUND_REFERENCE_UNITS = "mm";

export const GROUND_REFERENCE_ORIGIN = {
  xMm: 0,
  yMm: 0,
  zMm: 0,
  description:
  "Ground-plane projection of the front axle centerline at the vehicle centerline",
};

const measurementPointDefinitions = [
  {
    id: "front-axle-centerline",
    name: "Front axle centerline",
    category: "vehicle-reference",
    description: "C-EVOS horizontal and vertical reference origin",
    originReference: true,
  },
  {
    id: "rear-axle-centerline",
    name: "Rear axle centerline",
    category: "vehicle-reference",
  },
  {
    id: "front-underbody-reference",
    name: "Front underbody reference",
    category: "underbody",
  },
  {
    id: "rear-underbody-reference",
    name: "Rear underbody reference",
    category: "underbody",
  },
  {
    id: "battery-zone-1-mount",
    name: "Battery zone 1 mounting location",
    category: "battery",
  },
  {
    id: "battery-zone-2-mount",
    name: "Battery zone 2 mounting location",
    category: "battery",
  },
  {
    id: "battery-zone-3-mount",
    name: "Battery zone 3 mounting location",
    category: "battery",
  },
  {
    id: "motor-mount",
    name: "Motor mounting location",
    category: "motor",
  },
  {
    id: "inverter-mount",
    name: "Inverter mounting location",
    category: "inverter",
  },
];

export function createGroundReferencedMeasurementRegister() {
  return {
    modelName: "C-EVOS QX60 Ground-Referenced Measurement Register",
    targetVehicle: "2017 Infiniti QX60 AWD",
    units: GROUND_REFERENCE_UNITS,

    coordinateSystem: {
      origin: GROUND_REFERENCE_ORIGIN,
      positiveX: "Vehicle front",
      negativeX: "Vehicle rear",
      positiveY: "Vehicle left",
      negativeY: "Vehicle right",
      positiveZ: "Upward from ground",
    },

    measurementPoints: measurementPointDefinitions.map((point) => ({
      ...point,

      coordinates: point.originReference
        ? { xMm: 0, yMm: 0, zMm: 0 }
        : { xMm: null, yMm: null, zMm: null },

      measurementMethod: null,
      source: null,
      uncertaintyMm: null,

      verificationStatus: point.originReference
        ? "Defined planning origin"
        : "Awaiting physical measurement",
    })),

    physicalMeasurementStatus: "Not yet measured",

    limitations: [
      "No physical donor measurements have been recorded.",
      "Unmeasured coordinates remain null.",
      "The planning origin does not establish verified donor geometry.",
      "Measurements must record vehicle loading and suspension conditions.",
    ],
  };
}
