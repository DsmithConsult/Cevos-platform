// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import CadPreparationWorkspace from "./CadPreparationWorkspace";

afterEach(cleanup);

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