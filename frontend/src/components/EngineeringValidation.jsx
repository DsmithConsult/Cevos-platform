const normalizeItem = (item) => item.trim().replace(/\s+/g, " ").toLocaleLowerCase();

export const getUniquePresentationItems = (items = [], excludedItems = []) => {
  const excluded = new Set(excludedItems.filter((item) => typeof item === "string").map(normalizeItem));
  const seen = new Set(excluded);
  return items.filter((item) => {
    if (typeof item !== "string" || !item.trim()) return false;
    const key = normalizeItem(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

export default function EngineeringValidation({ assessment, recommendedActions = [] }) {
  const missingEvidence = getUniquePresentationItems(assessment?.missingEvidence || []);
  const hardConflicts = getUniquePresentationItems(assessment?.hardConflicts || []);
  const findings = getUniquePresentationItems(
    [...(assessment?.findings || []), ...hardConflicts],
    missingEvidence,
  );
  const notAssessed = getUniquePresentationItems(
    assessment?.notAssessed || [],
    [...findings, ...missingEvidence],
  );
  const basis = getUniquePresentationItems(
    assessment?.basis || [],
    [...findings, ...missingEvidence, ...notAssessed],
  );
  const actions = getUniquePresentationItems(
    recommendedActions,
    [...findings, ...missingEvidence, ...notAssessed, ...basis],
  );

  return (
    <section aria-labelledby="compatibility-summary-heading">
      <h2 id="compatibility-summary-heading">Compatibility Summary</h2>
      <dl>
        <dt>Screening Status</dt>
        <dd>{assessment?.label || "Additional inputs required"}</dd>
        <dt>Finding Count</dt>
        <dd>{findings.length}</dd>
        <dt>Missing Evidence Count</dt>
        <dd>{missingEvidence.length}</dd>
        <dt>Recommended Action Count</dt>
        <dd>{actions.length}</dd>
      </dl>

      <details>
        <summary>Findings ({findings.length})</summary>
        {findings.length
          ? <ul>{findings.map((item) => <li key={item}>{item}</li>)}</ul>
          : <p>No separate findings.</p>}
      </details>
      <details>
        <summary>Missing Evidence ({missingEvidence.length})</summary>
        {missingEvidence.length
          ? <ul>{missingEvidence.map((item) => <li key={item}>{item}</li>)}</ul>
          : <p>No missing evidence was identified.</p>}
      </details>
      <details>
        <summary>Screening Basis</summary>
        {basis.length
          ? <ul>{basis.map((item) => <li key={item}>{item}</li>)}</ul>
          : <p>No screening basis is available yet.</p>}
        {notAssessed.length > 0 && (
          <>
            <h3>Not Assessed</h3>
            <ul>{notAssessed.map((item) => <li key={item}>{item}</li>)}</ul>
          </>
        )}
        <p>{assessment?.disclaimer || "Preliminary screening only. This is not engineering validation or approval."}</p>
      </details>
    </section>
  );
}