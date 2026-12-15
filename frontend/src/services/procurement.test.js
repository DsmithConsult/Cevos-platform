import assert from "node:assert/strict";
import test from "node:test";
import {
  addQuote,
  addSupplier,
  createQuote,
  createSupplier,
  getProcurementSummary,
  getSupplierOnboardingSummary,
  SUPPLIER_ONBOARDING_CHECKLIST,
  validateSupplierOnboarding,
  normalizeQuotes,
  normalizeSuppliers,
  removeQuote,
  removeSupplier,
  updateQuote,
  updateSupplier,
} from "./procurement.js";

test("creates normalized suppliers and quotes with explicit defaults", () => {
  const supplier = createSupplier({ name: "Example Supplier", status: "Preferred" });
  const quote = createQuote({ supplierId: supplier.id, bomLineId: "bom-1", status: "Received", amount: 1250 });

  assert.equal(supplier.name, "Example Supplier");
  assert.equal(supplier.status, "Preferred");
  assert.equal(quote.supplierId, supplier.id);
  assert.equal(quote.status, "Received");
  assert.equal(quote.amount, 1250);
  assert.deepEqual(normalizeSuppliers([supplier])[0], supplier);
  assert.deepEqual(normalizeQuotes([quote])[0], quote);
});

test("supplier and quote updates/removals are immutable", () => {
  const supplier = createSupplier({ name: "Initial" });
  const quote = createQuote({ supplierId: supplier.id, status: "Draft" });

  const suppliers = addSupplier([], { name: "Initial" });
  const updatedSuppliers = updateSupplier(suppliers, suppliers[0].id, { name: "Updated", status: "Active" });
  assert.equal(suppliers[0].name, "Initial");
  assert.equal(updatedSuppliers[0].name, "Updated");
  assert.equal(removeSupplier(updatedSuppliers, updatedSuppliers[0].id).length, 0);

  const quotes = addQuote([], { supplierId: supplier.id, status: "Draft" });
  const updatedQuotes = updateQuote(quotes, quotes[0].id, { status: "Approved", amount: 5000 });
  assert.equal(quotes[0].status, "Draft");
  assert.equal(updatedQuotes[0].status, "Approved");
  assert.equal(removeQuote(updatedQuotes, updatedQuotes[0].id).length, 0);
});

test("supplier onboarding requires a complete checklist, approval date, and evidence", () => {
  const incomplete = createSupplier({ onboardingStatus: "Approved" });
  const incompleteValidation = validateSupplierOnboarding(incomplete);
  assert.equal(incompleteValidation.valid, false);
  assert.ok(incompleteValidation.missing.includes("Approval date"));
  assert.ok(incompleteValidation.missing.includes("Approval evidence reference"));

  const checklist = Object.fromEntries(SUPPLIER_ONBOARDING_CHECKLIST.map((item) => [item.id, true]));
  const approved = createSupplier({
    onboardingStatus: "Approved",
    onboardingChecklist: checklist,
    approvalDate: "2026-12-01",
    onboardingEvidenceId: "ev-supplier-1",
  });
  assert.equal(validateSupplierOnboarding(approved).valid, true);

  const summary = getSupplierOnboardingSummary([incomplete, approved, createSupplier({ onboardingStatus: "Qualification Review" })]);
  assert.equal(summary.Approved, 2);
  assert.equal(summary["Qualification Review"], 1);
  assert.equal(summary.incomplete, 2);
});

test("procurement summary reports open, approved, and missing quote coverage", () => {
  const suppliers = [createSupplier({ id: "supplier-1", name: "Supplier One" })];
  const quotes = [
    createQuote({ id: "quote-1", supplierId: "supplier-1", bomLineId: "bom-1", status: "Approved", amount: 2000 }),
    createQuote({ id: "quote-2", supplierId: "supplier-1", bomLineId: "bom-2", status: "Requested", amount: 3000 }),
  ];
  const bomLines = [
    { id: "bom-1", required: true, lineStatus: "Selected" },
    { id: "bom-2", required: true, lineStatus: "Pending" },
    { id: "bom-3", required: true, lineStatus: "Pending" },
  ];

  assert.deepEqual(getProcurementSummary({ suppliers, quotes, bomLines }), {
    supplierCount: 1,
    quoteCount: 2,
    openQuotes: 1,
    approvedQuotes: 1,
    approvedAmount: 2000,
    missingQuotes: 1,
  });
});
