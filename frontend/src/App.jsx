import React, { Suspense, useEffect, useMemo, useState } from "react";
import VehicleCatalog from "./components/VehicleCatalog";
import CurrentBuildCard from "./components/CurrentBuildCard";
import BuildReadinessDashboard from "./components/BuildReadinessDashboard";
import VehicleDetailsCard from "./components/VehicleDetailsCard";
import VehiclePackagingDiagram from "./components/VehiclePackagingDiagram";
import EngineeringAdvisor from "./components/EngineeringAdvisor";
import EngineeringCompletion from "./components/EngineeringCompletion";
import EngineeringTraceabilitySummary from "./components/EngineeringTraceabilitySummary";
import ExecutiveSummary from "./components/ExecutiveSummary";
import BuildConfigurator from "./components/BuildConfigurator";
import ProjectManagementPanel from "./components/ProjectManagementPanel";
import ProjectSignIn from "./components/ProjectSignIn";
import TaskExecutionWorkspace from "./components/TaskExecutionWorkspace";
import BomWorkspace from "./components/BomWorkspace";
import SupplierQuoteWorkspace from "./components/SupplierQuoteWorkspace";
import { setAccessToken } from "./services/api";
import useVehicleCatalog from "./hooks/useVehicleCatalog";
import useBuildConfiguration from "./hooks/useBuildConfiguration";
import useProjectManagement from "./hooks/useProjectManagement";
import { buildSharedProjectConfiguration, getSharedModuleConfiguration, loadProjectRevision } from "./services/projectConfiguration";
import CadPreparationWorkspace from "./components/CadPreparationWorkspace";
import GroundReferencedMeasurementWorkspace from "./components/GroundReferencedMeasurementWorkspace";
import PerformanceSimulatorWorkspace from "./components/PerformanceSimulatorWorkspace";
import "./styles.css";

const SharedProjectModules = React.lazy(() => import("./components/SharedProjectModules"));
const FleetDashboard = React.lazy(() => import("./components/FleetDashboard"));
const ConversionCandidateRankings = React.lazy(() => import("./components/ConversionCandidateRankings"));
const WORKFLOW_STAGES = [
  { id: "vehicle", label: "Vehicle Selection" },
  { id: "selection", label: "Battery & Motor Selection" },
  { id: "compatibility", label: "Compatibility Review" },
  { id: "cad", label: "3D CAD & Packaging" },
  { id: "evidence", label: "Evidence & Verification" },
  { id: "tasks", label: "Task Execution" },
  { id: "bom", label: "Line-Item BOM" },
  { id: "procurement", label: "Suppliers & Quotes" },
  { id: "analysis", label: "Cost & Range Analysis" },
  { id: "performance", label: "Performance Simulator" },
  { id: "report", label: "Report Generation" },
];

export default function App() {
  const [activeStage, setActiveStage] = useState("vehicle");
  const [session, setSession] = useState(null);
  const [expiredOwner, setExpiredOwner] = useState(null);
  const [showFleetOverview, setShowFleetOverview] = useState(false);
  const [showSavedProjects, setShowSavedProjects] = useState(false);
  const [evidenceRequirementId, setEvidenceRequirementId] = useState(null);
  const catalog = useVehicleCatalog();
  const projectManagement = useProjectManagement(session);
  const build = useBuildConfiguration({
    allVehicles: catalog.allVehicles,
    catalogVehicles: catalog.catalogVehicles,
    onSave: projectManagement.saveProject,
  });
  useEffect(() => {
    if (!session) return undefined;
    const timer = window.setTimeout(() => {
      setAccessToken(null);
      setSession(null);
      setExpiredOwner(session.userId);
    }, Math.max(0, Date.parse(session.expiresAt) - Date.now()));
    return () => window.clearTimeout(timer);
  }, [session]);

  const comparison = useMemo(() => {
    const saved = projectManagement.selectedSavedProject;
    return saved ? {
      rangeDifference: Number.isFinite(build.currentBuild.range) && Number.isFinite(saved.range)
        ? build.currentBuild.range - saved.range
        : null,
      costDifference: typeof build.currentBuild.cost === "number" && typeof saved.cost === "number"
        ? build.currentBuild.cost - saved.cost
        : null,
      powerDifference: build.selectedMotor && Number.isFinite(build.selectedMotor.power) && Number.isFinite(saved.power)
        ? build.selectedMotor.power - saved.power
        : null,
      torqueDifference: build.selectedMotor && Number.isFinite(build.selectedMotor.torque) && Number.isFinite(saved.torque)
        ? build.selectedMotor.torque - saved.torque
        : null,
    } : null;
  }, [build.currentBuild, build.selectedMotor, projectManagement.selectedSavedProject]);
  const selectVehicle = (vehicle) => {
    build.selectVehicle(vehicle);
    setActiveStage("selection");
  };
  const loadDemoBuild = (presetKey = "qx60") => {
    build.loadDemoBuild(presetKey);
    setActiveStage("selection");
  };
  const loadSavedBuild = (project) => {
    build.loadBuild(project);
    setActiveStage("selection");
  };
  const loadSavedRevision = (project, revision) => {
    build.loadBuild(loadProjectRevision(project, revision));
    setActiveStage("selection");
  };
  const navigateToStage = (destination, requirementId = null) => {
    const nextDestination = typeof destination === "object" ? destination.destination : destination;
    const nextRequirementId = typeof destination === "object" ? destination.requirementId : requirementId;
    setEvidenceRequirementId(nextDestination === "evidence" ? nextRequirementId : null);
    setActiveStage(nextDestination);
  };
  const liveCadConfiguration = useMemo(() => {
    if (!build.selectedVehicle || !build.selectedBattery || !build.selectedMotor) return null;
    const draft = {
      id: build.editingProjectId,
      projectUid: build.projectRevision.projectUid,
      name: build.projectName,
      status: build.buildReadinessStatus,
      buildReadinessStatus: build.buildReadinessStatus,
      vehicleId: String(build.selectedVehicle.id || `${build.selectedVehicle.make}-${build.selectedVehicle.model}`),
      vehicleConfiguration: build.selectedVehicle,
      batteryId: build.selectedBattery.id,
      battery: build.selectedBattery.name,
      batteryConfiguration: build.selectedBattery,
      motorId: build.selectedMotor.id,
      motor: build.selectedMotor.name,
      motorConfiguration: build.selectedMotor,
      power: build.selectedMotor.power,
      torque: build.selectedMotor.torque,
      workhorseComparisonInputs: build.workhorseComparisonInputs,
      compatibilityEngineeringInputs: build.compatibilityEngineeringInputs,
      engineeringTraceability: { schemaVersion: 1, records: build.engineeringTraceabilityRecords },
      rangeInputs: build.rangeInputs,
      conversionCostInputs: build.conversionCostInputs,
      weightBalanceInputs: build.weightBalanceInputs,
      rangeCalculation: build.rangeEstimate,
      costCalculation: build.conversionCostEstimate,
      weightBalanceCalculation: build.weightBalanceEstimate,
      compatibilityCalculation: build.compatibilityAssessment,
    };
    const shared = buildSharedProjectConfiguration(draft, {
      projectId: build.projectRevision.projectUid || draft.projectUid || "live-cad-workspace",
      revision: build.projectRevision.revision || 1,
      revisionId: build.projectRevision.revisionId || null,
    });
    return getSharedModuleConfiguration({
      ...draft,
      sharedConfiguration: shared,
    }, "cad-workspace");
  }, [build]);
  const activeProject = projectManagement.projects.find((project) => (
    build.projectRevision.projectUid
      ? project.projectUid === build.projectRevision.projectUid
      : build.editingProjectId != null && String(project.id) === String(build.editingProjectId)
  ));

  return (
    <div className="container">
      <header className="app-header">
        <div className="app-header-brand">
          <h1>CEVOS</h1>
          <span>Build Designer</span>
        </div>
        <div className="app-header-actions">
          <button
            type="button"
            aria-expanded={showFleetOverview}
            aria-controls="fleet-overview-drawer"
            onClick={() => setShowFleetOverview((visible) => !visible)}
          >
            Fleet Overview
          </button>
          <button
            type="button"
            aria-expanded={showSavedProjects}
            aria-controls="saved-projects-drawer"
            onClick={() => setShowSavedProjects((visible) => !visible)}
          >
            Saved projects and shared project data
          </button>
        </div>
      </header>
      <p className="app-header-intro">Explore conversion planning with the 2017 Infiniti QX60 reference build or choose another vehicle.</p>
      {build.isDemoBuild && (
        <p className="sample-demo-banner" role="status">
          Sample Demo Build: Hypothetical {build.selectedVehicle ? (build.selectedVehicle.year + " " + build.selectedVehicle.make + " " + build.selectedVehicle.model) : "2017 Infiniti QX60"} conversion demonstrating end-to-end C-EVOS planning.
        </p>
      )}
      {showFleetOverview && (
        <section id="fleet-overview-drawer" className="app-drawer" aria-label="Fleet Overview">
          <header>
            <h2>Fleet Overview</h2>
            <button type="button" onClick={() => setShowFleetOverview(false)}>Close</button>
          </header>
          <Suspense fallback={<p>Loading fleet overview...</p>}>
            <FleetDashboard vehicles={catalog.allVehicles} />
            <ConversionCandidateRankings vehicles={catalog.allVehicles} />
          </Suspense>
        </section>
      )}
      {showSavedProjects && (
        <section id="saved-projects-drawer" className="app-drawer" aria-label="Saved projects and shared project data">
          <header>
            <h2>Saved Projects & Account</h2>
            <button type="button" onClick={() => setShowSavedProjects(false)}>Close</button>
          </header>
          {expiredOwner && !session && (
            <p role="alert">Your session expired. Sign in again to save your current work.</p>
          )}
          {projectManagement.persistenceMode === "postgres" && (
            <ProjectSignIn
              authenticated={Boolean(session)}
              onSignIn={(next) => {
                if (expiredOwner && expiredOwner !== next.userId) {
                  if (!window.confirm("Signing in as another user will discard the previous user's unsaved build. Continue?")) return;
                  build.resetProjectForm();
                  build.selectVehicle(null);
                  setActiveStage("vehicle");
                }
                setAccessToken(next.accessToken);
                setSession(next);
                setExpiredOwner(null);
              }}
              onSignOut={() => {
                if (!window.confirm("Sign out? Unsaved project changes will be discarded.")) return;
                setAccessToken(null);
                setSession(null);
                setExpiredOwner(null);
                build.resetProjectForm();
                build.selectVehicle(null);
                setActiveStage("vehicle");
              }}
            />
          )}
          {session && projectManagement.persistenceMode === "postgres" && !projectManagement.apiReady
            && <p role="status">{projectManagement.persistenceError || "Loading project storage..."}</p>}
          {(projectManagement.persistenceMode !== "postgres" || (session && projectManagement.apiReady)) && (
            <>
              <ProjectManagementPanel
                projects={projectManagement.projects}
                selectedProjectId={projectManagement.selectedSavedProjectId}
                setSelectedProjectId={projectManagement.setSelectedSavedProjectId}
                selectedProject={projectManagement.selectedSavedProject}
                comparison={comparison}
                currentBuild={build.currentBuild}
                onLoad={loadSavedBuild}
                onEdit={loadSavedBuild}
                onLoadRevision={loadSavedRevision}
                onDelete={projectManagement.deleteProject}
                onClear={projectManagement.clearProjects}
                persistenceError={projectManagement.persistenceError}
                persistenceMode={projectManagement.persistenceMode}
                onImportLocal={projectManagement.importLocalProjects}
                localImportCount={projectManagement.localImportCount}
              />
              <Suspense fallback={<p>Loading shared project configuration...</p>}>
                <SharedProjectModules project={projectManagement.selectedSavedProject} onNavigate={setActiveStage} />
              </Suspense>
            </>
          )}
        </section>
      )}
      {build.selectedVehicle && (
        <div className="current-build-summary">
          <CurrentBuildCard build={build.currentBuild} compatibilityStatus={build.compatibility} isDemoBuild={build.isDemoBuild} />
        </div>
      )}
      <BuildReadinessDashboard
        build={build}
        onNavigate={navigateToStage}
        revisionHistory={activeProject?.revisionHistory ?? []}
      />
      <div className="app-layout">
      <nav aria-label="Build workflow" className="build-workflow-nav">
        {WORKFLOW_STAGES.map((stage, index) => (
          <button
            key={stage.id}
            type="button"
            aria-current={activeStage === stage.id ? "step" : undefined}
            onClick={() => setActiveStage(stage.id)}
          >
            {index + 1}. {stage.label}
          </button>
        ))}
      </nav>

      <main>
        <section aria-labelledby={`workflow-${activeStage}`}>
          <h2 id={`workflow-${activeStage}`}>
            {WORKFLOW_STAGES.find((stage) => stage.id === activeStage)?.label}
          </h2>

          {activeStage === "vehicle" && <>
            <VehicleCatalog
              filteredVehicles={catalog.filteredVehicles}
              catalogSource={catalog.catalogSource}
              searchTerm={catalog.searchTerm}
              setSearchTerm={catalog.setSearchTerm}
              setImportedVehicles={catalog.setImportedVehicles}
              onSelectVehicle={selectVehicle}
              onLoadDemo={loadDemoBuild}
            />
            {build.selectedVehicle && (
              <details>
                <summary>Vehicle specifications</summary>
                <VehicleDetailsCard vehicle={build.selectedVehicle} />
              </details>
            )}
          </>}

          {activeStage !== "vehicle" && !build.selectedVehicle && (
            <p>Select a vehicle to continue.</p>
          )}

          {build.selectedVehicle && activeStage === "selection" && (
            <BuildConfigurator build={build} stage="selection" onNavigate={setActiveStage} />
          )}

          {build.selectedVehicle && activeStage === "compatibility" && <>
            <BuildConfigurator
              build={build}
              stage="compatibility"
              compatibilityContent={<>
                <EngineeringCompletion
                  entries={build.engineeringCompletionEntries}
                  enabled={Boolean(build.completionContextKey)}
                  onChange={build.updateEngineeringCompletionEntry}
                  evidenceContext={{
                    vehicle: build.selectedVehicle,
                    battery: build.selectedBattery,
                    motor: build.selectedMotor,
                    weightBalanceInputs: build.weightBalanceInputs,
                    conversionCostInputs: build.conversionCostInputs,
                  }}
                />
              </>}
            />
            <details>
              <summary>Engineering review inputs and context</summary>
              <EngineeringAdvisor
                assessment={build.compatibilityAssessment}
                estimatedRange={build.estimatedRange}
                estimatedCost={build.estimatedCost}
                vehicle={build.selectedVehicle}
                engineeringInputs={build.compatibilityEngineeringInputs}
                onEngineeringInputChange={build.updateCompatibilityEngineeringInput}
              />
            </details>
            <details>
              <summary>Vehicle packaging diagram</summary>
              <VehiclePackagingDiagram vehicle={build.selectedVehicle} />
            </details>
          </>}

          {build.selectedVehicle && activeStage === "cad" && (
            liveCadConfiguration ? (
              <CadPreparationWorkspace
                configuration={liveCadConfiguration}
                weightBalanceInputs={build.weightBalanceInputs}
                weightBalanceEstimate={build.weightBalanceEstimate}
                onPlacementChange={build.updateCadPlacement}
                onReviewEvidence={() => navigateToStage("evidence")}
                onEditManualInputs={() => navigateToStage("compatibility")}
              />
            ) : (
              <p>Select a vehicle, battery, and motor before opening the 3D CAD &amp; Packaging workspace.</p>
            )
          )}
                    {build.selectedVehicle && activeStage === "cad" && (
            <GroundReferencedMeasurementWorkspace />
          )}

          {build.selectedVehicle && activeStage === "tasks" && (
            <TaskExecutionWorkspace
              tasks={build.conversionTasks}
              evidenceRecords={build.engineeringTraceabilityRecords}
              bom={build.projectBom}
              readiness={build.readinessEvaluation}
              blockers={build.projectBlockers}
              onUpdateTask={build.updateConversionTask}
              onAddTask={build.addConversionTask}
              onRemoveTask={build.removeConversionTask}
              onNavigate={(destination) => {
                if (destination === "evidence") setActiveStage("evidence");
                else if (destination === "bom") setActiveStage("bom");
                else setActiveStage("report");
              }}
            />
          )}

          {build.selectedVehicle && activeStage === "evidence" && (
            <EngineeringTraceabilitySummary
              vehicle={build.selectedVehicle}
              records={build.engineeringTraceabilityRecords}
              onSaveEvidence={build.saveEngineeringEvidence}
              initialRequirementId={evidenceRequirementId}
            />
          )}

          {build.selectedVehicle && activeStage === "bom" && (
            <BomWorkspace
              items={build.projectBomLines}
              suppliers={build.suppliers}
              quotes={build.quotes}
              tasks={build.conversionTasks}
              evidenceRecords={build.engineeringTraceabilityRecords}
              onUpdateLine={build.updateProjectBomLine}
              onAddLine={build.addProjectBomLine}
              onRemoveLine={build.removeProjectBomLine}
              onUpdateQuote={build.updateQuote}
              onAddSupplier={build.addSupplier}
              onUpdateSupplier={build.updateSupplier}
              onAddQuote={build.addQuote}
              onSyncCosts={(categoryTotals) => {
                Object.entries(categoryTotals).forEach(([catId, total]) => {
                  build.updateConversionCostInputField(`lineItems.${catId}.expected`, total);
                });
              }}
              onNavigate={(destination) => {
                if (destination === "procurement") setActiveStage("procurement");
                else if (destination === "tasks") setActiveStage("tasks");
                else if (destination === "evidence") setActiveStage("evidence");
                else setActiveStage("report");
              }}
            />
          )}

          {build.selectedVehicle && activeStage === "procurement" && (
            <SupplierQuoteWorkspace
              suppliers={build.suppliers}
              quotes={build.quotes}
              bomLines={build.projectBomLines}
              tasks={build.conversionTasks}
              evidenceRecords={build.engineeringTraceabilityRecords}
              onUpdateSupplier={build.updateSupplier}
              onAddSupplier={build.addSupplier}
              onRemoveSupplier={build.removeSupplier}
              onUpdateQuote={build.updateQuote}
              onAddQuote={build.addQuote}
              onRemoveQuote={build.removeQuote}
              onUpdateBomLine={build.updateProjectBomLine}
              onAddBomLine={build.addProjectBomLine}
              onNavigate={(destination) => {
                if (destination === "bom") setActiveStage("bom");
                else if (destination === "tasks") setActiveStage("tasks");
                else if (destination === "evidence") setActiveStage("evidence");
                else setActiveStage("report");
              }}
            />
          )}

          {build.selectedVehicle && activeStage === "analysis" && (
            <BuildConfigurator build={build} stage="analysis" />
          )}

          {build.selectedVehicle && activeStage === "performance" && (
            <PerformanceSimulatorWorkspace
              rangeInputs={build.rangeInputs}
              vehicle={build.selectedVehicle}
              battery={build.selectedBattery}
              motor={build.selectedMotor}
              weightBalanceEstimate={build.weightBalanceEstimate}
              performanceTargets={build.performanceTargets}
              onUpdatePerformanceTarget={build.updatePerformanceTarget}
            />
          )}

          {build.selectedVehicle && activeStage === "report" && <>
            <BuildConfigurator
              build={build}
              stage="report"
              onExport={build.exportPDFReport}
              onSave={build.saveBuild}
              onReset={() => {
                build.resetProjectForm();
                setActiveStage("vehicle");
              }}
            />
          </>}
        </section>
      </main>
      </div>
      <footer className="site-disclaimer">
        Planning outputs are hypothetical and user-entered; they are not engineering approval, fitment validation, safety approval, or a production conversion package.
      </footer>
    </div>
  );
}
