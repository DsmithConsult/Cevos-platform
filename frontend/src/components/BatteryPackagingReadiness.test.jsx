// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import BatteryPackagingReadiness from "./BatteryPackagingReadiness";

afterEach(cleanup);

test("shows axis and mass fit states with their input provenance", () => {
  render(React.createElement(BatteryPackagingReadiness, {
    battery: {
      dimensions: { lengthMm: 900, widthMm: 700, heightMm: 300 },
      weightLb: 700,
      specificationProvenance: {
        lengthMm: { status: "estimated" },
        widthMm: { status: "user-provided" },
        heightMm: { status: "verified" },
        packWeightLb: { status: "estimated" },
      },
    },
    availablePackEnvelope: { lengthMm: 1000, widthMm: 700, heightMm: 250 },
    massBudgetLb: 700,
  }));

  expect(screen.getByText("Length Fit").parentElement.textContent).toContain("PASS");
  expect(screen.getByText("Width Fit").parentElement.textContent).toContain("MARGINAL");
  expect(screen.getByText("Height Fit").parentElement.textContent).toContain("FAIL");
  expect(screen.getByText("Mass Fit").parentElement.textContent).toContain("MARGINAL");
  expect(screen.getAllByText(/Battery value provenance: estimated/)).toHaveLength(2);
});

test("does not imply a fit result when dimensions or mass budget are missing", () => {
  render(React.createElement(BatteryPackagingReadiness, {
    battery: { dimensions: {}, weightLb: null },
  }));
  expect(screen.getAllByText("NOT ASSESSED")).toHaveLength(4);
});