// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import React from "react";
import { afterEach, expect, test, vi } from "vitest";
import App from "./App.jsx";

vi.mock("./services/api", () => ({
  getVehicles: () => new Promise(() => {}),
}));

vi.mock("./components/CadPackagingViewport.jsx", () => ({
  default: () => React.createElement("div", { "data-testid": "cad-packaging-viewport-mock" }),
}));

const { savePdf, pdfText } = vi.hoisted(() => ({ savePdf: vi.fn(), pdfText: [] }));

vi.mock("jspdf", () => ({
  default: class {
    constructor() { this.pages = 1; this.internal = { pageSize: { getHeight: () => 297 } }; }
    setFontSize() {}
    text(value) { pdfText.push(value); }
    splitTextToSize(text) { return [text]; }
    addPage() { this.pages += 1; }
    getNumberOfPages() { return this.pages; }
    setPage() {}
    save(fileName) { savePdf(fileName); }
  },
}));

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  savePdf.mockClear();
  pdfText.length = 0;
});

const selectManualQx60 = () => {
  const vehicle = screen.getByRole("heading", { name: "2017 Infiniti QX60" }).parentElement;
  fireEvent.click(within(vehicle).getByRole("button", { name: "Select Vehicle" }));
  fireEvent.click(screen.getByRole("button", { name: /Battery & Motor Selection/ }));
  fireEvent.click(screen.getByRole("button", { name: "95 kWh NMC Pack" }));
  fireEvent.click(screen.getByRole("button", { name: "Phoenix HyperDrive 250" }));
};

test("reference dashboard and package reflect existing evidence without changing estimates", () => {
  render(React.createElement(App));
  const dashboard = screen.getByRole("region", { name: "Build Readiness Dashboard" });
  expect(within(dashboard).getByText(/Choose a vehicle or load the QX60 reference build/)).toBeTruthy();
  expect(screen.getByText(/Planning outputs are hypothetical and user-entered/)).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Load 2017 Infiniti QX60 (Crossover · 80 kWh)" }));
  fireEvent.click(within(dashboard).getByRole("button", { name: "Expand Readiness & Health" }));
  expect(within(dashboard).getByText(/Checklist readiness: GREEN/)).toBeTruthy();
  expect(within(dashboard).getByRole("heading", { name: "Manual / Selected Inputs" })).toBeTruthy();
  expect(within(dashboard).getByRole("heading", { name: "Estimated / Derived Outputs" })).toBeTruthy();
  expect(within(dashboard).getByRole("heading", { name: "Still Needed" })).toBeTruthy();
  const projectHealth = within(dashboard).getByRole("region", { name: "Project Health Dashboard" });
  const projectOverview = within(projectHealth).getByRole("region", { name: "Project Overview" });
  const metricValue = (label) => {
    const metric = within(projectOverview).getByText(label, { selector: "dt" }).nextElementSibling;
    return Number(metric.firstChild.textContent.replace("%", ""));
  };
  const initialReadiness = metricValue("Readiness");
  const initialConfidence = metricValue("Confidence");
  const readRisk = () => Number(within(projectHealth)
    .getByRole("heading", { name: "Project Risk" })
    .parentElement.querySelector("strong").textContent.match(/^[\d.]+/)[0]);
  const initialRisk = readRisk();
  expect(within(projectOverview).getByText("17 supported · 0 unsupported of 17 requirements")).toBeTruthy();
  fireEvent.click(within(projectHealth).getByText(/Readiness gate and blocker details/));
  expect(within(dashboard).getByRole("heading", { name: "Project Status" })).toBeTruthy();
  expect(within(dashboard).getByRole("heading", { name: "Active Blockers" })).toBeTruthy();
  expect(within(dashboard).getByText(/Project Blocker Center · showing highest-priority items first/)).toBeTruthy();
  expect(within(dashboard).getByText(/23\.8% \(5 of 21 fields\), verified at model level only/)).toBeTruthy();
  expect(within(dashboard).getByRole("button", { name: "Advance to Build Ready" }).disabled).toBe(true);
  expect(within(dashboard).getAllByText(/Range: 240 miles estimated/).length).toBeGreaterThan(0);
  expect(within(dashboard).getAllByText(/Cost: \$22,400 estimated/).length).toBeGreaterThan(0);
  const packagePanel = screen.getByRole("heading", { name: "Conversion Package 4.0" })
    .closest("section");
  expect(within(packagePanel).getByRole("heading", { name: "Execution Summary" })).toBeTruthy();
  expect(within(packagePanel).queryByLabelText("Project readiness status")).toBeNull();
  expect(within(packagePanel).getByText("Engineering Review", { selector: "dd" })).toBeTruthy();
  expect(within(packagePanel).getByLabelText("task-vehicle-acquisition status").value).toBe("Complete");
  expect(within(packagePanel).queryByRole("button", { name: "Remove task" })).toBeNull();
  expect(within(packagePanel).getByText("BOM Summary")).toBeTruthy();
  expect(within(packagePanel).getByLabelText("BOM vehicle classification").value).toBe("Selected");
  expect(within(packagePanel).getByLabelText("BOM inverter classification").value).toBe("Estimated");
  expect(within(packagePanel).getByText("Critical Missing Evidence")).toBeTruthy();
  expect(within(packagePanel).getByText("80 kWh LFP Split Pack", { selector: "strong" })).toBeTruthy();
  expect(within(packagePanel).getByText("Phoenix HyperDrive 180", { selector: "strong" })).toBeTruthy();
  fireEvent.click(within(packagePanel).getByRole("button", { name: "Review package evidence" }));

  fireEvent.click(screen.getByRole("button", { name: /^5.*Evidence & Verification/ }));
  fireEvent.click(screen.getByRole("button", { name: "Add Evidence" }));
  fireEvent.change(screen.getByLabelText("Evidence requirement"), { target: { value: "battery-weight" } });
  fireEvent.change(screen.getByLabelText("Evidence Locator"), { target: { value: "test:pack-record" } });
  const form = screen.getByRole("heading", { name: "Add Evidence Record" }).parentElement;
  fireEvent.click(within(form).getByRole("button", { name: "Add Evidence" }));
  expect(within(projectOverview).getByText("17 supported · 0 unsupported of 17 requirements")).toBeTruthy();
  expect(metricValue("Readiness")).toBeLessThanOrEqual(initialReadiness);
  expect(metricValue("Confidence")).toBeLessThanOrEqual(initialConfidence);
  expect(readRisk()).toBeGreaterThanOrEqual(initialRisk);
  fireEvent.click(screen.getByRole("button", { name: /Battery & Motor Selection/ }));
  const updatedPackagePanel = screen.getByRole("heading", { name: "Conversion Package 4.0" }).closest("section");
  expect(within(updatedPackagePanel).getByText("Pack weight: Verification Needed")).toBeTruthy();
  expect(within(dashboard).getAllByText(/Range: 240 miles estimated/).length).toBeGreaterThan(0);
  expect(within(dashboard).getAllByText(/Cost: \$22,400 estimated/).length).toBeGreaterThan(0);
  fireEvent.click(within(dashboard).getByRole("button", { name: "Review cost and range" }));
  expect(screen.getByRole("heading", { name: "Improved Range Calculator" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Report Generation/ }));
  fireEvent.click(screen.getByRole("button", { name: "Save Project" }));
  expect(within(projectHealth).getByText("Revision 1")).toBeTruthy();
}, 15000);

test("CAD and packaging workflow stage follows compatibility review", () => {
  render(React.createElement(App));
  const workflow = screen.getByRole("navigation", { name: "Build workflow" });
  expect(within(workflow).getAllByRole("button").map((button) => button.textContent)).toEqual([
    "1. Vehicle Selection",
    "2. Battery & Motor Selection",
    "3. Compatibility Review",
    "4. 3D CAD & Packaging",
    "5. Evidence & Verification",
    "6. Task Execution",
    "7. Line-Item BOM",
    "8. Suppliers & Quotes",
    "9. Cost & Range Analysis",
    "10. Performance Simulator",
    "11. Report Generation",
  ]);
});

test("performance simulator opens from the workflow using the active build", () => {
  render(React.createElement(App));
  fireEvent.click(screen.getByRole("button", { name: "Load 2017 Infiniti QX60 (Crossover · 80 kWh)" }));
  fireEvent.click(screen.getByRole("button", { name: /Performance Simulator/ }));
  const simulator = screen.getAllByRole("region", { name: "Performance Simulator" }).find((region) => region.classList.contains("performance-workspace"));
  expect(within(simulator).getByText("Unverified planning projection")).toBeTruthy();
  expect(within(simulator).getByText(/80 kWh LFP Split Pack/)).toBeTruthy();
  expect(within(simulator).getByRole("img", { name: /Acceleration curve/ })).toBeTruthy();
});

test("dashboard does not present QX60 traceability coverage for another vehicle", () => {
  render(React.createElement(App));
  const vehicle = screen.getByRole("heading", { name: "2018 Ford Explorer" }).parentElement;
  fireEvent.click(within(vehicle).getByRole("button", { name: "Select Vehicle" }));
  const dashboard = screen.getByRole("region", { name: "Build Readiness Dashboard" });
  fireEvent.click(within(dashboard).getByRole("button", { name: "Expand Readiness & Health" }));
  const projectOverview = within(dashboard).getByRole("region", { name: "Project Overview" });
  expect(within(projectOverview).getByText("No applicable evidence template")).toBeTruthy();
  expect(within(dashboard).getByText("Select a battery and motor to begin the checklist.")).toBeTruthy();
  expect(within(dashboard).queryByText(/Documentation coverage:/)).toBeNull();
}, 15000);

test("readiness stage advances only after vehicle acquisition and build-record requirements are met", () => {
  render(React.createElement(App));
  selectManualQx60();
  fireEvent.change(screen.getByLabelText("task-vehicle-acquisition status"), {
    target: { value: "Complete" },
  });
  const dashboard = screen.getByRole("region", { name: "Build Readiness Dashboard" });
  fireEvent.click(within(dashboard).getByRole("button", { name: "Expand Readiness & Health" }));
  expect(within(dashboard).getByRole("button", { name: "Advance to Vehicle Located" }).disabled).toBe(true);

  fireEvent.click(screen.getByRole("button", { name: /^5.*Evidence & Verification/ }));
  fireEvent.click(screen.getByRole("button", { name: "Add Evidence" }));
  fireEvent.change(screen.getByLabelText("Evidence requirement"), {
    target: { value: "vehicle-build" },
  });
  fireEvent.change(screen.getByLabelText("Evidence Locator"), {
    target: { value: "test:vin-build-record" },
  });
  const form = screen.getByRole("heading", { name: "Add Evidence Record" }).parentElement;
  fireEvent.click(within(form).getByRole("button", { name: "Add Evidence" }));
  fireEvent.click(screen.getByRole("button", { name: /Battery & Motor Selection/ }));

  expect(within(dashboard).getByRole("button", { name: "Advance to Vehicle Located" }).disabled).toBe(false);
  fireEvent.click(within(dashboard).getByRole("button", { name: "Advance to Vehicle Located" }));
  expect(within(dashboard).getByText("Vehicle Located", { selector: "dd" })).toBeTruthy();
  expect(within(dashboard).getByText(/23\.8% \(5 of 21 fields\), verified at model level only/)).toBeTruthy();
}, 20000);

test("engineering completion is tracked per selection and restored from a saved local project", () => {
 console.time("engineering-completion-test");
const { unmount } = render(React.createElement(App));
  selectManualQx60();
  fireEvent.click(screen.getByRole("button", { name: /Compatibility Review/ }));
  expect(screen.getByText(/Evidence readiness: RED/)).toBeTruthy();
  expect(screen.getByLabelText("Overall engineering completion").value).toBe(0);
  expect(screen.getByRole("heading", { name: "Top 3 Next Actions" })).toBeTruthy();
  expect(screen.getByText(/Each entry is counted separately/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Record Vehicle Ratings: GVWR evidence" }));
  const statusLabel = "Vehicle Ratings: GVWR status";
  const notesLabel = "Vehicle Ratings: GVWR evidence reference or notes";
  expect(document.activeElement).toBe(screen.getByLabelText(statusLabel));
  fireEvent.change(screen.getByLabelText(statusLabel), { target: { value: "verified" } });
  fireEvent.change(screen.getByLabelText(notesLabel), { target: { value: "Label photograph" } });
  expect(screen.queryByRole("button", { name: "Record Vehicle Ratings: GVWR evidence" })).toBeNull();
  expect(screen.getByLabelText("Vehicle Ratings completion").value).toBe(33);
  expect(screen.getByLabelText("Overall engineering completion").value).toBe(2);
  fireEvent.click(screen.getByRole("button", { name: /Battery & Motor Selection/ }));
  fireEvent.click(screen.getByRole("button", { name: "75 kWh NMC Pack" }));
  fireEvent.click(screen.getByRole("button", { name: /Compatibility Review/ }));
  expect(screen.getByLabelText(statusLabel).value).toBe("unknown");
  fireEvent.click(screen.getByRole("button", { name: /Battery & Motor Selection/ }));
  fireEvent.click(screen.getByRole("button", { name: "95 kWh NMC Pack" }));
  fireEvent.click(screen.getByRole("button", { name: /Compatibility Review/ }));
  expect(screen.getByLabelText(statusLabel).value).toBe("verified");
  expect(screen.getByLabelText(notesLabel).value).toBe("Label photograph");
  fireEvent.click(screen.getByRole("button", { name: /Report Generation/ }));
  fireEvent.click(screen.getByRole("button", { name: "Save Project" }));
  const saved = JSON.parse(window.localStorage.getItem("cevos-projects"))[0];
  expect(Object.values(saved.engineeringCompletionRecords)[0].gvwr.notes).toBe("Label photograph");
  unmount();
  render(React.createElement(App));
  fireEvent.click(screen.getByText("Saved projects and shared project data"));
  fireEvent.click(screen.getByRole("button", { name: "Load", exact: true }));
  fireEvent.click(screen.getByRole("button", { name: /Compatibility Review/ }));
  fireEvent.click(screen.getByText(/Vehicle Ratings — 33%/));
  expect(screen.getByLabelText(statusLabel).value).toBe("verified");
  expect(screen.getByLabelText(notesLabel).value).toBe("Label photograph");
console.timeEnd("engineering-completion-test");}, 60000);

test("suggested catalog evidence is visible, discrepant values are highlighted, and scoring stays manual", () => {
  render(React.createElement(App));
  selectManualQx60();
  fireEvent.click(screen.getByRole("button", { name: /Compatibility Review/ }));
  expect(screen.getByLabelText("Overall engineering completion").value).toBe(0);

  fireEvent.click(screen.getByText(/Vehicle Measurements — 0%/));
  expect(screen.getByText((_, element) => element.tagName === "LI"
    && element.textContent.includes("4,385 lb")
    && element.textContent.includes("Legacy-Unverified")
    && element.textContent.includes("Canonical vehicle catalog"))).toBeTruthy();
  expect(screen.getByText("Catalog discrepancy: Canonical catalog and legacy reference list different curb weights."))
    .toBeTruthy();
  expect(screen.getByText((_, element) => element.tagName === "LI"
    && element.textContent.includes("4,420 lb")
    && element.textContent.includes("Separate legacy QX60 reference file"))).toBeTruthy();

  fireEvent.click(screen.getByText(/Battery Specifications — 0%/));
  expect(screen.getByText((_, element) => element.tagName === "LI"
    && element.textContent.includes("95 kWh nominal")
    && element.textContent.includes("Estimated"))).toBeTruthy();
  fireEvent.click(screen.getByText(/Motor Specifications — 0%/));
  expect(screen.getByText((_, element) => element.tagName === "LI"
    && element.textContent.includes("250 kW")
    && element.textContent.includes("Legacy-Unverified"))).toBeTruthy();
  expect(screen.getByLabelText("Overall engineering completion").value).toBe(0);
  expect(screen.getByLabelText("Vehicle Measurements: Curb weight status").value).toBe("unknown");
}, 15000);

test("demo build supports battery selection, PDF export, and project resume", async () => {
  const { unmount } = render(React.createElement(App));

  fireEvent.click(screen.getByRole("button", { name: "Load 2017 Infiniti QX60 (Crossover · 80 kWh)" }));

  expect(screen.getByRole("heading", { name: "Current Build" })).toBeTruthy();
  expect(screen.getByText("Requires additional engineering", { exact: true })).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Conversion Report" })).toBeNull();
  console.time("1-OpenCompatReview");
  fireEvent.click(screen.getByRole("button", { name: /Compatibility Review/ }));
  expect(screen.getByRole("heading", { name: "Compatibility Summary" })).toBeTruthy();
  expect(screen.getByText("Missing Evidence Count")).toBeTruthy();
  expect(screen.getByText("Recommended Action Count")).toBeTruthy();
  console.timeEnd("1-OpenCompatReview");
  console.time("2-SelectBattery75kWh");
  fireEvent.click(screen.getByRole("button", { name: /Battery & Motor Selection/ }));
  const batterySummaries = () => screen.getAllByText("Battery:", { exact: true })
    .map((label) => label.parentElement.textContent);
  expect(batterySummaries().some((summary) => summary.includes("80 kWh LFP Split Pack")))
    .toBe(true);

  fireEvent.click(screen.getByRole("button", { name: "75 kWh NMC Pack" }));

  expect(batterySummaries().some((summary) => summary.includes("75 kWh NMC Pack")))
    .toBe(true);
  console.timeEnd("2-SelectBattery75kWh");
  console.time("3-EnterBatterySpecs");
  fireEvent.change(screen.getByLabelText("Battery chemistry"), { target: { value: "LFP" } });
  fireEvent.change(screen.getByLabelText("Usable battery capacity (kWh)"), { target: { value: "60" } });
  fireEvent.change(screen.getByLabelText("Cell-only price (USD)"), { target: { value: "5000" } });
  fireEvent.change(screen.getByLabelText("Complete battery-pack price (USD)"), { target: { value: "12000" } });
  fireEvent.change(screen.getByLabelText("Installed conversion-system price (USD)"), { target: { value: "25000" } });
  fireEvent.change(screen.getByLabelText("Battery supplier name"), { target: { value: "Example Supplier" } });
  fireEvent.change(screen.getByLabelText("Battery supplier URL"), { target: { value: "https://supplier.example/pack" } });
  fireEvent.change(screen.getByLabelText("Battery management system requirements"), { target: { value: "Cell-level monitoring" } });
  fireEvent.change(screen.getByLabelText("Thermal management requirements"), { target: { value: "Liquid cooling" } });
  fireEvent.change(screen.getByLabelText("Warranty duration (years)"), { target: { value: "8" } });
  fireEvent.change(screen.getByLabelText("Warranty mileage (miles)"), { target: { value: "100000" } });
  console.timeEnd("3-EnterBatterySpecs");
  console.time("4-CostAndRange");
  fireEvent.click(screen.getByRole("button", { name: /Cost & Range Analysis/ }));
  fireEvent.change(screen.getByLabelText("Expected baseline energy consumption (kWh/mile)"), {
    target: { value: "0.3333333333" },
  });
  fireEvent.change(screen.getByLabelText("Energy consumption data type"), { target: { value: "measured" } });
  fireEvent.change(screen.getByLabelText("Energy consumption source notes"), {
    target: { value: "Battery energy logged during test route." },
  });
  fireEvent.change(screen.getByLabelText("Energy consumption source URL"), {
    target: { value: "https://supplier.example/test-route.csv" },
  });
  expect(screen.getByText((_, element) => element.tagName === "LI"
    && element.textContent.includes("Expected: 180 miles"))).toBeTruthy();
  expect(screen.getByText((_, element) => element.tagName === "LI"
    && element.textContent.includes("Conservative: 157 miles"))).toBeTruthy();
  console.timeEnd("4-CostAndRange");

  console.time("5-ReturnCompatReview");
  fireEvent.click(screen.getByRole("button", { name: /Compatibility Review/ }));
  console.timeEnd("5-ReturnCompatReview");
  console.time("6-EngineeringReview");
  fireEvent.click(screen.getByText("Engineering review inputs and context"));
  fireEvent.click(screen.getByText("Record qualified engineering review status"));
  fireEvent.change(screen.getByLabelText("Structural and suspension review"), {
    target: { value: "engineer-reviewed" },
  });
  fireEvent.change(screen.getByLabelText("High-voltage architecture review"), {
    target: { value: "engineer-reviewed" },
  });
  fireEvent.change(screen.getByLabelText("Vehicle network and ECU integration review"), {
    target: { value: "concern" },
  });
  fireEvent.change(screen.getByLabelText("Qualified reviewer name"), {
    target: { value: "Reviewer Example" },
  });
  fireEvent.change(screen.getByLabelText("Engineering review notes"), {
    target: { value: "HV integration requires further analysis." },
  });
  console.timeEnd("6-EngineeringReview");

  console.time("7-WeightBalance");
  fireEvent.click(screen.getByText("Weight-balance inputs and estimate"));
  const weightInputs = {
    "Vehicle curb weight (lb)": "4000",
    "Front axle scale weight (lb)": "2400",
    "Front axle rating (lb, optional)": "3000",
    "Rear axle rating (lb, optional)": "2700",
    "Gross vehicle weight rating (GVWR, lb, optional)": "5000",
    "Occupants and cargo weight (lb, optional)": "200",
    "Occupants and cargo center from front axle (in)": "120",
    "Wheelbase (in)": "120",
    "Removed drivetrain weight (lb)": "500",
    "Removed drivetrain center from front axle (in)": "20",
    "Battery weight (lb)": "900",
    "Battery center from front axle (in)": "60",
    "Motor weight (lb)": "200",
    "Motor center from front axle (in)": "20",
  };
  for (const [label, value] of Object.entries(weightInputs)) {
    const input = screen.getByLabelText(label, { exact: false });
    fireEvent.change(input, {
      target: { value },
    });
  }
  fireEvent.change(screen.getByLabelText("Battery weight source URL (optional)", { exact: false }), {
    target: { value: "https://supplier.example/battery-datasheet.pdf" },
  });
  fireEvent.change(screen.getByLabelText("Motor weight source URL (optional)", { exact: false }), {
    target: { value: "https://supplier.example/motor-datasheet.pdf" },
  });
  console.timeEnd("7-WeightBalance");
  console.time("8-AddInverter");
  fireEvent.click(screen.getByRole("button", { name: "Add component" }));
  fireEvent.change(screen.getByLabelText("Component name"), { target: { value: "Inverter" } });
  fireEvent.change(screen.getByLabelText("Weight (lb)"), { target: { value: "100" } });
  fireEvent.change(screen.getByLabelText("Center from front axle (in)"), { target: { value: "100" } });
  fireEvent.change(screen.getByLabelText(/^Weight source URL/), {
    target: { value: "https://supplier.example/inverter-datasheet.pdf" },
  });
  expect(screen.getByText("Front: 2,617 lb (53.4%)")).toBeTruthy();
  console.timeEnd("8-AddInverter");
  fireEvent.click(screen.getByRole("button", { name: /Report Generation/ }));
  fireEvent.change(screen.getByLabelText("Project Name"), {
    target: { value: "Release Smoke Build" },
  });
  expect(screen.queryByRole("heading", { name: "Conversion Report" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Preview Report" }));
  expect(screen.getByRole("heading", { name: "Conversion Report" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Hide Report Preview" }));
  fireEvent.click(screen.getByRole("button", { name: "Generate Report (PDF)" }));
  await waitFor(() => expect(savePdf).toHaveBeenCalledWith("CEVOS-Conversion-Report.pdf"));
    expect(pdfText.flat()).toContain("Estimated front axle load: 2617 lb (53.4%)");
  expect(pdfText.flat()).toContain("1. Inverter - added, 100 lb at 100 in");
  expect(pdfText.flat()).toContain("Inverter weight source URL (user-provided; not independently verified): https://supplier.example/inverter-datasheet.pdf");
  expect(pdfText.flat()).toContain("Battery position from front axle: 60 in");
  expect(pdfText.flat()).toContain("Usable capacity: 60 kWh (estimated)");
  expect(pdfText.flat()).toContain("Cell-only price: $5,000");
  expect(pdfText.flat()).toContain("Complete battery-pack price: $12,000");
  expect(pdfText.flat()).toContain("Installed conversion-system price (separate): $25,000");
  expect(pdfText.flat()).toContain("Energy consumption classification: measured.");
  expect(pdfText.flat()).toContain("Consumption source notes: Battery energy logged during test route.");
  expect(pdfText.flat()).toContain("Energy consumption source URL (user-provided; not independently verified): https://supplier.example/test-route.csv");
  expect(pdfText.flat()).toContain("Primary expected range: 180 miles.");
  expect(pdfText.flat().join(" ")).toContain("Range formula: usable battery energy (kWh) divided by adjusted consumption (kWh/mile).");
  expect(pdfText.flat()).toContain("Battery weight source URL (user-provided; not independently verified): https://supplier.example/battery-datasheet.pdf");
  expect(pdfText.flat()).toContain("Motor weight source URL (user-provided; not independently verified): https://supplier.example/motor-datasheet.pdf");
  expect(pdfText.flat()).toContain("Front axle rating comparison: 87.2% of user-entered 3000 lb rating; estimated load is 383 lb below the entered rating");
  expect(pdfText.flat()).toContain("GVWR comparison: 98.0% of user-entered 5000 lb rating; estimated weight is 100 lb below the entered rating");
  expect(pdfText.flat().join(" ")).toContain("Axle and GVWR comparisons use user-entered values that are not verified; they are not compliance determinations or safe-load determinations.");
  fireEvent.click(screen.getByRole("button", { name: "Save Project" }));
  expect(JSON.parse(window.localStorage.getItem("cevos-projects"))[0].battery)
    .toBe("75 kWh NMC Pack");
  expect(JSON.parse(window.localStorage.getItem("cevos-projects"))[0].batteryConfiguration.chemistry)
    .toBe("LFP");
  expect(JSON.parse(window.localStorage.getItem("cevos-projects"))[0].batteryConfiguration.costs.cellPrice)
    .toBe(5000);
  expect(JSON.parse(window.localStorage.getItem("cevos-projects"))[0].batteryConfiguration.costs.installedConversionSystemPrice)
    .toBe(25000);
  expect(JSON.parse(window.localStorage.getItem("cevos-projects"))[0].rangeInputs.efficiencySource).toBe("measured");
  expect(JSON.parse(window.localStorage.getItem("cevos-projects"))[0].rangeInputs.energyConsumptionKWhPerMile)
    .toBeCloseTo(0.3333333333);
  expect(JSON.parse(window.localStorage.getItem("cevos-projects"))[0].weightBalanceInputs.vehicleWeightLb)
    .toBe("4000");
  expect(JSON.parse(window.localStorage.getItem("cevos-projects"))[0].weightBalanceInputs.frontAxleRatingLb)
    .toBe("3000");
  expect(JSON.parse(window.localStorage.getItem("cevos-projects"))[0].weightBalanceInputs.grossVehicleWeightRatingLb)
    .toBe("5000");
  expect(JSON.parse(window.localStorage.getItem("cevos-projects"))[0].weightBalanceInputs.occupantsCargoWeightLb)
    .toBe("200");
  expect(JSON.parse(window.localStorage.getItem("cevos-projects"))[0].weightBalanceInputs.batteryWeightSourceUrl)
    .toBe("https://supplier.example/battery-datasheet.pdf");
  expect(JSON.parse(window.localStorage.getItem("cevos-projects"))[0].weightBalanceInputs.additionalComponents[0].name)
    .toBe("Inverter");
  expect(JSON.parse(window.localStorage.getItem("cevos-projects"))[0].compatibilityEngineeringInputs).toMatchObject({
    structuralReview: "engineer-reviewed",
    highVoltageReview: "engineer-reviewed",
    networkReview: "concern",
    qualifiedReviewer: "Reviewer Example",
    reviewNotes: "HV integration requires further analysis.",
  });
  const savedProject = JSON.parse(window.localStorage.getItem("cevos-projects"))[0];
  expect(savedProject.projectUid).toBeTruthy();
  expect(savedProject.revision).toBe(1);
  expect(savedProject.revisionHistory).toHaveLength(1);
  expect(savedProject.sharedConfiguration.components.battery.id).toBe("75kwh");
  expect(savedProject.sharedConfiguration.calculationResults.range.status).toBe("calculated");

  unmount();
  render(React.createElement(App));

  fireEvent.click(screen.getByText("Saved projects and shared project data"));
  expect(screen.getByRole("heading", { name: "Release Smoke Build" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Load", exact: true }));

  fireEvent.click(screen.getByRole("button", { name: /Report Generation/ }));
  expect(screen.getByLabelText("Project Name").value).toBe("Release Smoke Build");
  fireEvent.click(screen.getByRole("button", { name: /Battery & Motor Selection/ }));
  expect(screen.getByLabelText("Battery chemistry").value).toBe("LFP");
  expect(screen.getByLabelText("Usable battery capacity (kWh)").value).toBe("60");
  expect(screen.getByLabelText("Cell-only price (USD)").value).toBe("5000");
  fireEvent.click(screen.getByRole("button", { name: /Cost & Range Analysis/ }));
  expect(screen.getByLabelText("Energy consumption data type").value).toBe("measured");
  expect(screen.getByLabelText("Expected baseline energy consumption (kWh/mile)").value).toBe("0.3333333333");
  fireEvent.click(screen.getByRole("button", { name: /Compatibility Review/ }));
  fireEvent.click(screen.getByText("Weight-balance inputs and estimate"));
  expect(screen.getByLabelText("Vehicle curb weight (lb)", { exact: false }).value).toBe("4000");
  expect(screen.getByLabelText("Front axle rating (lb, optional)", { exact: false }).value).toBe("3000");
  expect(screen.getByLabelText("Gross vehicle weight rating (GVWR, lb, optional)", { exact: false }).value).toBe("5000");
  expect(screen.getByLabelText("Occupants and cargo weight (lb, optional)", { exact: false }).value).toBe("200");
  expect(screen.getByLabelText("Battery weight source URL (optional)", { exact: false }).value)
    .toBe("https://supplier.example/battery-datasheet.pdf");
  expect(screen.getByText("Front: 2,617 lb (53.4%)")).toBeTruthy();
  expect(screen.getByLabelText("Component name").value).toBe("Inverter");
  fireEvent.click(screen.getByText("Engineering review inputs and context"));
  fireEvent.click(screen.getByText("Record qualified engineering review status"));
  expect(screen.getByLabelText("Qualified reviewer name").value).toBe("Reviewer Example");
  expect(screen.getByLabelText("Vehicle network and ECU integration review").value).toBe("concern");
  expect((await screen.findByLabelText("Shared project module")).value).toBe("cad-workspace");
  const cadWorkspace = screen.getByRole("region", { name: "CAD Preparation" });
  expect(within(cadWorkspace).getByText("Fitment: Not Performed")).toBeTruthy();
  expect(screen.getByRole("region", { name: "CAD export readiness" }).textContent)
    .toContain("Planning handoff: Fitment not performed");
  expect(screen.getByRole("button", { name: "Export CAD preparation JSON" })).toBeTruthy();
  expect(screen.getByText((_, element) => (
    element.tagName === "P" && element.textContent.includes(`CAD Workspace reads project ${savedProject.projectUid}`)
  ))).toBeTruthy();
  fireEvent.change(await screen.findByLabelText("Shared project module"), {
    target: { value: "performance-simulator" },
  });
  expect(screen.getByText((_, element) => (
    element.tagName === "P" && element.textContent.includes(`Performance Simulator reads project ${savedProject.projectUid}`)
  ))).toBeTruthy();
  expect(batterySummaries().some((summary) => summary.includes("75 kWh NMC Pack")))
    .toBe(true);
}, 1800000);

test("Workhorse comparison estimates range from entered inputs and blocks known fitment limits", async () => {
  render(React.createElement(App));
  fireEvent.click(screen.getByRole("button", { name: "Load 2017 Infiniti QX60 (Crossover · 80 kWh)" }));

  expect(screen.getByRole("heading", { name: "Workhorse Reference Packages" })).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Vehicle efficiency (miles / usable kWh)"), {
    target: { value: "4" },
  });
  fireEvent.click(screen.getByText("Configure Workhorse 50 specifications and pricing"));
  fireEvent.change(screen.getByLabelText("Workhorse 50 battery chemistry"), { target: { value: "LFP" } });
  fireEvent.change(screen.getByLabelText("Workhorse 50 Usable capacity (kWh)"), { target: { value: "40" } });
  expect(screen.getByText(/160 miles/)).toBeTruthy();

  fireEvent.change(screen.getByLabelText("Workhorse 50 Pack length (mm)"), { target: { value: "1200" } });
  fireEvent.change(screen.getByLabelText("Workhorse 50 Pack width (mm)"), { target: { value: "900" } });
  fireEvent.change(screen.getByLabelText("Workhorse 50 Pack height (mm)"), { target: { value: "400" } });
  fireEvent.change(screen.getByLabelText("Available pack envelope (user-entered, unverified): Length (mm)"), {
    target: { value: "1000" },
  });
  fireEvent.change(screen.getByLabelText("Available pack envelope (user-entered, unverified): Width (mm)"), {
    target: { value: "800" },
  });
  fireEvent.change(screen.getByLabelText("Available pack envelope (user-entered, unverified): Height (mm)"), {
    target: { value: "300" },
  });
  fireEvent.change(screen.getByLabelText("Allowable battery mass budget (lb)"), {
    target: { value: "800" },
  });
  expect(screen.getAllByRole("button", { name: "Use this reference configuration" })[0].disabled).toBe(true);

  fireEvent.click(screen.getByRole("button", { name: /Report Generation/ }));
  fireEvent.click(screen.getByRole("button", { name: "Save Project" }));
  const saved = JSON.parse(window.localStorage.getItem("cevos-projects"))[0];
  expect(saved.workhorsePackages.find((item) => item.id === "workhorse-50kwh").chemistry).toBe("LFP");
  expect(saved.workhorseComparisonInputs.vehicleEfficiencyMilesPerKWh).toBe(4);
}, 60000);

test("selected battery has one input editor and closes stale Workhorse editors", () => {
  render(React.createElement(App));
  fireEvent.click(screen.getByRole("button", { name: "Load 2017 Infiniti QX60 (Crossover · 80 kWh)" }));

  fireEvent.click(screen.getByText("Configure Workhorse 50 specifications and pricing"));
  fireEvent.change(screen.getByLabelText("Workhorse 50 Usable capacity (kWh)"), {
    target: { value: "40" },
  });
  fireEvent.click(screen.getAllByRole("button", { name: "Use this reference configuration" })[0]);

  expect(screen.getByRole("heading", { name: "Configure Battery Pack" })).toBeTruthy();
  expect(screen.getByLabelText("Usable battery capacity (kWh)").value).toBe("40");
  expect(screen.queryByLabelText("Workhorse 50 Usable capacity (kWh)")).toBeNull();

  fireEvent.click(screen.getByText("Configure Workhorse 60 specifications and pricing"));
  expect(screen.getByLabelText("Workhorse 60 Usable capacity (kWh)")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "95 kWh NMC Pack" }));

  expect(screen.getByRole("heading", { name: "Configure Battery Pack" })).toBeTruthy();
  expect(screen.getByLabelText("Gross battery capacity (kWh)").value).toBe("95");
  expect(screen.queryByLabelText("Workhorse 60 Usable capacity (kWh)")).toBeNull();
}, 15000);

test("selected motor specifications and provenance persist to revision and shared configuration", () => {
  render(React.createElement(App));
  fireEvent.click(screen.getByRole("button", { name: "Load 2017 Infiniti QX60 (Crossover · 80 kWh)" }));

  const motorDetails = screen.getByRole("heading", { name: /Motor Details · Phoenix HyperDrive 180/ }).closest("section");
  expect(motorDetails).toBeTruthy();
  fireEvent.click(within(motorDetails).getByRole("button", { name: "Edit Motor record source & review" }));
  fireEvent.change(within(motorDetails).getByLabelText("Motor record source URL"), {
    target: { value: "https://supplier.example/phoenix-250.pdf" },
  });
  fireEvent.change(within(motorDetails).getByLabelText("Nominal voltage (V)"), { target: { value: "400" } });
  fireEvent.click(within(motorDetails).getByRole("button", { name: "Edit Nominal voltage source & review" }));
  fireEvent.change(within(motorDetails).getByLabelText("Nominal voltage source URL"), {
    target: { value: "https://supplier.example/phoenix-250.pdf" },
  });
  fireEvent.change(within(motorDetails).getByLabelText("Nominal voltage source type"), {
    target: { value: "Manufacturer datasheet" },
  });
  fireEvent.change(within(motorDetails).getByLabelText("Nominal voltage verification status"), {
    target: { value: "Reviewed" },
  });
  fireEvent.change(within(motorDetails).getByLabelText("Nominal voltage last reviewed date"), {
    target: { value: "2026-12-02" },
  });

  fireEvent.click(screen.getByRole("button", { name: /Report Generation/ }));
  fireEvent.click(screen.getByRole("button", { name: "Save Project" }));
  const saved = JSON.parse(window.localStorage.getItem("cevos-projects"))[0];

  expect(saved.motorConfiguration).toMatchObject({
    voltageV: 400,
    specificationProvenance: {
      voltageV: {
        status: "user-provided",
        sourceUrl: "https://supplier.example/phoenix-250.pdf",
        sourceType: "Manufacturer datasheet",
        verificationStatus: "Reviewed",
        lastReviewedDate: "2026-12-02",
      },
    },
  });
  expect(saved.sharedConfiguration.components.motor).toMatchObject({
    voltageV: 400,
    sourceUrl: "https://supplier.example/phoenix-250.pdf",
    verificationStatus: "Unreviewed",
    reviewedDate: null,
    specificationProvenance: {
      voltageV: { verificationStatus: "Reviewed", lastReviewedDate: "2026-12-02" },
    },
  });
}, 20000);

test("Workhorse capacity options preserve unknown prices instead of treating them as zero", async () => {
  render(React.createElement(App));
  fireEvent.click(screen.getByRole("button", { name: "Load 2017 Infiniti QX60 (Crossover · 80 kWh)" }));
  fireEvent.click(screen.getByRole("button", { name: "Workhorse 50 kWh Pack" }));

  expect(document.body.textContent).toContain("Estimated Cost: Additional inputs required");
  fireEvent.click(screen.getByRole("button", { name: /Cost & Range Analysis/ }));
  expect(screen.getByText(/^Incomplete — .+ priced subtotal$/)).toBeTruthy();
  fireEvent.click(screen.getByText("Edit cost inputs and assumptions"));
  expect(screen.getAllByText(/Additional inputs required/).length).toBeGreaterThan(0);
  expect(screen.getByText(/cannot be compared to an incomplete or invalid total/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Battery management system pricing basis"), {
    target: { value: "supplier-quote" },
  });
  fireEvent.change(screen.getByLabelText("Battery management system Expected cost (USD)"), {
    target: { value: "1200" },
  });
  fireEvent.change(screen.getByLabelText("Battery management system supplier"), {
    target: { value: "Example supplier" },
  });
  fireEvent.change(screen.getByLabelText("Battery management system quote reference"), {
    target: { value: "Q-101" },
  });
  fireEvent.change(screen.getByLabelText("Battery management system quote date"), {
    target: { value: "2026-11-07" },
  });
  fireEvent.change(screen.getByLabelText("Battery management system quote source URL"), {
    target: { value: "https://supplier.example/quote/Q-101" },
  });
  fireEvent.click(screen.getByRole("button", { name: /Report Generation/ }));
  fireEvent.change(screen.getByLabelText("Project Name"), {
    target: { value: "Workhorse 50 Build" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save Project" }));
  const saved = JSON.parse(window.localStorage.getItem("cevos-projects"))[0];
  expect(saved.cost).toBeNull();
  expect(saved.conversionCostInputs.lineItems.batteryManagementSystem).toMatchObject({
    expected: 1200,
    pricingStatus: "supplier-quote",
    supplierName: "Example supplier",
    quoteReference: "Q-101",
    quotedAt: "2026-11-07",
    sourceUrl: "https://supplier.example/quote/Q-101",
  });
  expect(document.body.textContent).toContain("Cost: Not available (estimate incomplete or invalid)");
}, 10000);

test("QX60 evidence collection persists without feeding the weight-balance calculation", () => {
  const { unmount } = render(React.createElement(App));
  fireEvent.click(screen.getByRole("button", { name: "Load 2017 Infiniti QX60 (Crossover · 80 kWh)" }));
  fireEvent.click(screen.getByRole("button", { name: /Compatibility Review/ }));
  fireEvent.click(screen.getByText("Engineering review inputs and context"));
  fireEvent.click(screen.getByText("Collect QX60 evidence"));

  expect(screen.getByText(/retrieved table headings were not available to confirm/i)).toBeTruthy();
  fireEvent.change(screen.getByLabelText(/Certification label evidence reference/), {
    target: { value: "vehicle-label-photo-reference" },
  });
  fireEvent.change(screen.getByLabelText(/Measured rear axle scale reading/), {
    target: { value: "2147" },
  });
  fireEvent.change(screen.getByLabelText(/Battery datasheet \/ drawing reference/), {
    target: { value: "supplier-datasheet-revision-reference" },
  });
  fireEvent.change(screen.getByLabelText(/Exact motor supplier part number/), {
    target: { value: "motor-part-reference" },
  });

  fireEvent.click(screen.getByRole("button", { name: /Report Generation/ }));
  fireEvent.click(screen.getByRole("button", { name: "Save Project" }));
  const saved = JSON.parse(window.localStorage.getItem("cevos-projects"))[0];
  expect(saved.compatibilityEngineeringInputs).toMatchObject({
    vehicleRatingEvidenceReference: "vehicle-label-photo-reference",
    measuredRearAxleScaleWeightLb: "2147",
    batteryEvidenceReference: "supplier-datasheet-revision-reference",
    motorPartNumber: "motor-part-reference",
  });
  expect(saved.weightBalanceCalculation.status).toBe("incomplete");
  expect(JSON.stringify(saved.compatibilityCalculation)).not.toContain("2147");

  unmount();
  render(React.createElement(App));
  fireEvent.click(screen.getByText("Saved projects and shared project data"));
  fireEvent.click(screen.getByRole("button", { name: "Load", exact: true }));
  fireEvent.click(screen.getByRole("button", { name: /Compatibility Review/ }));
  fireEvent.click(screen.getByText("Engineering review inputs and context"));
  fireEvent.click(screen.getByText("Collect QX60 evidence"));
  expect(screen.getByLabelText(/Certification label evidence reference/).value)
    .toBe("vehicle-label-photo-reference");
  expect(screen.getByLabelText(/Measured rear axle scale reading/).value)
    .toBe("2147");
}, 60000);

test("traceability records persist through project revisions without changing engineering results", () => {
  const { unmount } = render(React.createElement(App));
  selectManualQx60();
  expect(screen.getAllByText("Research Phase", { selector: "dd" }).length).toBeGreaterThanOrEqual(1);
  fireEvent.change(screen.getByLabelText("task-measurements status"), {
    target: { value: "In Progress" },
  });
  fireEvent.change(screen.getByLabelText("task-measurements owner"), {
    target: { value: "Shop lead" },
  });
  fireEvent.change(screen.getByLabelText("task-measurements due date"), {
    target: { value: "2026-12-10" },
  });
  fireEvent.change(screen.getByLabelText("task-measurements priority"), {
    target: { value: "Critical" },
  });
  fireEvent.change(screen.getByLabelText("task-measurements linked BOM item"), {
    target: { value: "inverter" },
  });
  fireEvent.change(screen.getByLabelText("BOM inverter item"), {
    target: { value: "Drive inverter assembly" },
  });
  fireEvent.change(screen.getByLabelText("BOM inverter classification"), {
    target: { value: "Selected" },
  });
  fireEvent.click(screen.getByRole("button", { name: /Compatibility Review/ }));

  const completionBefore = screen.getByLabelText("Overall engineering completion").value;
  const readinessBefore = screen.getByText(/Evidence readiness:/).textContent;
  fireEvent.click(screen.getByRole("button", { name: /^5.*Evidence & Verification/ }));
  fireEvent.click(screen.getByRole("button", { name: "Add Evidence" }));
  fireEvent.change(screen.getByLabelText("Source Classification"), {
    target: { value: "OEM Owner's Manual" },
  });
  fireEvent.change(screen.getByLabelText("Confidence Level"), { target: { value: "1" } });
  fireEvent.change(screen.getByLabelText("Document Title"), {
    target: { value: "QX60 Owner's Manual" },
  });
  fireEvent.change(screen.getByLabelText("Issuer"), { target: { value: "Infiniti" } });
  fireEvent.change(screen.getByLabelText("Evidence Locator"), {
    target: { value: "reference:qx60-owner-manual" },
  });
  fireEvent.change(screen.getByLabelText("Evidence Notes"), {
    target: { value: "Build identification section." },
  });
  const addEvidenceForm = screen.getByRole("heading", { name: "Add Evidence Record" }).parentElement;
  fireEvent.click(within(addEvidenceForm).getByRole("button", { name: "Add Evidence" }));
  expect(screen.getByText("Vehicle Coverage")).toBeTruthy();
  expect(screen.getByText("Vehicle Coverage").parentElement.textContent).toMatch(/\d+%/);
  fireEvent.click(screen.getByRole("button", { name: /Compatibility Review/ }));
  expect(screen.getByLabelText("Overall engineering completion").value).toBe(completionBefore);
  expect(screen.getByText(/Evidence readiness:/).textContent).toBe(readinessBefore);

  fireEvent.click(screen.getByRole("button", { name: /Report Generation/ }));
  fireEvent.click(screen.getByRole("button", { name: "Save Project" }));
  const firstSave = JSON.parse(window.localStorage.getItem("cevos-projects"))[0];
  expect(firstSave.revision).toBe(1);
  expect(firstSave.engineeringTraceability.records).toHaveLength(1);
  expect(firstSave.buildReadinessStatus).toBe("Research Phase");
  expect(firstSave.conversionTasks.find((task) => task.categoryId === "measurements").status).toBe("In Progress");
  expect(firstSave.conversionTasks.find((task) => task.categoryId === "measurements")).toMatchObject({
    owner: "Shop lead",
    dueDate: "2026-12-10",
    priority: "Critical",
    linkedBomItemId: "inverter",
  });
  expect(firstSave.projectBom).toHaveLength(8);
  expect(firstSave.projectBom.find((item) => item.id === "inverter")).toMatchObject({
    item: "Drive inverter assembly",
    classification: "Selected",
  });

  fireEvent.click(screen.getByRole("button", { name: /^5.*Evidence & Verification/ }));
  fireEvent.click(screen.getByRole("button", { name: /^Edit evidence / }));
  fireEvent.change(screen.getByLabelText("Verification Status"), {
    target: { value: "Verified" },
  });
  fireEvent.change(screen.getByLabelText("Evidence Notes"), {
    target: { value: "Reviewed by the project engineer." },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save Evidence Changes" }));
  fireEvent.click(screen.getByRole("button", { name: /Compatibility Review/ }));
  expect(screen.getByLabelText("Overall engineering completion").value).toBe(completionBefore);
  expect(screen.getByText(/Evidence readiness:/).textContent).toBe(readinessBefore);
  fireEvent.click(screen.getByRole("button", { name: /Report Generation/ }));
  fireEvent.click(screen.getByRole("button", { name: "Update Project" }));

  const updatedProject = JSON.parse(window.localStorage.getItem("cevos-projects"))[0];
  expect(updatedProject.revision).toBe(2);
  expect(updatedProject.revisionHistory).toHaveLength(2);
  const firstRevision = updatedProject.revisionHistory[0].snapshot;
  const secondRevision = updatedProject.revisionHistory[1].snapshot;
  expect(firstRevision.engineeringTraceability.records[0].verificationStatus).toBe("Unverified");
  expect(secondRevision.engineeringTraceability.records[0].verificationStatus).toBe("Verified");
  expect(secondRevision.buildReadinessStatus).toBe("Research Phase");
  expect(secondRevision.conversionTasks.find((task) => task.categoryId === "measurements").status).toBe("In Progress");
  expect(secondRevision.conversionTasks.find((task) => task.categoryId === "measurements").owner).toBe("Shop lead");
  expect(secondRevision.projectBom.find((item) => item.id === "inverter").classification).toBe("Selected");
  for (const key of [
    "compatibilityCalculation",
    "rangeCalculation",
    "costCalculation",
    "weightBalanceCalculation",
    "engineeringCompletionRecords",
  ]) {
    expect(secondRevision[key]).toEqual(firstRevision[key]);
  }
  expect(updatedProject.engineeringTraceability.records[0].recordHistory).toHaveLength(1);

  unmount();
  render(React.createElement(App));
  fireEvent.click(screen.getByText("Saved projects and shared project data"));
  fireEvent.click(screen.getByText("Revision history (2)"));
  fireEvent.click(screen.getByRole("button", { name: "Load revision 1" }));
  fireEvent.click(screen.getByRole("button", { name: /^5.*Evidence & Verification/ }));
  expect(screen.getByText("Build identification section.")).toBeTruthy();
  expect(screen.getByText("Unverified", { selector: "dd" })).toBeTruthy();
}, 45000);

test("legacy saved projects without traceability records load as an empty collection", () => {
  const { unmount } = render(React.createElement(App));
  fireEvent.click(screen.getByRole("button", { name: "Load 2017 Infiniti QX60 (Crossover · 80 kWh)" }));
  fireEvent.click(screen.getByRole("button", { name: /Report Generation/ }));
  fireEvent.click(screen.getByRole("button", { name: "Save Project" }));
  const projects = JSON.parse(window.localStorage.getItem("cevos-projects"));
  delete projects[0].engineeringTraceability;
  window.localStorage.setItem("cevos-projects", JSON.stringify(projects));

 unmount();
render(React.createElement(App));

fireEvent.click(screen.getByText("Saved projects and shared project data"));

fireEvent.click(screen.getByRole("button", { name: "Load", exact: true }));
  fireEvent.click(screen.getByRole("button", { name: /^5.*Evidence & Verification/ }));
  const traceabilitySummary = screen.getByRole("heading", {
    name: "Evidence & Verification Workspace",
  }).closest(".engineering-traceability");
  expect(within(traceabilitySummary).getByRole("heading", {
    name: "Missing Evidence (17)",
  })).toBeTruthy();
  expect(within(traceabilitySummary).getAllByText("No evidence records.")).toHaveLength(4);
  fireEvent.click(screen.getByRole("button", { name: /Compatibility Review/ }));
  expect(screen.getByText(/Evidence readiness: GREEN/)).toBeTruthy();
}, 15000);