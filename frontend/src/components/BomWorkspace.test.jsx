// @vitest-environment jsdom
import React, { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import BomWorkspace from "./BomWorkspace";
import { createDefaultProjectBomLines } from "../services/conversionPackagePlanning";

afterEach(cleanup);

test("renders line-item BOM totals, filters, updates, and task/evidence links", () => {
  const lines = createDefaultProjectBomLines({
    vehicle: { year: 2017, make: "Infiniti", model: "QX60" },
    battery: { name: "95 kWh Pack", costs: { completePackPrice: 12000 } },
    motor: { name: "250 kW Motor", cost: 4800 },
  });

  function Harness() {
    const [currentLines, setCurrentLines] = useState(lines);
    return React.createElement(BomWorkspace, {
    items: currentLines,
    tasks: [{ id: "task-1", title: "Source motor" }],
    evidenceRecords: [{ evidenceId: "ev-1", requirementId: "motor-manufacturer-documentation", source: { locator: "supplier:motor" } }],
    onUpdateLine: (itemId, field, value) => setCurrentLines((current) => current.map((item) => (
      item.id === itemId ? { ...item, [field]: value } : item
    ))),
    onAddLine: (overrides) => setCurrentLines((current) => [...current, {
      id: "bom-added",
      category: overrides.category || "Other",
      description: overrides.description || "New line",
      partNumber: "",
      supplier: "",
      quantity: 1,
      unit: "ea",
      lineStatus: "Pending",
      sourcingStatus: "Not Started",
      priority: "Medium",
      unitCost: null,
      currency: "USD",
      evidenceId: "",
      linkedTaskId: "",
      notes: "",
      required: true,
    }]),
    onRemoveLine: (itemId) => setCurrentLines((current) => current.filter((item) => item.id !== itemId)),
    });
  }

  render(React.createElement(Harness));

  expect(screen.getByRole("heading", { name: "Line-Item BOM" })).toBeTruthy();
  expect(screen.getByText("Missing required")).toBeTruthy();

  fireEvent.change(screen.getByLabelText("Search BOM items"), {
    target: { value: "inverter" },
  });
  expect(screen.getByText("Exact inverter not recorded")).toBeTruthy();

  fireEvent.change(screen.getByLabelText("Filter BOM by status"), {
    target: { value: "Pending" },
  });
  expect(screen.getByText("Exact inverter not recorded")).toBeTruthy();

  fireEvent.change(screen.getByLabelText("Search BOM items"), { target: { value: "" } });
  fireEvent.change(screen.getByLabelText("Filter BOM by status"), { target: { value: "All" } });

  fireEvent.click(screen.getByRole("button", { name: "Add line item" }));
  expect(screen.getByText("New BOM item")).toBeTruthy();

  fireEvent.click(screen.getAllByRole("button", { name: "Remove line item" }).at(-1));
  expect(screen.queryByText("New BOM item")).toBeNull();
});
