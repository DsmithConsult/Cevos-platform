// @vitest-environment jsdom
import React, { useState } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import EngineeringTraceabilitySummary from "./EngineeringTraceabilitySummary";
import ConversionPackageGenerator from "./ConversionPackageGenerator";
import { QX60_CRITICAL_CONFLICTS } from "../services/conversionPackagePlanning.js";
import {
  addEvidenceRecord,
  updateEvidenceRecord,
} from "../services/engineeringTraceability";

const qx60 = {
  id: "qx60",
  canonicalId: "infiniti-qx60-2017",
};

afterEach(cleanup);

function TraceabilityHarness() {
  const [records, setRecords] = useState([]);
  const saveEvidence = (evidence) => setRecords((current) => (
    evidence.evidenceId
      ? updateEvidenceRecord(current, evidence.evidenceId, {
        source: evidence.source,
        confidenceLevel: evidence.confidenceLevel,
        verificationStatus: evidence.verificationStatus,
        notes: evidence.notes,
      })
      : addEvidenceRecord(current, evidence)
  ));
  return React.createElement(EngineeringTraceabilitySummary, {
    vehicle: qx60,
    records,
    onSaveEvidence: saveEvidence,
  });
}

test("renders documentation coverage, service gap results, and grouped inventory after add/edit", () => {
  render(React.createElement(TraceabilityHarness));

  expect(screen.getByText("Vehicle Coverage")).toBeTruthy();
  expect(screen.getByText("Battery Coverage")).toBeTruthy();
  expect(screen.getByText("Motor Coverage")).toBeTruthy();
  expect(screen.getByText("Inverter Coverage")).toBeTruthy();
  expect(screen.getByText("Overall Coverage")).toBeTruthy();
  expect(screen.getByText(/Coverage indicates documentation completeness/)).toBeTruthy();
  expect(screen.getByText("Missing Evidence (17)")).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Vehicle" })).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Battery" })).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Motor" })).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Inverter" })).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Add Evidence" }));
  fireEvent.change(screen.getByLabelText("Evidence requirement"), {
    target: { value: "battery-weight" },
  });
  fireEvent.change(screen.getByLabelText("Source Classification"), {
    target: { value: "Supplier Datasheet" },
  });
  fireEvent.change(screen.getByLabelText("Confidence Level"), { target: { value: "2" } });
  fireEvent.change(screen.getByLabelText("Document Title"), { target: { value: "Pack Datasheet" } });
  fireEvent.change(screen.getByLabelText("Issuer"), { target: { value: "Battery Supplier" } });
  fireEvent.change(screen.getByLabelText("Document Number"), { target: { value: "PACK-REV-A" } });
  fireEvent.change(screen.getByLabelText("Document Revision"), { target: { value: "Rev A" } });
  fireEvent.change(screen.getByLabelText("Evidence Locator"), { target: { value: "docs:pack-datasheet" } });
  fireEvent.change(screen.getByLabelText("Page or Section"), { target: { value: "Mass specifications" } });
  fireEvent.change(screen.getByLabelText("Observed At"), { target: { value: "2026-12-01" } });
  fireEvent.change(screen.getByLabelText("Evidence Notes"), { target: { value: "Mass section, page 4." } });
  const addForm = screen.getByRole("heading", { name: "Add Evidence Record" }).parentElement;
  fireEvent.click(within(addForm).getByRole("button", { name: "Add Evidence" }));

  expect(screen.getByText("Battery Coverage")).toBeTruthy();
  expect(screen.getByText("20%")).toBeTruthy();
  expect(screen.getByText("6%")).toBeTruthy();
  expect(screen.getByText("Verification Needed (1)")).toBeTruthy();
  expect(screen.getByText("Supplier Datasheet")).toBeTruthy();
  expect(screen.getByText("docs:pack-datasheet")).toBeTruthy();
  expect(screen.getByText("Rev A")).toBeTruthy();
  expect(screen.getByText("Mass specifications")).toBeTruthy();
  expect(screen.getByText("2026-12-01")).toBeTruthy();
  expect(screen.getByText("Mass section, page 4.")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /^Edit evidence / }));
  fireEvent.change(screen.getByLabelText("Verification Status"), {
    target: { value: "Verified" },
  });
  fireEvent.change(screen.getByLabelText("Evidence Notes"), {
    target: { value: "Reviewed against supplier revision A." },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save Evidence Changes" }));

  expect(screen.getByText("Verification Needed (0)")).toBeTruthy();
  expect(screen.getByText("Verified", { selector: "dd" })).toBeTruthy();
  expect(screen.getByText("Reviewed against supplier revision A.")).toBeTruthy();
  expect(screen.queryByText("Mass section, page 4.")).toBeNull();
});

test("shows superseded evidence in the inventory and exposes it as a gap", () => {
  function SupersededHarness() {
    const [records, setRecords] = useState([]);
    return React.createElement(EngineeringTraceabilitySummary, {
      vehicle: qx60,
      records,
      onSaveEvidence: (evidence) => setRecords((current) => (
        evidence.evidenceId
          ? updateEvidenceRecord(current, evidence.evidenceId, {
            source: evidence.source,
            confidenceLevel: evidence.confidenceLevel,
            verificationStatus: evidence.verificationStatus,
            notes: evidence.notes,
          })
          : addEvidenceRecord(current, evidence)
      )),
    });
  }

  render(React.createElement(SupersededHarness));
  fireEvent.click(screen.getAllByRole("button", { name: "Add Evidence" })[0]);
  fireEvent.change(screen.getByLabelText("Evidence requirement"), {
    target: { value: "vehicle-certification-label" },
  });
  fireEvent.change(screen.getByLabelText("Evidence Locator"), { target: { value: "label:photo-1" } });
  const addForm = screen.getByRole("heading", { name: "Add Evidence Record" }).parentElement;
  fireEvent.click(within(addForm).getByRole("button", { name: "Add Evidence" }));
  fireEvent.click(screen.getByRole("button", { name: /^Edit evidence / }));
  fireEvent.change(screen.getByLabelText("Verification Status"), {
    target: { value: "Superseded" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save Evidence Changes" }));

  expect(screen.getByText("Superseded Status")).toBeTruthy();
  expect(screen.getAllByText("Superseded", { selector: "dd" })).toHaveLength(2);
  expect(screen.getByText("Missing Evidence (17)")).toBeTruthy();
  expect(document.querySelector(".traceability-record").textContent).toContain("Superseded");
});

test("filters evidence requirements and opens a gap with the requirement preselected", () => {
  render(React.createElement(EngineeringTraceabilitySummary, {
    vehicle: qx60,
    records: [],
    onSaveEvidence: () => {},
  }));

  fireEvent.change(screen.getByLabelText("Filter evidence by system"), {
    target: { value: "Vehicle" },
  });
  fireEvent.change(screen.getByLabelText("Filter evidence by status"), {
    target: { value: "Missing Evidence" },
  });
  fireEvent.change(screen.getByLabelText("Search evidence requirements"), {
    target: { value: "VIN/build" },
  });

  const addButtons = screen.getAllByRole("button", { name: "Add evidence" });
  expect(addButtons.length).toBeGreaterThan(0);
  fireEvent.click(addButtons[0]);
  expect(screen.getByLabelText("Evidence requirement").value).toBe("vehicle-build");
  expect(screen.getByRole("heading", { name: "Add Evidence Record" })).toBeTruthy();
});

test("opens the requested requirement when routed from a CAD evidence gap", () => {
  render(React.createElement(EngineeringTraceabilitySummary, {
    vehicle: qx60,
    records: [],
    onSaveEvidence: () => {},
    initialRequirementId: "battery-dimensions",
  }));

  expect(screen.getByLabelText("Evidence requirement").value).toBe("battery-dimensions");
  expect(screen.getByRole("heading", { name: "Add Evidence Record" })).toBeTruthy();
});

test("does not apply the QX60 template to other vehicles", () => {
  render(React.createElement(EngineeringTraceabilitySummary, {
    vehicle: { canonicalId: "other-vehicle" },
    records: [],
    onSaveEvidence: () => {},
  }));
  expect(screen.getByRole("status").textContent).toContain("available for the 2017 Infiniti QX60");
  expect(screen.queryByText("Overall Coverage")).toBeNull();
});

test("conversion package reports QX60 verification and open-risk status", () => {
  render(React.createElement(ConversionPackageGenerator, {
    selectedVehicle: qx60,
    selectedBattery: { name: "95 kWh NMC Pack" },
    selectedMotor: { name: "Phoenix HyperDrive 250" },
    assessment: { label: "Requires additional engineering" },
    estimatedRange: null,
    estimatedCost: null,
    rangeEstimate: { status: "incomplete" },
    conversionCostEstimate: { status: "invalid" },
    engineeringTraceabilityRecords: [],
    readiness: {
      currentStage: "Research Phase",
      nextStage: "Vehicle Located",
      requirementsToAdvance: ["Vehicle acquisition task complete"],
      advancementBlockers: [{ id: "vehicle-located" }],
      missingRequirements: ["Identify donor vehicle"],
      recommendedActions: [],
      canAdvance: false,
    },
    blockers: [{
      id: "conflict:curb-weight",
      title: "Curb weight",
      priority: "Critical",
      source: "Critical Conflicts",
      reason: "Competing source values remain open.",
      impact: "Weight-balance baseline uncertainty.",
      requiredAction: "Review the sources.",
    }],
    projectConflicts: QX60_CRITICAL_CONFLICTS,
    onNavigate: () => {},
  }));

  expect(screen.getByRole("heading", { name: "Verification Summary" })).toBeTruthy();
  expect(screen.getByText("Documentation collected", { selector: "span" }).parentElement.querySelector("strong").textContent.trim()).toBe("0 of 17 requirements");
  expect(screen.getByText("10")).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Active Blockers" })).toBeTruthy();
  expect(screen.getByText("Curb weight: Competing source values remain open.")).toBeTruthy();
  expect(screen.getByText("Door-jamb certification label")).toBeTruthy();
  expect(screen.getByText("VIN/build information: Missing Evidence")).toBeTruthy();
});
