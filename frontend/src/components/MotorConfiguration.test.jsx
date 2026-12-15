// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import MotorConfiguration from "./MotorConfiguration";
import motors from "../data/motors.js";
import { updateMotorConfiguration } from "../services/motorConfiguration.js";

afterEach(cleanup);

it("shows motor properties, unreviewed provenance, and linked evidence without raw JSON", () => {
  const motor = motors.find((item) => item.id === "hyperdrive250");
  render(<MotorConfiguration
    motor={motor}
    evidenceRecords={[{
      evidenceId: "motor-evidence-1",
      requirementId: "motor-power-rating",
      subject: { system: "Motor", componentId: motor.id },
      verificationStatus: "Unverified",
      source: { locator: "doc:phoenix-datasheet", classification: "Product Documentation" },
    }]}
    onChange={vi.fn()}
  />);

  expect(screen.getByRole("heading", { name: /Motor Details · Phoenix HyperDrive 250/ })).toBeTruthy();
  expect(screen.getByLabelText("Power (kW)").value).toBe("250");
  expect(screen.getByLabelText("Torque (Nm)").value).toBe("450");
  expect(screen.getByLabelText("Nominal voltage (V)").value).toBe("");
  expect(screen.getByText(/doc:phoenix-datasheet/)).toBeTruthy();
  expect(screen.getByText(/motor-power-rating/)).toBeTruthy();
  expect(screen.queryByText(/\{\s*"id"/)).toBeNull();
});

it("updates the selected motor record through the canonical updater", () => {
  const motor = motors.find((item) => item.id === "hyperdrive180");
  const onChange = vi.fn((path, value) => updateMotorConfiguration(motor, path, value));
  render(<MotorConfiguration motor={motor} onChange={onChange} evidenceRecords={[]} />);

  fireEvent.change(screen.getByLabelText("Nominal voltage (V)"), { target: { value: "400" } });
  expect(onChange).toHaveBeenCalledWith("voltageV", 400);
});
