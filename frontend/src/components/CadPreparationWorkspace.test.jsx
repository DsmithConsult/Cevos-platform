// @vitest-environment jsdom
import React from "react";
import { act, cleanup, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import CadPreparationWorkspace from "./CadPreparationWorkspace";
import useBuildConfiguration from "../hooks/useBuildConfiguration";
import { getSilhouetteArchetype, getSilhouetteDimensions } from "./CadPackagingViewport";
import { buildSharedProjectConfiguration, getSharedModuleConfiguration } from "../services/projectConfiguration";

afterEach(cleanup);

test("detects vehicle archetypes using identity, body style and dimensional fallback", () => {
  expect(getSilhouetteArchetype({ model: "F-250 Super Duty" })).toBe("Pickup Truck");
  expect(getSilhouetteArchetype({ model: "Transit Connect" })).toBe("Cargo Van / Step Van / Cutaway");
  expect(getSilhouetteArchetype({ model: "QX60" })).toBe("SUV / Crossover");
  expect(getSilhouetteArchetype({ model: "Camry" })).toBe("Sedan / Coupe");
  expect(getSilhouetteArchetype({ make: "Ram", model: "2500" })).toBe("Pickup Truck");
  expect(getSilhouetteArchetype({ model: "E-350 Super Duty Cutaway" })).toBe("Cargo Van / Step Van / Cutaway");
  expect(getSilhouetteArchetype({ model: "Model 3" })).toBe("Sedan / Coupe");
  expect(getSilhouetteArchetype({ trim: "Extended cab pickup" })).toBe("Pickup Truck");
  expect(getSilhouetteArchetype({ bodyStyle: "Pickup Truck" })).toBe("Pickup Truck");
  expect(getSilhouetteArchetype({}, { heightIn: 100, wheelbaseIn: 140 })).toBe("Cargo Van / Step Van / Cutaway");
  expect(getSilhouetteArchetype({}, {})).toBe("Generic Reference");
});

test("converts supplied exterior dimensions to meters without changing their ratios", () => {
  const dimensions = getSilhouetteDimensions({ lengthIn: 250, widthIn: 80, heightIn: 100, wheelbaseIn: 158 });
  expect(dimensions.length).toBeCloseTo(6.35, 10);
  expect(dimensions.width).toBeCloseTo(2.032, 10);
  expect(dimensions.height).toBeCloseTo(2.54, 10);
  expect(dimensions.wheelbase).toBeCloseTo(4.0132, 10);
  expect(getSilhouetteDimensions({ lengthIn: null }).length).toBe(4.83);
});

test.each([
  [{ make: "Ford", model: "F-150", trim: "XLT SuperCrew" }, "Pickup Truck (Ladder Frame)"],
  [{ make: "Freightliner", model: "MT45 Step Van" }, "Cargo Van / Step Van / Cutaway"],
  [{ make: "Infiniti", model: "QX60" }, "SUV / Crossover"],
  [{ make: "Toyota", model: "Camry" }, "Sedan / Coupe"],
])("projects donor metadata into the planning silhouette badge", (vehicle, expected) => {
  const exterior = { lengthIn: 200, widthIn: 80, heightIn: 70, wheelbaseIn: 120 };
  const draft = { id: "vehicle-test", vehicleConfiguration: { ...vehicle, ...exterior } };
  const sharedConfiguration = buildSharedProjectConfiguration(draft);
  const projected = getSharedModuleConfiguration({ ...draft, sharedConfiguration }, "cad-workspace");
  render(<CadPreparationWorkspace configuration={projected} />);
  expect(screen.getByText(`3D Planning Silhouette: ${expected} · Illustrative reference`)).toBeTruthy();
  expect(screen.getByText("Measured Donor CAD: Not Available")).toBeTruthy();
  expect(screen.getByText("3D preview unavailable")).toBeTruthy();
});

const configuration = {
  vehicleGeometry: {
    basis: "vehicle-reference-not-donor-specific",
    exteriorDimensions: { lengthIn: 190, widthIn: 72, heightIn: 56, wheelbaseIn: 110 },
    donorSpecificGeometry: {
      status: "not-provided",
      basis: "unknown",
      dimensions: null,
      mountingDatums: null,
      evidenceIds: [],
    },
  },
  components: {
    battery: {
      name: "Example pack",
      chemistry: "NMC",
      weightLb: 700,
      dimensions: { lengthMm: 900, widthMm: 700, heightMm: 300 },
      configuration: {
        exactIdentity: {
          modelSku: "BAT-75-R1",
          documentUrl: "https://supplier.example/battery.pdf",
        },
        specificationProvenance: {
          lengthMm: { status: "estimated" },
          widthMm: { status: "user-provided" },
          heightMm: { status: "unknown" },
          packWeightLb: { status: "estimated" },
        },
      },
    },
    motor: {
      name: "Example motor",
      powerKW: 180,
      torqueNm: 350,
      motorMassLb: null,
      voltageV: null,
      coolingMethod: null,
      specificationProvenance: { power: { status: "estimated" } },
      configuration: {
        exactIdentity: {
          modelSku: "MOTOR-180-R2",
          documentUrl: "https://supplier.example/motor.pdf",
        },
      },
    },
    inverter: {
      exactPartNumber: "INV-420-R1",
      datasheetReference: "Supplier datasheet Rev C",
      verificationStatus: "Unreviewed",
    },
  },
  packagingInputs: {
    availablePackEnvelope: { lengthMm: 1000, widthMm: null, heightMm: null },
    clearanceMm: { lengthMm: 25, widthMm: null, heightMm: null },
    batteryWeightBudgetLb: null,
    mountingStatus: "unknown",
    serviceAccessStatus: "unknown",
  },
  engineeringEvidence: [{
    evidenceId: "cad-evidence-1",
    requirementId: "vehicle-donor-geometry",
    verificationStatus: "Verified",
    source: { classification: "Physical Measurement", locator: "measurement:chassis" },
  }],
  componentEvidence: {
    battery: { "battery-dimensions": [{ evidenceId: "battery-dimensions-1", verificationStatus: "Unverified" }] },
    motor: { "motor-power-rating": [] },
    inverter: { "inverter-datasheet": [{ evidenceId: "inverter-datasheet-1", verificationStatus: "Verified" }] },
  },
  fitment: {
    status: "not-performed",
    fitmentClaim: false,
    nextDataNeeded: ["Donor-specific internal geometry and mounting datums"],
  },
};

const weightInputs = {
  vehicleWeightLb: "4000", frontAxleWeightLb: "2400", wheelbaseIn: "120",
  removedDrivetrainWeightLb: "500", removedDrivetrainPositionIn: "20",
  batteryWeightLb: "900", batteryPositionIn: "60", motorWeightLb: "200", motorPositionIn: "20",
  grossVehicleWeightRatingLb: "5000",
};

test("telemetry responds to longitudinal placement and flags unverified inputs", () => {
  render(<CadPreparationWorkspace configuration={configuration} initialWeightBalanceInputs={weightInputs} />);
  const telemetry = within(screen.getByRole("region", { name: "Axle Load & Weight Distribution Telemetry" }));
  expect(telemetry.getByText("Unverified planning inputs")).toBeTruthy();
  expect(telemetry.getByText("2,600 lb / 2,000 lb")).toBeTruthy();
  expect(telemetry.getByText("56.5% / 43.5%")).toBeTruthy();
  expect(telemetry.getByText("400 lb")).toBeTruthy();
  fireEvent.change(screen.getByRole("slider", { name: "Battery X offset (mm)" }), { target: { value: "250" } });
  expect(telemetry.getByText("2,674 lb / 1,926 lb")).toBeTruthy();
  fireEvent.change(screen.getByRole("slider", { name: "Motor X offset (mm)" }), { target: { value: "-250" } });
  expect(telemetry.getByText("2,657 lb / 1,943 lb")).toBeTruthy();
  fireEvent.change(screen.getByRole("slider", { name: "Motor Y offset (mm)" }), { target: { value: "100" } });
  fireEvent.change(screen.getByRole("slider", { name: "Battery Z offset (mm)" }), { target: { value: "100" } });
  expect(telemetry.getByText("2,657 lb / 1,943 lb")).toBeTruthy();
  expect(telemetry.getByText("400 lb")).toBeTruthy();
});

test("build placement survives CAD remount and saved project reload", async () => {
  const vehicle = { id: "test-car", make: "Test", model: "Car", year: 2020 };
  const save = vi.fn((project) => ({ ...project, id: "saved", projectUid: "saved", revision: 1 }));
  const { result } = renderHook(() => useBuildConfiguration({ allVehicles: [vehicle], catalogVehicles: [vehicle], onSave: save }));
  act(() => result.current.selectVehicle(vehicle));
  act(() => {
    result.current.setSelectedBattery(result.current.batteries[0]);
    result.current.setSelectedMotor(result.current.motors[0]);
    Object.entries(weightInputs).forEach(([field, value]) => result.current.updateWeightBalanceInput(field, value));
    result.current.updateCadPlacement("battery", "x", 254);
    result.current.updateCadPlacement("motor", "z", 100);
  });
  const renderWorkspace = () => <CadPreparationWorkspace configuration={configuration}
    weightBalanceInputs={result.current.weightBalanceInputs}
    weightBalanceEstimate={result.current.weightBalanceEstimate}
    onPlacementChange={result.current.updateCadPlacement} />;
  const first = render(renderWorkspace());
  expect(screen.getByRole("slider", { name: "Battery X offset (mm)" }).value).toBe("254");
  first.unmount();
  render(renderWorkspace());
  expect(screen.getByRole("slider", { name: "Motor Z offset (mm)" }).value).toBe("100");
  await act(async () => { await result.current.saveBuild(); });
  expect(save).toHaveBeenCalledOnce();
  const saved = save.mock.calls[0][0];
  expect(saved.weightBalanceInputs.batteryPositionIn).toBe(50);
  act(() => result.current.resetProjectForm());
  expect(result.current.cadPlacementOffsets.battery.xMm).toBe(0);
  act(() => result.current.loadBuild({ ...saved, id: "saved", projectUid: "saved", revision: 1 }));
  expect(result.current.cadPlacementOffsets.battery.xMm).toBe(254);
  expect(result.current.cadPlacementOffsets.motor.zMm).toBe(100);
  expect(result.current.weightBalanceInputs.batteryPositionIn).toBe(50);
});

test("slider changes update build telemetry and survive leaving the CAD stage", () => {
  function BuildHarness() {
    const [showCad, setShowCad] = React.useState(true);
    const build = useBuildConfiguration({ allVehicles: [], catalogVehicles: [], onSave: vi.fn() });
    return <>
      <button type="button" onClick={() => setShowCad(!showCad)}>Toggle CAD</button>
      <button type="button" onClick={() => Object.entries(weightInputs).forEach(([field, value]) => build.updateWeightBalanceInput(field, value))}>Enter weights</button>
      {showCad && <CadPreparationWorkspace configuration={configuration}
        weightBalanceInputs={build.weightBalanceInputs}
        weightBalanceEstimate={build.weightBalanceEstimate}
        onPlacementChange={build.updateCadPlacement} />}
    </>;
  }
  render(<BuildHarness />);
  fireEvent.click(screen.getByRole("button", { name: "Enter weights" }));
  fireEvent.change(screen.getByRole("slider", { name: "Battery X offset (mm)" }), { target: { value: "250" } });
  expect(screen.getByText("2,674 lb / 1,926 lb")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Toggle CAD" }));
  fireEvent.click(screen.getByRole("button", { name: "Toggle CAD" }));
  expect(screen.getByRole("slider", { name: "Battery X offset (mm)" }).value).toBe("250");
  expect(screen.getByText("2,674 lb / 1,926 lb")).toBeTruthy();
});

test("telemetry reports incomplete and invalid inputs without fabricated results", () => {
  const { unmount } = render(<CadPreparationWorkspace configuration={configuration} />);
  expect(screen.getByText(/Inputs needed:.*Vehicle curb weight/)).toBeTruthy();
  unmount();
  render(<CadPreparationWorkspace configuration={configuration} initialWeightBalanceInputs={{ ...weightInputs, batteryPositionIn: "121" }} />);
  expect(screen.getByText(/Invalid inputs: Battery position must be between/)).toBeTruthy();
});

test("shows the manual measurement priority banner and links back to inputs", () => {
  const onEditManualInputs = vi.fn();
  const onReviewEvidence = vi.fn();
  render(<CadPreparationWorkspace
    configuration={configuration}
    onEditManualInputs={onEditManualInputs}
    onReviewEvidence={onReviewEvidence}
  />);

  expect(screen.getByRole("status", { name: "Manual Measurement & Input Priority" })).toBeTruthy();
  expect(screen.getByText("Manual Measurement & Input Priority")).toBeTruthy();
  expect(screen.getByText(/3D visualization uses planning assumptions/i)).toBeTruthy();
  screen.getByRole("button", { name: "Enter / Edit Manual Packaging Inputs" }).click();
  screen.getByRole("button", { name: "Review Evidence & Verification" }).click();
  expect(onEditManualInputs).toHaveBeenCalledTimes(1);
  expect(onReviewEvidence).toHaveBeenCalledWith(null);
});

test("shows the planning viewport and a safe WebGL fallback in jsdom", () => {
  render(<CadPreparationWorkspace configuration={configuration} />);

  expect(screen.getByRole("heading", { name: "Packaging Viewport" })).toBeTruthy();
  expect(screen.getByText("3D Planning Visualization")).toBeTruthy();
  expect(screen.getByText("Measured Donor CAD: Not Available")).toBeTruthy();
  expect(screen.getByRole("button", { name: "3D Iso" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Top" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Side" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Front" })).toBeTruthy();
  expect(screen.getByRole("slider", { name: "Explode View" })).toBeTruthy();
  expect(screen.getByText("3D preview unavailable")).toBeTruthy();
});

test("updates battery and motor placement offsets and triggers STL/DXF exports", () => {
  const createObjectURL = vi.fn(() => "blob:cevos-cad-test");
  const revokeObjectURL = vi.fn();
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: createObjectURL });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revokeObjectURL });
  const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

  render(<CadPreparationWorkspace configuration={configuration} />);

  fireEvent.change(screen.getByRole("slider", { name: "Battery X offset (mm)" }), { target: { value: "100" } });
  fireEvent.change(screen.getByRole("slider", { name: "Motor Y offset (mm)" }), { target: { value: "-50" } });
  expect(screen.getByRole("slider", { name: "Battery X offset (mm)" }).value).toBe("100");

  fireEvent.click(screen.getByRole("button", { name: "Download STL" }));
  fireEvent.click(screen.getByRole("button", { name: "Download DXF" }));
  expect(createObjectURL).toHaveBeenCalledTimes(2);
  expect(revokeObjectURL).toHaveBeenCalledTimes(2);
  expect(anchorClick).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("region", { name: "Live packaging clearance margins" })).toBeTruthy();

  anchorClick.mockRestore();
});

test("shows reference data and provenance without implying donor geometry or fitment", () => {
  render(<CadPreparationWorkspace configuration={configuration} />);

  expect(screen.getByRole("heading", { name: "CAD Preparation" })).toBeTruthy();
  expect(screen.getByText("Fitment: Not Performed")).toBeTruthy();
  expect(screen.getByText("Donor Geometry").parentElement.textContent).toContain("Not provided");
  expect(screen.getByText("Length (mm)").parentElement.textContent).toContain("estimated");
  expect(screen.getByText("Power (kW)").parentElement.textContent).toContain("estimated");
  const batteryCard = screen.getByText("Battery Package").parentElement;
  expect(batteryCard.textContent).toContain("BAT-75-R1");
  expect(screen.getAllByText(/https:\/\/supplier\.example\/(battery|motor)\.pdf/)).toHaveLength(2);
  expect(screen.getByText("Available length (mm)").parentElement.textContent).toContain("1000");
  const inverterCard = screen.getByText("Inverter Reference").parentElement;
  expect(inverterCard.textContent).toContain("INV-420-R1");
  expect(inverterCard.textContent).toContain("Supplier datasheet Rev C");
  expect(screen.getAllByText("Mounting datums").some((element) => element.parentElement.textContent.includes("Not provided"))).toBeTruthy();
  expect(screen.getByText("Donor-specific internal geometry and mounting datums")).toBeTruthy();
  expect(screen.getByText("cad-evidence-1")).toBeTruthy();
  expect(screen.getByText(/Physical Measurement · measurement:chassis/)).toBeTruthy();
  expect(screen.getByText("Component Evidence Readiness")).toBeTruthy();
  expect(screen.getByText(/battery-dimensions-1 · Unverified/)).toBeTruthy();
  expect(screen.getByText(/inverter-datasheet-1 · Verified/)).toBeTruthy();
  expect(screen.getByText(/does not create donor geometry/)).toBeTruthy();
});

test("missing component and vehicle values remain explicitly not provided", () => {
  render(<CadPreparationWorkspace configuration={{
    vehicleGeometry: { donorSpecificGeometry: { status: "not-provided" } },
    components: { battery: {}, motor: {} },
    fitment: { nextDataNeeded: [] },
  }} />);

  expect(screen.getAllByText("Not provided").length).toBeGreaterThan(0);
  expect(screen.getByText("No battery selected")).toBeTruthy();
  expect(screen.getByText("No motor selected")).toBeTruthy();
  expect(screen.getByText("Fitment: Not Performed")).toBeTruthy();
});

test("routes missing component evidence to the existing Evidence workspace", () => {
  const onReviewEvidence = vi.fn();
  render(<CadPreparationWorkspace configuration={{
    components: { battery: {}, motor: {}, inverter: {} },
    componentEvidence: { battery: { "battery-dimensions": [] }, motor: {}, inverter: {} },
    fitment: { nextDataNeeded: [] },
  }} onReviewEvidence={onReviewEvidence} />);

  screen.getByRole("button", { name: "Review Evidence" }).click();
  expect(onReviewEvidence).toHaveBeenCalledWith("battery-dimensions");
});