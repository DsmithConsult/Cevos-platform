import { useEffect, useMemo, useState } from "react";
import {
  buildSharedProjectConfiguration,
  getSharedModuleConfiguration,
  loadProjectRevision,
  SHARED_PROJECT_MODULES,
} from "../services/projectConfiguration";

const formatRevision = (project) => `Revision ${project.revision || 1}`;

export default function SharedProjectModules({ project }) {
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

  const downloadConfiguration = () => {
    const blob = new Blob([JSON.stringify(selectedProject.sharedConfiguration, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${selectedProject.projectUid}-r${selectedProject.revision}-configuration.json`;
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
        Module consumers read the same saved revision. CAD and Performance Simulator surfaces are not yet
        implemented; their shared configuration contracts below are ready for those modules.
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
            ? "CAD inputs: vehicle exterior dimensions, measured pack envelope, battery dimensions and mass, and component references."
            : "Simulator inputs: vehicle and powertrain references, range assumptions, and saved range calculations."}
        </p>
      )}
      <details>
        <summary>View {module.label} shared configuration payload</summary>
        <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
          {JSON.stringify(moduleConfiguration, null, 2)}
        </pre>
      </details>
      <button type="button" onClick={downloadConfiguration}>Export shared configuration JSON</button>
    </section>
  );
}
