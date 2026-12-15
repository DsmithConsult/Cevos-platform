// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import InputProvenancePanel from "./InputProvenancePanel";

afterEach(cleanup);

test("renders manual inputs, derived estimates, and missing input groups separately", () => {
  render(React.createElement(InputProvenancePanel, {
    provenance: {
      manualInputs: ["Range basis: 0.42 kWh/mile (measured)."],
      estimatedOutputs: ["Expected range: 220 miles."],
      stillNeeded: ["Collect inverter current limits evidence."],
    },
  }));

  expect(screen.getByRole("heading", { name: "Manual / Selected Inputs" })).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Estimated / Derived Outputs" })).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Still Needed" })).toBeTruthy();
  expect(screen.getByText("Range basis: 0.42 kWh/mile (measured).")).toBeTruthy();
  expect(screen.getByText("Expected range: 220 miles.")).toBeTruthy();
  expect(screen.getByText("Collect inverter current limits evidence.")).toBeTruthy();
});