// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import PerformanceSimulatorWorkspace from "./PerformanceSimulatorWorkspace";

afterEach(cleanup);

const configuration = {
  vehicle: { year: 2017, make: "Infiniti", model: "QX60", curbWeightLbs: 4000 },
  battery: { name: "Planning pack", voltageV: 400, maxDischargePowerKw: 150 },
  motor: { name: "Planning motor", torque: 350, power: 180 },
  weightBalanceEstimate: { status: "calculated", estimatedVehicleWeightLb: 4600 },
};

test("renders planning projections and updates metrics from scenario and assumptions", () => {
  render(<PerformanceSimulatorWorkspace {...configuration} />);
  expect(screen.getByText("Unverified planning projection")).toBeTruthy();
  expect(screen.getByRole("img", { name: /Wheel torque vs. speed/ })).toBeTruthy();
  expect(screen.getByRole("img", { name: /Tractive force vs. speed/ })).toBeTruthy();
  expect(screen.getByRole("img", { name: /Acceleration curve/ })).toBeTruthy();
  const metric = screen.getByText("0–60 mph").parentElement;
  const initial = metric.textContent;
  fireEvent.change(screen.getByRole("slider", { name: /Additional payload/ }), { target: { value: "800" } });
  expect(metric.textContent).not.toBe(initial);
  const payload = metric.textContent;
  fireEvent.change(screen.getByRole("slider", { name: /Road grade/ }), { target: { value: "5" } });
  expect(metric.textContent).not.toBe(payload);
  fireEvent.change(screen.getByRole("slider", { name: /Ambient temperature/ }), { target: { value: "0" } });
  fireEvent.change(screen.getByRole("slider", { name: /Drive cycle speed/ }), { target: { value: "120" } });
  fireEvent.change(screen.getByLabelText("Final drive ratio"), { target: { value: "10" } });
  expect(screen.getByLabelText("Final drive ratio").value).toBe("10");
  expect(within(screen.getByRole("region", { name: "Simulation provenance and limitations" })).getByText(/not a validated track/)).toBeTruthy();
});

test("surfaces missing components, unknown voltage and invalid model inputs", () => {
  const { rerender } = render(<PerformanceSimulatorWorkspace {...configuration} battery={{ name: "Unknown pack" }} motor={null} />);
  expect(screen.getByText(/positive peak torque and power is required/)).toBeTruthy();
  expect(screen.getByText(/system voltage is unknown/)).toBeTruthy();
  rerender(<PerformanceSimulatorWorkspace {...configuration} />);
  fireEvent.change(screen.getByLabelText("Tire rolling radius (mm)"), { target: { value: "0" } });
  expect(screen.getByText(/tireRadiusMm must be between/)).toBeTruthy();
});