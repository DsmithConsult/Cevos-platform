import { getUniquePresentationItems } from "./EngineeringValidation";

export default function EngineeringRecommendations({
  recommendations,
}) {
  const actions = getUniquePresentationItems(recommendations);

  return (
    <details>
      <summary>Recommended Actions ({actions.length})</summary>
      {actions.length
        ? <ol>{actions.map((item) => <li key={item}>{item}</li>)}</ol>
        : <p>No separate recommended actions.</p>}
    </details>
  );
}