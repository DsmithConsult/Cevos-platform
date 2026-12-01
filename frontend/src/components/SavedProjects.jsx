export default function SavedProjects({
  projects,
  clearProjects,
  onLoadProject,
  onDeleteProject,
  onEditProject,
  onLoadRevision,
}) {
  return (
    <>
      <hr />

      <h2>Saved Projects</h2>

      <button
        onClick={clearProjects}
        style={{
          marginBottom: "20px",
          padding: "8px 12px",
          marginRight: "10px",
        }}
      >
        Clear Projects
      </button>

      {projects.map((project) => (
        <div
          key={project.id}
          style={{
            border: "1px solid #333",
            borderRadius: "8px",
            padding: "1rem",
            marginBottom: "1rem",
          }}
        >
          <h3>{project.name}</h3>

          <p>
            <strong>Project Stage:</strong> {project.buildReadinessStatus || "Research Phase"}
          </p>

          <p>
            <strong>Battery:</strong> {project.battery}
          </p>

          <p>
            <strong>Motor:</strong> {project.motor}
          </p>

          <p>
            <strong>Range:</strong> {Number.isFinite(project.range) ? `${project.range} miles` : "Not available"}
          </p>

          <p>
            <strong>Cost:</strong> {project.cost === null || project.cost === undefined
              ? "Not available (estimate incomplete or invalid)"
              : `$${project.cost.toLocaleString()}`}
          </p>
          <p>
            <strong>Project ID:</strong> <code>{project.projectUid || project.id}</code>
          </p>
          <p>
            <strong>Current revision:</strong> {project.revision || "Legacy"} ({project.revisionId || "not revisioned"})
          </p>

          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <button onClick={() => onLoadProject(project)}>Load</button>
            <button onClick={() => onEditProject(project)}>Edit</button>
            <button onClick={() => onDeleteProject(project.id)}>Delete</button>
          </div>
          {project.revisionHistory?.length > 0 && (
            <details>
              <summary>Revision history ({project.revisionHistory.length})</summary>
              <ol>
                {[...project.revisionHistory].reverse().map((revision) => (
                  <li key={revision.revisionId}>
                    Revision {revision.revision} — {new Date(revision.savedAt).toLocaleString()}
                    {" — "}{revision.changeSummary}
                    <ul>
                      {(revision.changes || []).map((change) => (
                        <li key={`${revision.revisionId}-${change.path}`}>{change.path}</li>
                      ))}
                    </ul>
                    <button type="button" onClick={() => onLoadRevision(project, revision.revision)}>
                      Load revision {revision.revision}
                    </button>
                  </li>
                ))}
              </ol>
            </details>
          )}
        </div>
      ))}
    </>
  );
}