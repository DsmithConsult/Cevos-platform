// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React, { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import motors from "./data/motors.js";
import { MOTOR_SUPPLIER_INTELLIGENCE } from "./data/motorSupplierIntelligence.js";
import MotorSupplierIntelligencePanel from "./components/MotorSupplierIntelligencePanel.jsx";
import SupplierQuoteWorkspace from "./components/SupplierQuoteWorkspace.jsx";
import { addQuote, addSupplier } from "./services/procurement.js";

afterEach(() => cleanup());

function Harness({ initialSuppliers = [], initialQuotes = [] }) {
  const [suppliers, setSuppliers] = useState(initialSuppliers);
  const [quotes, setQuotes] = useState(initialQuotes);

  return (
    <div>
      <MotorSupplierIntelligencePanel
        suppliers={suppliers}
        quotes={quotes}
        onAddSupplier={(supplier) => setSuppliers((prev) => addSupplier(prev, supplier))}
        onAddQuote={(quote) => setQuotes((prev) => addQuote(prev, quote))}
      />
      <output data-testid="supplier-json">{JSON.stringify(suppliers)}</output>
      <output data-testid="quote-json">{JSON.stringify(quotes)}</output>
    </div>
  );
}

describe("Motor Supplier Intelligence workstream", () => {
  it("preserves all three existing HyperDrive records in motors.js without adding unverified models", () => {
    expect(motors.map((m) => m.id)).toEqual([
      "hyperdrive250",
      "hyperdrive180",
      "hyperdrive300",
    ]);
    expect(motors.find((m) => m.id === "hyperdrive180")).toMatchObject({
      id: "hyperdrive180",
      name: "Phoenix HyperDrive 180",
      power: 180,
      torque: 350,
    });
    expect(motors.find((m) => m.id === "hyperdrive250")).toMatchObject({
      id: "hyperdrive250",
      name: "Phoenix HyperDrive 250",
      power: 250,
      torque: 450,
    });
    expect(motors.find((m) => m.id === "hyperdrive300")).toMatchObject({
      id: "hyperdrive300",
      name: "Phoenix HyperDrive 300",
      power: 300,
      torque: 550,
    });
  });

  it("keeps supplier identity, RFQ outreach status, and null unverified specs separated", () => {
    expect(MOTOR_SUPPLIER_INTELLIGENCE.map((s) => s.supplier.name)).toEqual([
      "Cascadia Motion",
      "Dana TM4",
      "Inovance Automotive",
    ]);

    MOTOR_SUPPLIER_INTELLIGENCE.forEach((entry) => {
      expect(entry.supplier.website).toMatch(/^https:\/\//);
      expect(entry.rfqOutreach.status).toBe("Sent");
      expect(entry.candidateProducts.length).toBeGreaterThan(0);

      entry.candidateProducts.forEach((product) => {
        expect(product.provenance).toBe("unknown");
        expect(product.verificationStatus).toBe("Unreviewed");
        expect(product.datasheetUrl).toBeNull();
        expect(product.specs.peakPowerKw).toBeNull();
        expect(product.specs.continuousPowerKw).toBeNull();
        expect(product.specs.peakTorqueNm).toBeNull();
        expect(product.specs.maxRpm).toBeNull();
        expect(product.specs.nominalVoltageV).toBeNull();
        expect(product.specs.weightLb).toBeNull();
        expect(product.commercial.quotedAmount).toBeNull();
      });
    });
  });

  it("does not render an Apply to Build button for unverified motor candidates", () => {
    render(<Harness />);
    expect(screen.queryByRole("button", { name: /apply to build/i })).toBeNull();
  });

  it("imports suppliers using only verified schema fields and prevents duplicates", () => {
    render(<Harness />);

    const importBtn = screen.getByRole("button", { name: "Import Cascadia Motion" });
    fireEvent.click(importBtn);

    const suppliersAfterFirst = JSON.parse(screen.getByTestId("supplier-json").textContent);
    expect(suppliersAfterFirst).toHaveLength(1);
    expect(suppliersAfterFirst[0]).toMatchObject({
      name: "Cascadia Motion",
      website: "https://cascadiamotion.com",
      status: "Prospect",
      onboardingStatus: "Contacted",
    });
    expect("category" in suppliersAfterFirst[0]).toBe(false);
    expect("contact" in suppliersAfterFirst[0]).toBe(false);
    expect("leadTimeWeeks" in suppliersAfterFirst[0]).toBe(false);

    // Button disables after import and clicking again cannot create a duplicate
    const importedBtn = screen.getByRole("button", { name: "Supplier Imported" });
    expect(importedBtn.disabled).toBe(true);
    fireEvent.click(importedBtn);

    const suppliersAfterSecond = JSON.parse(screen.getByTestId("supplier-json").textContent);
    expect(suppliersAfterSecond).toHaveLength(1);
  });

  it("creates a supplier-linked Requested quote with amount: null and prevents duplicate Requested quotes", () => {
    render(<Harness />);

    const reqBtn = screen.getByRole("button", { name: "Request Quote (Dana TM4)" });
    fireEvent.click(reqBtn);

    const suppliers = JSON.parse(screen.getByTestId("supplier-json").textContent);
    const quotes = JSON.parse(screen.getByTestId("quote-json").textContent);

    expect(suppliers).toHaveLength(1);
    expect(suppliers[0].name).toBe("Dana TM4");

    expect(quotes).toHaveLength(1);
    expect(quotes[0]).toMatchObject({
      supplierId: suppliers[0].id,
      status: "Requested",
      amount: null,
      currency: "USD",
      sourceUrl: "https://danatm4.com",
    });
    expect(quotes[0].notes).toMatch(/Candidate product:/i);
    expect("itemName" in quotes[0]).toBe(false);
    expect("supplierName" in quotes[0]).toBe(false);

    const requestedBtn = screen.getByRole("button", { name: "RFQ Quote Requested" });
    expect(requestedBtn.disabled).toBe(true);
    fireEvent.click(requestedBtn);

    expect(JSON.parse(screen.getByTestId("quote-json").textContent)).toHaveLength(1);
  });

  it("renders inside SupplierQuoteWorkspace and integrates with existing procurement callbacks", () => {
    function WorkspaceHost() {
      const [suppliers, setSuppliers] = useState([]);
      const [quotes, setQuotes] = useState([]);
      return (
        <SupplierQuoteWorkspace
          projectBom={[]}
          projectBomLines={[]}
          conversionTasks={[]}
          engineeringTraceabilityRecords={[]}
          suppliers={suppliers}
          quotes={quotes}
          onAddSupplier={(s) => setSuppliers((prev) => addSupplier(prev, s))}
          onUpdateSupplier={() => {}}
          onRemoveSupplier={() => {}}
          onAddQuote={(q) => setQuotes((prev) => addQuote(prev, q))}
          onUpdateQuote={() => {}}
          onRemoveQuote={() => {}}
        />
      );
    }

    render(<WorkspaceHost />);
    const panel = screen.getByRole("region", { name: /Motor Supplier Intelligence/i });
    fireEvent.click(within(panel).getByRole("button", { name: "Request Quote (Inovance Automotive)" }));

    expect(within(panel).getByRole("status").textContent).toMatch(/Logged Requested quote for Inovance Automotive/i);
  });
  it("shows an error and does not report false success when onAddSupplier is missing", () => {
    render(<MotorSupplierIntelligencePanel suppliers={[]} quotes={[]} />);

    fireEvent.click(screen.getByRole("button", { name: "Import Cascadia Motion" }));

    const statusText = screen.getByRole("status").textContent;
    expect(statusText).toMatch(/cannot import cascadia motion/i);
    expect(statusText).not.toMatch(/imported supplier/i);
    expect(screen.queryByRole("button", { name: "Supplier Imported" })).toBeNull();
  });

  it("shows an error and does not report false success when onAddQuote is missing", () => {
    const onAddSupplier = () => {};
    render(
      <MotorSupplierIntelligencePanel
        suppliers={[]}
        quotes={[]}
        onAddSupplier={onAddSupplier}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Request Quote (Dana TM4)" }));

    const statusText = screen.getByRole("status").textContent;
    expect(statusText).toMatch(/cannot request quote for dana tm4/i);
    expect(statusText).not.toMatch(/logged requested quote/i);
    expect(screen.queryByRole("button", { name: "RFQ Quote Requested" })).toBeNull();
  });
});
