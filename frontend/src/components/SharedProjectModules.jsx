import { useEffect, useMemo, useState } from "react";
import {
  buildCadPreparationExport,
  buildSharedProjectConfiguration,
  getSharedModuleConfiguration,
  loadProjectRevision,
  SHARED_PROJECT_MODULES,
  validateCadPreparationExport,
} from "../services/projectConfiguration";
import CadPreparationWorkspace from "./CadPreparationWorkspace";

const formatRevision = (project) => `Revision ${project.revision || 1}`;

export default function SharedProjectModules({ project, onNavigate }) {
  const [moduleId, setModuleId] = useState("cad-workspace");
  const [revision, setRevision] = useState(project?.revision || 1);
  useEffect(() => {
    setRevision(project?.revision || 1);
  }, [project?.id, project?.revision]);

  const selectedProject = useMemo(() => {
    if (!project) return null;
    if ((project.revision || 1) === revision && project.sharedConfiguration) return project;
    if (project.revisionHistory?.some((entry) => entry.revision === revision)) {
      return loadProjectRevision(project, revision);
    }
    return {
      ...project,
      revision: 1,
      projectUid: project.projectUid || project.id,
      sharedConfiguration: buildSharedProjectConfiguration(project, {
        projectId: project.projectUid || project.id,
        revision: 1,
        revisionId: project.revisionId || null,
      }),
    };
  }, [project, revision]);
  const module = SHARED_PROJECT_MODULES.find((item) => item.id === moduleId);
  const moduleConfiguration = selectedProject
    ? getSharedModuleConfiguration(selectedProject, moduleId)
    : null;

  const cadExportValidation = moduleId === "cad-workspace"
    ? validateCadPreparationExport(moduleConfiguration)
    : null;

  const downloadConfiguration = () => {
    const payload = moduleId === "cad-workspace"
      ? buildCadPreparationExport(moduleConfiguration)
      : selectedProject.sharedConfiguration;
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${selectedProject.projectUid}-r${selectedProject.revision}-${moduleId === "cad-workspace" ? "cad-preparation" : "configuration"}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (!project) {
    return (
      <section aria-labelledby="shared-project-heading">
        <h2 id="shared-project-heading">Shared Project Configuration</h2>
        <p>Save a project to make its vehicle, components, assumptions, and calculation results available to application modules.</p>
      </section>
    );
  }

  return (
    <section aria-labelledby="shared-project-heading">
      <h2 id="shared-project-heading">Shared Project Configuration</h2>
      <p>
        Active project <strong>{project.name}</strong> · ID <code>{project.projectUid || project.id}</code> ·
        {" "}{formatRevision(selectedProject)} · revision ID <code>{selectedProject.revisionId || "Legacy revision"}</code>
      </p>
      <p>
        Module configuration views read the same saved project revision.
      </p>
      <label>
        Project revision
        <select
          aria-label="Shared project revision"
          value={revision}
          onChange={(event) => setRevision(Number(event.target.value))}
        >
          {project.revisionHistory?.length
            ? [...project.revisionHistory].reverse().map((entry) => (
            <option key={entry.revisionId} value={entry.revision}>
              Revision {entry.revision} — {new Date(entry.savedAt).toLocaleString()}
            </option>
            ))
            : <option value={1}>Legacy saved configuration (revision history not recorded)</option>}
        </select>
      </label>
      <label>
        Module configuration view
        <select
          aria-label="Shared project module"
          value={moduleId}
          onChange={(event) => setModuleId(event.target.value)}
        >
          {SHARED_PROJECT_MODULES.map((item) => (
            <option key={item.id} value={item.id}>{item.label}</option>
          ))}
        </select>
      </label>
      <p>
        {module.label} reads project <code>{moduleConfiguration.projectId}</code>, revision
        {" "}<strong>{moduleConfiguration.revision}</strong>, revision ID
        {" "}<code>{moduleConfiguration.revisionId || "Legacy revision"}</code>.
      </p>
      {(moduleId === "cad-workspace" || moduleId === "performance-simulator") && (
        <p>
          {moduleId === "cad-workspace"
            ? "CAD preparation only. Vehicle reference dimensions are not donor-specific. Donor geometry is unavailable and fitment has not been assessed."
            : "Simulator inputs: vehicle and powertrain references, range assumptions, and saved range calculations."}
        </p>
      )}
      {moduleId === "cad-workspace" && (
        <CadPreparationWorkspace
          key={selectedProject.revisionId || selectedProject.revision}
          configuration={moduleConfiguration}
          initialWeightBalanceInputs={selectedProject.weightBalanceInputs}
          onReviewEvidence={(requirementId) => onNavigate?.("evidence", requirementId)}
        />
      )}
      {cadExportValidation && (
        <section className="cad-export-notice" aria-label="CAD export readiness">
          <strong>Planning handoff: Fitment not performed</strong>
          <p>
            Export is allowed only as a preparation package. It does not establish donor fitment or approval.
            {cadExportValidation.missingData.length > 0
              ? ` ${cadExportValidation.missingData.length} missing data item${cadExportValidation.missingData.length === 1 ? "" : "s"} remain.`
              : " No listed donor or packaging gaps remain."}
          </p>
        </section>
      )}
      <details>
        <summary>View {module.label} shared configuration payload</summary>
        <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
          {JSON.stringify(moduleConfiguration, null, 2)}
        </pre>
      </details>
      <button type="button" onClick={downloadConfiguration}>
        {moduleId === "cad-workspace" ? "Export CAD preparation JSON" : "Export shared configuration JSON"}
      </button>
    </section>
  );
}
