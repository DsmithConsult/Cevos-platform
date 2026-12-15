export default function CurrentBuildCard({ build, compatibilityStatus, isDemoBuild = false }) {
  return (
    <section className="results" aria-labelledby="current-build-heading">
      <h2 id="current-build-heading">Current Build</h2>
      {isDemoBuild && <span className="sample-baseline-badge">Sample Baseline</span>}
      <p><strong>Name:</strong> {build.name}</p>
      <p><strong>Compatibility Status:</strong> {compatibilityStatus || "Additional inputs required"}</p>
      <p><strong>Vehicle:</strong> {build.vehicle}</p>
      <p><strong>Battery:</strong> {build.battery}</p>
      <p><strong>Motor:</strong> {build.motor}</p>
      <p><strong>Estimated Range:</strong> {build.range === null || build.range === undefined ? "Additional inputs required" : `${build.range} miles`}</p>
      <p><strong>Estimated Cost:</strong> {build.cost === null ? "Additional inputs required" : `$${build.cost.toLocaleString()}`}</p>
    </section>
  );
}
