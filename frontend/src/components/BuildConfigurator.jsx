import { useState } from "react";
import EngineeringValidation, { getUniquePresentationItems } from "./EngineeringValidation";
import EngineeringRecommendations from "./EngineeringRecommendations";
import ConversionReport from "./ConversionReport";
import BillofMaterials from "./BillofMaterials";
import ConversionCostEstimator from "./ConversionCostEstimator";
import WeightBalanceAnalysis from "./WeightBalanceAnalysis";
import BatteryConfiguration from "./BatteryConfiguration";
import MotorConfiguration from "./MotorConfiguration";
import WorkhorsePackageComparison from "./WorkhorsePackageComparison";
import RangeCalculator from "./RangeCalculator";
import { BATTERY_INSTALLATION_PRESETS } from "../services/weightBalance";
import ConversionPackageGenerator from "./ConversionPackageGenerator";
import ExecutiveSummary from "./ExecutiveSummary";
import BatterySupplierIntelligencePanel from "./BatterySupplierIntelligencePanel";
export default function BuildConfigurator({
  build,
  stage,
  onExport,
  onSave,
  onReset,
  onNavigate,
  compatibilityContent = null,
}) {
  const [showReportPreview, setShowReportPreview] = useState(false);
  if (!build.selectedVehicle) return null;
  const assessment = build.compatibilityAssessment;
  const recommendations = getUniquePresentationItems(
    assessment?.nextSteps || [],
    [
      ...(assessment?.findings || []),
      ...(assessment?.missingEvidence || []),
      ...(assessment?.basis || []),
      ...(assessment?.notAssessed || []),
    ],
  );
  return (
    <>
      {stage === "selection" && <>
        <BatterySupplierIntelligencePanel onApplyToBuild={(e) => { build.updateBatteryConfigurationField?.("chemistry", e.chemistry); build.updateBatteryConfigurationField?.("nominalVoltageV", e.nominalVoltageV); build.updateBatteryConfigurationField?.("usableCapacityKWh", e.usableKwh ?? Number((e.calculatedNominalKwh * 0.93).toFixed(1))); build.updateBatteryConfigurationField?.("supplierName", e.supplier); if (e.weightLb) build.updateWeightBalanceInput?.("batteryWeightLb", e.weightLb); }} onImportToProcurement={(entry) => {
  const supId = `sup-${entry.id}-${Date.now().toString(36)}`;
  build.addSupplier?.({ id: supId, name: entry.supplier, website: entry.productUrl || entry.websiteUrl || "", notes: `[${entry.channel}] ${entry.product} · ${entry.datasheetStatus}` });
  const batLine = (build.projectBomLines || []).find((l) => l.category === "Battery");
  build.addQuote?.({
    supplierId: supId,
    bomLineId: batLine?.id || "",
    quoteNumber: `INT-${(build.quotes || []).length + 1}`,
    amount: entry.estimatedPriceUsd,
    currency: "USD",
    status: entry.estimatedPriceUsd != null ? "Received" : "Draft",
    sourceUrl: entry.productUrl || entry.websiteUrl || "",
    terms: `${entry.channel} · MOQ: ${entry.moq} · ${entry.priceProvenance}`,
    notes: `${entry.product} (${entry.calculatedNominalKwh} kWh nominal) — ${entry.reconciliationFlags.join(" | ")}`,
  });
  onNavigate?.("procurement");
}} />

        <WorkhorsePackageComparison
          packages={build.workhorsePackages}
          comparisonInputs={build.workhorseComparisonInputs}
          comparisons={build.workhorseComparisons}
          selectedBatteryId={build.selectedBattery?.id}
          onPackageChange={build.updateWorkhorsePackage}
          onComparisonInputChange={build.updateWorkhorseComparisonInput}
          onSelectPackage={build.setSelectedBattery}
        />
        <h2>Select Battery</h2>
        {build.batteries.map((battery) => <button
          key={battery.id}
          type="button"
          className={build.selectedBattery?.id === battery.id ? "component-select-button is-selected" : "component-select-button"}
          aria-pressed={build.selectedBattery?.id === battery.id}
          onClick={() => build.setSelectedBattery(battery)}
        >{battery.name}</button>)}
        {build.selectedBattery && (
          <BatteryConfiguration
            battery={build.selectedBattery}
              evidenceRecords={build.engineeringTraceabilityRecords}
              packagingInputs={build.workhorseComparisonInputs}
              isDemoBuild={build.isDemoBuild}
            onChange={build.updateBatteryConfigurationField}
              onNavigate={onNavigate}
          />
        )}
        <h2>Select Motor</h2>
        {build.motors.map((motor) => <button
          key={motor.id}
          type="button"
          className={build.selectedMotor?.id === motor.id ? "component-select-button is-selected" : "component-select-button"}
          aria-pressed={build.selectedMotor?.id === motor.id}
          onClick={() => build.setSelectedMotor(motor)}
        >{motor.name}</button>)}
        {build.selectedMotor && (
          <MotorConfiguration
            motor={build.selectedMotor}
            evidenceRecords={build.engineeringTraceabilityRecords}
            onChange={build.updateMotorConfigurationField}
            onNavigate={onNavigate}
            isDemoBuild={build.isDemoBuild}
          />
        )}
        {build.selectedBattery && (
          <div className="battery-layout-quick-select" style={{ margin: "1rem 0", padding: "0.75rem 1rem", border: "1px solid #cbd5e1", borderRadius: "6px" }}>
            <label htmlFor="step2-battery-layout" style={{ display: "block", fontWeight: 600 }}>
              Battery Installation Location &amp; Split Layout
              <select
                id="step2-battery-layout"
                value={build.weightBalanceInputs.batteryInstallationPreset || "1-zone-underfloor"}
                onChange={(event) => build.applyBatteryLayoutPreset(event.target.value)}
                style={{ display: "block", marginTop: "0.35rem", width: "100%", maxWidth: "420px" }}
              >
                {Object.values(BATTERY_INSTALLATION_PRESETS).map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </label>
            <small>
              Packs 80 kWh and larger automatically default to a 3-zone split enclosure (Front Bay Cradle + Center Tunnel + Rear Well) so multi-zone volume is evaluated instead of a single rectangular box.
            </small>
          </div>
        )}
        <ConversionPackageGenerator
          selectedVehicle={build.selectedVehicle}
          selectedBattery={build.selectedBattery}
          selectedMotor={build.selectedMotor}
          assessment={build.compatibilityAssessment}
          estimatedRange={build.estimatedRange}
          estimatedCost={build.estimatedCost}
          rangeEstimate={build.rangeEstimate}
          conversionCostEstimate={build.conversionCostEstimate}
          onNavigate={onNavigate}
          engineeringTraceabilityRecords={build.engineeringTraceabilityRecords}
          conversionTasks={build.conversionTasks}
          onConversionTaskChange={build.updateConversionTask}
          onAddConversionTask={build.addConversionTask}
          onRemoveConversionTask={build.removeConversionTask}
          projectBom={build.projectBom}
          onProjectBomUpdate={build.updateProjectBomEntry}
          readiness={build.readinessEvaluation}
          blockers={build.projectBlockers}
          onAdvanceReadiness={build.advanceReadinessStage}
          conflictDispositions={build.conflictDispositions}
          onConflictDispositionChange={build.updateConflictDisposition}
          projectConflicts={build.projectConflicts}
          acceptanceItems={build.acceptanceItems}
          onAcceptanceItemChange={build.updateAcceptanceItem}
        />
      </>}

      {stage === "compatibility" && <>
        <EngineeringValidation assessment={assessment} recommendedActions={recommendations} onNavigate={onNavigate} />
        {compatibilityContent}
        <EngineeringRecommendations recommendations={recommendations} />
        <details open>
          <summary>Weight-balance inputs and estimate</summary>
          <WeightBalanceAnalysis inputs={build.weightBalanceInputs} onChange={build.updateWeightBalanceInput} onSelectLayoutPreset={build.applyBatteryLayoutPreset} estimate={build.weightBalanceEstimate} battery={build.selectedBattery} motor={build.selectedMotor} />
        </details>
      </>}

      {stage === "analysis" && (build.selectedBattery && build.selectedMotor
        ? <>
          <RangeCalculator
            battery={build.selectedBattery}
            inputs={build.rangeInputs}
            onChange={build.updateRangeInput}
            estimate={build.rangeEstimate}
            legacyEstimate={build.legacyRangeEstimate}
            performanceTargets={build.performanceTargets}
          />
          <ConversionCostEstimator
            battery={build.selectedBattery}
            motor={build.selectedMotor}
            inputs={build.conversionCostInputs}
            estimate={build.conversionCostEstimate}
            bomLines={build.projectBomLines}
            quotes={build.quotes}
            onChange={build.updateConversionCostInputField}
          />
        </>
        : <p>Select a battery and motor to review cost and range estimates.</p>)}

      {stage === "report" && (build.selectedBattery && build.selectedMotor
        ? <>
        <h2>Report Generation</h2>
        <label htmlFor="project-name">Project Name</label>
        <input id="project-name" value={build.projectName} onChange={(event) => build.setProjectName(event.target.value)} placeholder="Enter project name" />
        <div>
          <button onClick={onExport}>Generate Report (PDF)</button>
          <button
            type="button"
            onClick={() => {
              setShowReportPreview(true);
              setTimeout(() => window.print(), 120);
            }}
          >
            Print / Save Browser PDF
          </button>
          <button
            type="button"
            aria-expanded={showReportPreview}
            onClick={() => setShowReportPreview((visible) => !visible)}
          >
            {showReportPreview ? "Hide Report Preview" : "Preview Report"}
          </button>
          <button onClick={onSave}>{build.editingProjectId ? "Update Project" : "Save Project"}</button>
          <button onClick={onReset}>New Project</button>
        </div>
        {build.saveError && <p role="alert">{build.saveError}</p>}
        <ExecutiveSummary
          vehicle={build.selectedVehicle}
          assessment={build.compatibilityAssessment}
          estimatedRange={build.estimatedRange}
          estimatedCost={build.estimatedCost}
          conversionCostEstimate={build.conversionCostEstimate}
          selectedBattery={build.selectedBattery}
          selectedMotor={build.selectedMotor}
          performanceTargets={build.performanceTargets}
          weightBalanceEstimate={build.weightBalanceEstimate}
          rangeInputs={build.rangeInputs}
        />
        {showReportPreview && <>
          <ConversionReport projectName={build.currentBuild.name} projectStatus={build.buildReadinessStatus} buildReadinessStatus={build.buildReadinessStatus} readiness={build.readinessEvaluation} blockers={build.projectBlockers} conversionTasks={build.conversionTasks} projectBom={build.projectBom} projectBomLines={build.projectBomLines} suppliers={build.suppliers} quotes={build.quotes} engineeringTraceabilityRecords={build.engineeringTraceabilityRecords} projectId={build.projectRevision.projectUid} projectRevision={build.projectRevision.revision} revisionId={build.projectRevision.revisionId} selectedVehicle={build.selectedVehicle} selectedBattery={build.selectedBattery} selectedMotor={build.selectedMotor} estimatedRange={build.estimatedRange} batteryRangeEstimate={build.legacyRangeEstimate} rangeEstimate={build.rangeEstimate} rangeInputs={build.rangeInputs} performanceTargets={build.performanceTargets} conversionCostInputs={build.conversionCostInputs} conversionCostEstimate={build.conversionCostEstimate} estimatedCost={build.estimatedCost} assessment={build.compatibilityAssessment} weightBalanceInputs={build.weightBalanceInputs} weightBalanceEstimate={build.weightBalanceEstimate} bom={build.bom} engineeringCompletionEntries={build.engineeringCompletionEntries} />
          <details>
            <summary>Bill of materials</summary>
            <BillofMaterials bom={build.bom} />
          </details>
        </>}
      </>
        : <p>Select a battery and motor before generating a report.</p>)}
    </>
  );
}
