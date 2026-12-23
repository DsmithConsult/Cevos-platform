import { useState } from "react";
import {
  calculateConversionCostScenarios,
  COST_CATEGORIES,
  VEHICLE_CLASSES,
} from "../services/conversionCostCalculator";
import { mapBomLinesToCostCategories } from "../services/conversionCostCalculator";

const scenarioLabels = [
  ["low", "Low"],
  ["expected", "Expected"],
  ["high", "High"],
];

const formatCurrency = (value) => `$${Math.round(value).toLocaleString("en-US")}`;
const getLaborPath = (categoryId) => categoryId === "installationLabor"
  ? "installationHours"
  : "controlIntegrationHours";

export default function ConversionCostEstimator({
  battery,
  motor,
  inputs,
  estimate,
  bomLines = [],
  quotes = [],
  onChange,
}) {
  const [showCostInputs, setShowCostInputs] = useState(false);
  const [bomApplied, setBomApplied] = useState(false);
  const bomCategoryTotals = mapBomLinesToCostCategories(bomLines);
  const mappedCategories = Object.entries(bomCategoryTotals).filter(([, total]) => Number(total) > 0);
  const bomHardwareTotal = mappedCategories.reduce((sum, [, total]) => sum + Number(total), 0);
  const projectedHardwareTotal = mappedCategories.reduce((sum, [catId]) => {
    const val = Number(inputs?.lineItems?.[catId]?.expected);
    return sum + (Number.isFinite(val) ? val : 0);
  }, 0);
  const hardwareVariance = bomHardwareTotal - projectedHardwareTotal;
  const pricedQuotesCount = quotes.filter((q) => Number.isFinite(Number(q.amount)) && Number(q.amount) > 0).length;
  const costs = estimate ?? calculateConversionCostScenarios(inputs, {
    usableCapacityKWh: battery?.usableCapacityKWh,
  });
  const directCostCategories = COST_CATEGORIES.filter((category) => !category.laborProfile);
  const laborCostCategories = COST_CATEGORIES.filter((category) => category.laborProfile);
  const expectedScenario = costs.scenarios.expected;

  return (
    <section className="conversion-cost-estimator" aria-labelledby="conversion-cost-heading">
      <div className="conversion-cost-header">
        <div>
          <p className="conversion-cost-eyebrow">Build Economics</p>
          <h2 id="conversion-cost-heading">Conversion Cost Calculator</h2>
        </div>
        <span className="conversion-cost-total">
          {expectedScenario.complete && costs.errors.length === 0
            ? formatCurrency(expectedScenario.total)
            : `${costs.errors.length ? "Invalid" : "Incomplete"} — ${formatCurrency(expectedScenario.knownSubtotal)} priced subtotal`}
        </span>
      </div>
      <p>
        Current configuration: {battery?.chemistry || "chemistry unknown"} / {battery?.capacity ?? "unknown"} kWh nominal;
        {" "}{battery?.usableCapacityKWh ?? "unknown"} kWh usable. Battery and motor catalog prices, when
        present, are estimates unless explicitly marked as supplier quotes. The $15,000 objective is a
        comparison target, not a calculator constraint.
      </p>

      {bomHardwareTotal > 0 && (
        <div className="panel" aria-label="BOM and supplier quotes vs projected cost" style={{ marginBottom: "1rem", borderLeft: "4px solid #38bdf8" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem" }}>
            <div>
              <strong>BOM & Supplier Quotes vs. Projected Cost</strong>
              <p className="field-note" style={{ margin: "0.25rem 0 0" }}>
                BOM / Quoted hardware across {mappedCategories.length} categories: <strong>{formatCurrency(bomHardwareTotal)}</strong>
                {" "}vs. current projected baseline: <strong>{formatCurrency(projectedHardwareTotal)}</strong>
                {" "}({hardwareVariance === 0
                  ? "exact match"
                  : `${hardwareVariance > 0 ? "+" : "-"}${formatCurrency(Math.abs(hardwareVariance))} ${hardwareVariance > 0 ? "over" : "under"} projection`})
                {pricedQuotesCount > 0 ? ` · ${pricedQuotesCount} priced supplier quote(s) active` : ""}.
              </p>
            </div>
            {onChange && (
              <button
                type="button"
                onClick={() => {
                  mappedCategories.forEach(([catId, total]) => {
                    const rounded = Number(Number(total).toFixed(2));
                    onChange(`lineItems.${catId}.expected`, rounded);
                    const currentLow = inputs?.lineItems?.[catId]?.low;
                    const currentHigh = inputs?.lineItems?.[catId]?.high;
                    const nextLow = currentLow == null || currentLow === "" || Number(currentLow) > rounded
                      ? Number((rounded * 0.9).toFixed(2))
                      : Number(currentLow);
                    const nextHigh = currentHigh == null || currentHigh === "" || Number(currentHigh) < rounded
                      ? Number((rounded * 1.15).toFixed(2))
                      : Number(currentHigh);
                    onChange(`lineItems.${catId}.low`, nextLow);
                    onChange(`lineItems.${catId}.high`, nextHigh);
                  });
                  setBomApplied(true);
                }}
              >
                {bomApplied ? "Applied BOM & Quotes to Projection" : "Apply BOM & Quotes to Cost Projection"}
              </button>
            )}
          </div>
        </div>
      )}

      <button
        type="button"
        aria-expanded={showCostInputs}
        onClick={() => setShowCostInputs((current) => !current)}
      >
        {showCostInputs ? "Hide cost inputs and assumptions" : "Edit cost inputs and assumptions"}
      </button>
      {showCostInputs && <>
          <label>
            Vehicle class for labor assumptions
            <select
              aria-label="Vehicle class for cost assumptions"
              value={inputs.vehicleClass}
              onChange={(event) => onChange("vehicleClass", event.target.value)}
            >
              {VEHICLE_CLASSES.map(({ id, label }) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </select>
          </label>

          <details>
            <summary>Edit vehicle-class labor and integration assumptions</summary>
            <p>
              Enter class-specific hours and hourly rates; labor costs are calculated as hours × rate.
              Empty hours or rates remain unknown, not zero.
            </p>
            <div className="conversion-cost-grid">
              {scenarioLabels.map(([scenario, label]) => (
                <label key={`rate-${scenario}`}>
                  {label} labor rate (USD/hour)
                  <input
                    aria-label={`${label} labor rate (USD/hour)`}
                    type="number"
                    min="0"
                    step="any"
                    value={inputs.laborRates[scenario] ?? ""}
                    onChange={(event) => onChange(
                      `laborRates.${scenario}`,
                      event.target.value === "" ? null : Number(event.target.value),
                    )}
                  />
                </label>
              ))}
            </div>
            <div className="conversion-cost-grid">
              {laborCostCategories.map((category) => {
                const hoursPath = getLaborPath(category.id);
                return scenarioLabels.map(([scenario, label]) => (
                  <label key={`${category.id}-${scenario}`}>
                    {label} {category.label} hours ({inputs.vehicleClass})
                    <input
                      aria-label={`${label} ${category.label} hours (${inputs.vehicleClass})`}
                      type="number"
                      min="0"
                      step="any"
                      value={inputs.classProfiles[inputs.vehicleClass][hoursPath][scenario] ?? ""}
                      onChange={(event) => onChange(
                        `classProfiles.${inputs.vehicleClass}.${hoursPath}.${scenario}`,
                        event.target.value === "" ? null : Number(event.target.value),
                      )}
                    />
                  </label>
                ));
              })}
            </div>
          </details>

          <h3>Component cost breakdown</h3>
          <p>Enter low, expected, and high amounts for each item. Quoted values require source details and are not independently verified.</p>
          <div className="conversion-cost-grid">
            {directCostCategories.map((category) => {
              const line = inputs.lineItems[category.id];
              return (
                <article key={category.id} className="conversion-cost-card">
                  <h4>{category.label}</h4>
                  <label>
                    Pricing basis
                    <select
                      aria-label={`${category.label} pricing basis`}
                      value={line.pricingStatus}
                      onChange={(event) => onChange(
                        `lineItems.${category.id}.pricingStatus`,
                        event.target.value,
                      )}
                    >
                      <option value="estimate">Estimate / planning assumption</option>
                      <option value="supplier-quote">Supplier quote (user-entered)</option>
                    </select>
                  </label>
                  {scenarioLabels.map(([scenario, label]) => (
                    <label key={`${category.id}-${scenario}`}>
                      {label} cost (USD)
                      <input
                        aria-label={`${category.label} ${label} cost (USD)`}
                        type="number"
                        min="0"
                        step="any"
                        value={line[scenario] ?? ""}
                        onChange={(event) => onChange(
                          `lineItems.${category.id}.${scenario}`,
                          event.target.value === "" ? null : Number(event.target.value),
                        )}
                      />
                    </label>
                  ))}
                  {line.pricingStatus === "supplier-quote" && <>
                    <label>
                      Supplier
                      <input
                        aria-label={`${category.label} supplier`}
                        value={line.supplierName}
                        onChange={(event) => onChange(`lineItems.${category.id}.supplierName`, event.target.value)}
                      />
                    </label>
                    <label>
                      Quote reference
                      <input
                        aria-label={`${category.label} quote reference`}
                        value={line.quoteReference}
                        onChange={(event) => onChange(`lineItems.${category.id}.quoteReference`, event.target.value)}
                      />
                    </label>
                    <label>
                      Quote date
                      <input
                        aria-label={`${category.label} quote date`}
                        type="date"
                        value={line.quotedAt}
                        onChange={(event) => onChange(`lineItems.${category.id}.quotedAt`, event.target.value)}
                      />
                    </label>
                    <label>
                      Quote source URL (HTTPS)
                      <input
                        aria-label={`${category.label} quote source URL`}
                        type="url"
                        value={line.sourceUrl}
                        onChange={(event) => onChange(`lineItems.${category.id}.sourceUrl`, event.target.value)}
                      />
                    </label>
                  </>}
                  <label>
                    Notes
                    <textarea
                      aria-label={`${category.label} cost notes`}
                      value={line.notes}
                      onChange={(event) => onChange(`lineItems.${category.id}.notes`, event.target.value)}
                    />
                  </label>
                  <small>
                    {line.pricingStatus === "supplier-quote"
                      ? `Expected amount is a supplier quote${line.supplierName ? ` from ${line.supplierName}` : ""}; low/high amounts remain estimates. Quote details are not independently verified.`
                      : line.origin === "catalog"
                        ? "Catalog amount retained as an estimate; not a confirmed supplier quote."
                        : "Estimate / planning assumption; not a confirmed supplier quote."}
                  </small>
                </article>
              );
            })}
          </div>
      </>}

      <h3>Scenario totals</h3>
      <div className="conversion-cost-grid">
        {scenarioLabels.map(([scenario, label]) => {
          const result = costs.scenarios[scenario];
          return (
            <article className="conversion-cost-card" key={scenario}>
              <span>{label} total</span>
              <strong>{costs.errors.length
                ? "Invalid"
                : result.complete ? formatCurrency(result.total) : "Incomplete"}</strong>
              <span>Known priced subtotal: {formatCurrency(result.knownSubtotal)}</span>
              {result.costPerUsableKWh !== null && (
                <span>Cost per usable kWh: {formatCurrency(result.costPerUsableKWh)}</span>
              )}
            </article>
          );
        })}
      </div>

      {costs.errors.length > 0 && <ul aria-label="Cost validation issues">
        {costs.errors.map((error) => <li key={error} role="alert">{error}</li>)}
      </ul>}
      {costs.missing.length > 0 && <details>
        <summary>Missing costs ({costs.missing.length})</summary>
        <ul>{costs.missing.map((item) => <li key={item}>{item}</li>)}</ul>
      </details>}

      <h3>Largest expected cost drivers</h3>
      {costs.largestCostDrivers.length ? (
        <ol>{costs.largestCostDrivers.map((item) => (
          <li key={item.id}>
            {item.label}: {formatCurrency(item.cost)} ({item.pricingStatus === "supplier-quote"
              ? "user-entered supplier quote"
              : item.origin === "catalog" ? "catalog estimate" : "estimate"})
          </li>
        ))}</ol>
      ) : <p>No expected costs entered yet.</p>}
      <p>
        {costs.targetComparison.complete
          ? `Expected estimate is ${costs.targetComparison.underTarget ? "at or below" : "above"} the $15,000 affordability investigation target by ${formatCurrency(Math.abs(costs.targetComparison.differenceUsd))}.`
          : "The $15,000 objective cannot be compared to an incomplete or invalid total; the priced subtotal is not the complete conversion cost."}
      </p>
      <p>{costs.quoteDisclaimer}</p>
    </section>
  );
}
