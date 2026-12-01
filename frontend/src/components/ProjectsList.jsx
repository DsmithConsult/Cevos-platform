export default function ProjectsList({ projects }) {
  if (!projects.length) {
    return null;
  }

  return (
    <section className="results">
      <h2>Projects</h2>

      {projects.map((project) => (
        <div key={project.id} style={{ marginBottom: "1rem" }}>
          <strong>#{project.id} {project.name}</strong>
          <div>Range: {Number.isFinite(project.estimatedRangeMiles) ? `${project.estimatedRangeMiles} mi` : "Not available"}</div>
          <div>Cost: {project.estimatedCost === null || project.estimatedCost === undefined
            ? "Not available (estimate incomplete or invalid)"
            : `$${Number(project.estimatedCost).toLocaleString()}`}</div>
        </div>
      ))}
    </section>
  );
}
