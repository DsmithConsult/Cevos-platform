// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import GroundReferencedMeasurementWorkspace from "./GroundReferencedMeasurementWorkspace";

afterEach(cleanup);

test("renders the QX60 ground-referenced measurement workspace", () => {
  render(<GroundReferencedMeasurementWorkspace />);

  expect(screen.getByText("QX60 Measurement Capture")).toBeTruthy();
  expect(screen.getByText("2017 Infiniti QX60 AWD · Coordinates in millimeters")).toBeTruthy();
  expect(screen.getByText("0 of 9 measurement points recorded")).toBeTruthy();
});

test("allows a physical measurement to be recorded", () => {
  render(<GroundReferencedMeasurementWorkspace />);

  fireEvent.change(screen.getByLabelText("X (MM)"), {
    target: { value: "125" },
  });

  fireEvent.change(screen.getByLabelText("Y (MM)"), {
    target: { value: "250" },
  });

  fireEvent.change(screen.getByLabelText("Z (MM)"), {
    target: { value: "165" },
  });

  fireEvent.change(screen.getByLabelText("Source / instrument"), {
    target: { value: "Test measurement instrument" },
  });

  fireEvent.change(screen.getByLabelText("Measurement uncertainty (mm)"), {
    target: { value: "1.5" },
  });

  fireEvent.click(screen.getByRole("button", {
    name: "Record measurement",
  }));

  expect(screen.getByText("1 of 9 measurement points recorded")).toBeTruthy();

  expect(
    screen.getByText(
      "Measurement recorded locally. Verification is still pending.",
    ),
  ).toBeTruthy();
});
test("previews valid CSV measurements before importing", async () => {
  render(<GroundReferencedMeasurementWorkspace />);

  const csv = [
    "pointId,xMm,yMm,zMm,measurementMethod,source,uncertaintyMm,verificationStatus",
    "front-underbody-reference,100,200,165,Physical measurement,Laser,1.5,Pending",
  ].join("\n");

  const file = new File([csv], "measurements.csv", {
  type: "text/csv",
});

Object.defineProperty(file, "text", {
  value: async () => csv,
});

 fireEvent.change(document.querySelector('input[type="file"]'), {
    target: { files: [file] },
  });

  expect(await screen.findByText("Preview: 1 valid rows")).toBeTruthy();

  expect(screen.getByText("0 of 9 measurement points recorded")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", {
    name: "Confirm CSV import",
  }));

  expect(screen.getByText("1 of 9 measurement points recorded")).toBeTruthy();
});
test("rejects duplicate measurement IDs in a CSV import", async () => {
  render(<GroundReferencedMeasurementWorkspace />);

  const csv = [
    "pointId,xMm,yMm,zMm,measurementMethod,source,uncertaintyMm,verificationStatus",
    "front-underbody-reference,100,200,165,Physical measurement,Laser,1.5,Pending",
    "front-underbody-reference,110,210,170,Physical measurement,Laser,1.5,Pending",
  ].join("\n");

  const file = new File([csv], "duplicate-measurements.csv", {
    type: "text/csv",
  });

  Object.defineProperty(file, "text", {
    value: async () => csv,
  });

  fireEvent.change(document.querySelector('input[type="file"]'), {
    target: { files: [file] },
  });

  expect(
    await screen.findByText(/already exists in the register/i),
  ).toBeTruthy();

  expect(
  screen.getByRole("button", { name: "Confirm CSV import" }).disabled,
).toBe(true);

  expect(
    screen.getByText("0 of 9 measurement points recorded"),
  ).toBeTruthy();
});
test("rejects CSV rows with invalid coordinates and negative uncertainty", async () => {
  render(<GroundReferencedMeasurementWorkspace />);

  const csv = [
    "pointId,xMm,yMm,zMm,measurementMethod,source,uncertaintyMm,verificationStatus",
    "front-underbody-reference,,200,165,Physical measurement,Laser,-1,Pending",
  ].join("\n");

  const file = new File([csv], "invalid-measurements.csv", {
    type: "text/csv",
  });

  Object.defineProperty(file, "text", {
    value: async () => csv,
  });

  fireEvent.change(document.querySelector('input[type="file"]'), {
    target: { files: [file] },
  });

  expect(
    await screen.findByText(/xMm is required/i),
  ).toBeTruthy();

  expect(
    screen.getByText(/uncertainty must be a non-negative number/i),
  ).toBeTruthy();

  expect(
    screen.getByText("0 of 9 measurement points recorded"),
  ).toBeTruthy();
});
test("exports the measurement register with correct origin and measurement status", async () => {
  const createObjectURL = vi.fn(() => "blob:test");

  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    writable: true,
    value: createObjectURL,
  });

  const clickSpy = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => {});

  render(<GroundReferencedMeasurementWorkspace />);

  fireEvent.click(
    screen.getByRole("button", {
      name: "Export measurement register JSON",
    }),
  );

  expect(createObjectURL).toHaveBeenCalledOnce();

  const blob = createObjectURL.mock.calls[0][0];

  const jsonText = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsText(blob);
  });

  const register = JSON.parse(jsonText);

  expect(register.targetVehicle).toBe("2017 Infiniti QX60 AWD");

  const origin = register.measurementPoints.find(
    (point) => point.originReference,
  );

  expect(origin.coordinates).toEqual({
    xMm: 0,
    yMm: 0,
    zMm: 0,
  });

  const unmeasuredPoint = register.measurementPoints.find(
    (point) => point.id === "front-underbody-reference",
  );

  expect(unmeasuredPoint.coordinates).toEqual({
    xMm: null,
    yMm: null,
    zMm: null,
  });

  expect(unmeasuredPoint.verificationStatus).toBe(
    "Awaiting physical measurement",
  );

  expect(register.physicalMeasurementStatus).toBe("Not yet measured");

  expect(clickSpy).toHaveBeenCalledOnce();

  clickSpy.mockRestore();
  delete URL.createObjectURL;
});
test("rejects CSV attempts to overwrite the protected planning origin", async () => {
  render(<GroundReferencedMeasurementWorkspace />);

  const csv = [
    "pointId,xMm,yMm,zMm,measurementMethod,source,uncertaintyMm,verificationStatus",
    "front-axle-centerline,100,200,165,Physical measurement,Laser,1.5,Pending",
  ].join("\n");

  const file = new File([csv], "origin-test.csv", {
    type: "text/csv",
  });

  Object.defineProperty(file, "text", {
    value: async () => csv,
  });

  fireEvent.change(document.querySelector('input[type="file"]'), {
    target: { files: [file] },
  });

  expect(
    await screen.findByText(/unknown or protected measurement point ID/i),
  ).toBeTruthy();

  expect(
    screen.getByText("0 of 9 measurement points recorded"),
  ).toBeTruthy();
});
test("rejects unknown measurement point IDs in CSV imports", async () => {
  render(<GroundReferencedMeasurementWorkspace />);

  const csv = [
    "pointId,xMm,yMm,zMm,measurementMethod,source,uncertaintyMm,verificationStatus",
    "invented-battery-location,100,200,165,Physical measurement,Laser,1.5,Pending",
  ].join("\n");

  const file = new File([csv], "unknown-point.csv", {
    type: "text/csv",
  });

  Object.defineProperty(file, "text", {
    value: async () => csv,
  });

  fireEvent.change(document.querySelector('input[type="file"]'), {
    target: { files: [file] },
  });

  expect(
    await screen.findByText(/unknown or protected measurement point ID/i),
  ).toBeTruthy();

  expect(
    screen.getByText("0 of 9 measurement points recorded"),
  ).toBeTruthy();
});