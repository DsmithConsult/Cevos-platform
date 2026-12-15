// @vitest-environment jsdom
import React, { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import SupplierQuoteWorkspace from "./SupplierQuoteWorkspace";
import {
  addQuote,
  addSupplier,
  removeQuote,
  removeSupplier,
  updateQuote,
  updateSupplier,
} from "../services/procurement.js";

afterEach(cleanup);

function Harness() {
  const [suppliers, setSuppliers] = useState([{ id: "supplier-1", name: "Example Supplier", website: "", contactName: "", email: "", phone: "", status: "Active", onboardingStatus: "Prospect", onboardingOwner: "", onboardingDueDate: "", onboardingEvidenceId: "", onboardingChecklist: {}, onboardingNotes: "", approvalDate: "", notes: "" }]);
  const [quotes, setQuotes] = useState([{ id: "quote-1", supplierId: "supplier-1", bomLineId: "bom-1", linkedTaskId: "task-1", evidenceId: "ev-1", quoteNumber: "Q-100", revision: "A", issuedAt: "2026-12-01", validUntil: "2027-01-01", amount: 5000, currency: "USD", status: "Received", sourceUrl: "https://example.test/quote", terms: "Net 30", notes: "", supersedesQuoteId: null }]);
  return React.createElement(SupplierQuoteWorkspace, {
    suppliers,
    quotes,
    bomLines: [{ id: "bom-1", description: "Motor", category: "Motor", required: true }],
    tasks: [{ id: "task-1", title: "Source motor" }],
    evidenceRecords: [{ evidenceId: "ev-1", requirementId: "motor-manufacturer-documentation", source: { locator: "doc:motor" } }],
    onUpdateSupplier: (id, field, value) => setSuppliers((current) => updateSupplier(current, id, { [field]: value })),
    onAddSupplier: (overrides) => setSuppliers((current) => addSupplier(current, overrides)),
    onRemoveSupplier: (id) => setSuppliers((current) => removeSupplier(current, id)),
    onUpdateQuote: (id, field, value) => setQuotes((current) => updateQuote(current, id, { [field]: value })),
    onAddQuote: (overrides) => setQuotes((current) => addQuote(current, overrides)),
    onRemoveQuote: (id) => setQuotes((current) => removeQuote(current, id)),
  });
}

test("renders procurement summary and updates supplier/quote records", () => {
  render(React.createElement(Harness));

  expect(screen.getByRole("heading", { name: "Supplier & Quote Management" })).toBeTruthy();
  expect(screen.getByText("Required BOM lines missing quotes")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("supplier-1 supplier onboarding status"), {
    target: { value: "Qualification Review" },
  });
  expect(screen.getByLabelText("supplier-1 supplier onboarding status").value).toBe("Qualification Review");

  fireEvent.click(screen.getByLabelText("supplier-1 identity-verification"));
  expect(screen.getByLabelText("supplier-1 identity-verification").checked).toBe(true);
  fireEvent.change(screen.getByLabelText("supplier-1 supplier name"), {
    target: { value: "Updated Supplier" },
  });
  expect(screen.getAllByText("Updated Supplier").length).toBeGreaterThan(0);

  fireEvent.change(screen.getByLabelText("quote-1 quote status"), {
    target: { value: "Approved" },
  });
  expect(screen.getAllByText("Approved").length).toBeGreaterThan(0);
});

test("adds and removes suppliers and quotes", () => {
  render(React.createElement(Harness));

  fireEvent.click(screen.getByRole("button", { name: "Add supplier" }));
  expect(screen.getAllByText("New supplier").length).toBeGreaterThan(0);

  fireEvent.click(screen.getByRole("button", { name: "Add quote" }));
  expect(screen.getByText("Unnumbered quote")).toBeTruthy();

  fireEvent.click(screen.getAllByRole("button", { name: "Remove quote" }).at(-1));
  expect(screen.queryByText("Unnumbered quote")).toBeNull();
});
