import { describe, it, expect } from "vitest";
import { buildCadEngineeringManifest } from "./cadExportManifest";

const fixture = {
  vehicleGeometry: {
    basis: "vehicle-reference-not-donor-specific",
    exteriorDimensions: {
      lengthIn: 196.4,
      widthIn: 77.2,
      heightIn: 68.0,
    },
    donorSpecificGeometry: {
      status: "not-provided",
      dimensions: null,
      mountingDatums: null,
    },
  },
  packagingInputs: {
    availablePackEnvelope: {
      lengthMm: 1200,
      widthMm: 800,
      heightMm: 350,
    },
  },
  components: {
    battery: {
      name: "Example LFP Battery",
      dimensions: {
        lengthMm: 1000,
        widthMm: 700,
        heightMm: 300,
      },
      configuration: {
        exactIdentity: {
          modelSku: "BAT-1000",
          documentUrl: "https://example.com/battery.pdf",
        },
        specificationProvenance: {
          packWeightLb: { status: "unverified" },
        },
      },
    },
    motor: {
      name: "Example Motor",
      configuration: {
        exactIdentity: {
          modelSku: "MOTOR-180",
        },
      },
    },
    inverter: {
      name: "Example Inverter",
    },
  },
};

const partialFixture = {
  ...fixture,
  components: {
    ...fixture.components,
    motor: {
      ...fixture.components.motor,
      dimensions: {
        lengthMm: 580,
      },
    },
  },
};

describe("CAD Engineering Manifest", () => {
  it("records the vehicle dimensions and geometry basis", () => {
    const manifest = buildCadEngineeringManifest(fixture);

    expect(manifest.vehicle.exteriorDimensionsIn).toEqual({
      length: 196.4,
      width: 77.2,
      height: 68.0,
    });

    expect(manifest.vehicle.geometryBasis).toBe(
      "vehicle-reference-not-donor-specific",
    );
  });

  it("preserves battery and motor placement offsets", () => {
    const manifest = buildCadEngineeringManifest(
      fixture,
      { x: 125, y: -20, z: 35 },
      { x: -40, y: 15, z: 10 },
    );

    expect(manifest.placementOffsets.battery).toEqual({
      x: 125,
      y: -20,
      z: 35,
    });

    expect(manifest.placementOffsets.motor).toEqual({
      x: -40,
      y: 15,
      z: 10,
    });
  });

  it("identifies planning fallback dimensions when component dimensions are missing", () => {
    const manifest = buildCadEngineeringManifest(fixture);

    expect(manifest.components.battery.dimensionSource).toBe(
      "component-data-complete",
    );

    expect(manifest.components.motor.dimensionSource).toBe(
      "planning-fallback",
    );

    expect(manifest.components.motor.exportedPlanningDimensionsMm).toEqual({
      length: 580,
      width: 340,
      height: 340,
    });
  });

  it("identifies partially supplied component dimensions", () => {
    const manifest = buildCadEngineeringManifest(partialFixture);

    expect(manifest.components.motor.dimensionSource).toBe(
      "component-data-partial",
    );

    expect(manifest.components.motor.suppliedDimensionsMm).toEqual({
      length: 580,
      width: null,
      height: null,
    });
  });

  it("does not invent missing supplier identities", () => {
    const manifest = buildCadEngineeringManifest(fixture);

    expect(manifest.components.battery.identity.modelSku).toBe("BAT-1000");
    expect(manifest.components.motor.identity.modelSku).toBe("MOTOR-180");
    expect(manifest.components.inverter.identity.modelSku).toBeNull();
  });

  it("keeps fitment explicitly unperformed", () => {
    const manifest = buildCadEngineeringManifest(fixture);

    expect(manifest.project.fitmentStatus).toBe("not-performed");
    expect(manifest.project.geometryScope).toBe("planning-only");
    expect(manifest.project.donorGeometryStatus).toBe("not-provided");
  });
});
