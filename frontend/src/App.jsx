import React, { Suspense, useEffect, useMemo, useState } from "react";
import VehicleCatalog from "./components/VehicleCatalog";
import CurrentBuildCard from "./components/CurrentBuildCard";
import BuildReadinessDashboard from "./components/BuildReadinessDashboard";
import VehicleDetailsCard from "./components/VehicleDetailsCard";
import VehiclePackagingDiagram from "./components/VehiclePackagingDiagram";
import EngineeringAdvisor from "./components/EngineeringAdvisor";
import EngineeringCompletion from "./components/EngineeringCompletion";
import EngineeringTraceabilitySummary from "./components/EngineeringTraceabilitySummary";
import ConversionCandidateRankings from "./components/ConversionCandidateRankings";
import FleetDashboard from "./components/FleetDashboard";
import ExecutiveSummary from "./components/ExecutiveSummary";
import BuildConfigurator from "./components/BuildConfigurator";
import ProjectManagementPanel from "./components/ProjectManagementPanel";
import ProjectSignIn from "./components/ProjectSignIn";
import { setAccessToken } from "./services/api";
import useVehicleCatalog from "./hooks/useVehicleCatalog";
import useBuildConfiguration from "./hooks/useBuildConfiguration";
import useProjectManagement from "./hooks/useProjectManagement";
import { loadProjectRevision } from "./services/projectConfiguration";
import "./styles.css";

const SharedProjectModules = React.lazy(() => import("./components/SharedProjectModules"));
const WORKFLOW_STAGES = [
  { id: "vehicle", label: "Vehicle Selection" },
  { id: "selection", label: "Battery & Motor Selection" },
  { id: "compatibility", label: "Compatibility Review" },
  { id: "analysis", label: "Cost & Range Analysis" },
  { id: "report", label: "Report Generation" },
];

export default function App() {
  const [activeStage, setActiveStage] = useState("vehicle");
  const [session, setSession] = useState(null);
  const [expiredOwner, setExpiredOwner] = useState(null);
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
      powerDifference: build.selectedMotor ? build.selectedMotor.power - saved.power : 0,
      torqueDifference: build.selectedMotor ? build.selectedMotor.torque - saved.torque : 0,
    } : null;
  }, [build.currentBuild, build.selectedMotor, projectManagement.selectedSavedProject]);
  const selectVehicle = (vehicle) => {
    build.selectVehicle(vehicle);
    setActiveStage("selection");
  };
  const loadDemoBuild = () => {
    build.loadDemoBuild();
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

  return (
    <div className="container">
      <h1>CEVOS Build Designer</h1>
      <p>Explore conversion planning with the 2017 Infiniti QX60 reference build or choose another vehicle.</p>
      <details>
        <summary>Fleet overview and vehicle rankings</summary>
        <FleetDashboard vehicles={catalog.allVehicles} />
        <ConversionCandidateRankings vehicles={catalog.allVehicles} />
      </details>
      {build.selectedVehicle && (
        <CurrentBuildCard build={build.currentBuild} compatibilityStatus={build.compatibility} />
      )}
      <BuildReadinessDashboard build={build} onNavigate={setActiveStage} />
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
                <EngineeringTraceabilitySummary
                  vehicle={build.selectedVehicle}
                  records={build.engineeringTraceabilityRecords}
                  onSaveEvidence={build.saveEngineeringEvidence}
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

          {build.selectedVehicle && activeStage === "analysis" && (
            <BuildConfigurator build={build} stage="analysis" />
          )}

          {build.selectedVehicle && activeStage === "report" && <>
            <BuildConfigurator
              build={build}
              stage="report"
              onExport={build.exportPDFReport}
              onSave={build.saveBuild}
              onReset={build.resetProjectForm}
            />
            <details>
              <summary>Executive summary preview</summary>
              <ExecutiveSummary
                vehicle={build.selectedVehicle}
                assessment={build.compatibilityAssessment}
                estimatedRange={build.estimatedRange}
                selectedBattery={build.selectedBattery}
                selectedMotor={build.selectedMotor}
              />
            </details>
          </>}
        </section>
      </main>

      <details>
        <summary>Saved projects and shared project data</summary>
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
        {(projectManagement.persistenceMode !== "postgres" || (session && projectManagement.apiReady)) && <>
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
          <SharedProjectModules project={projectManagement.selectedSavedProject} />
        </Suspense>
        </>}
      </details>
    </div>
  );
}
