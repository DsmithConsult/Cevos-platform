import React, { useMemo, useState } from "react";
import { BATTERY_SUPPLIER_INTELLIGENCE } from "../data/batterySupplierIntelligence";

export default function BatterySupplierIntelligencePanel({ onApplyToBuild, onImportToProcurement }) {
  const [search, setSearch] = useState("");
  const [chem, setChem] = useState("All");
  const [level, setLevel] = useState("All");
  const [tier, setTier] = useState("All");
  const [done, setDone] = useState("");

  const list = useMemo(() => BATTERY_SUPPLIER_INTELLIGENCE.filter((i) => {
    if (chem !== "All" && i.chemistry !== chem) return false;
    if (level !== "All" && i.formFactor !== level) return false;
    if (tier !== "All" && !i.targetTiers.includes(tier)) return false;
    if (search.trim()) {
      const h = `${i.supplier} ${i.product} ${i.chemistry} ${i.channel} ${i.qx60Suitability}`.toLowerCase();
      if (!h.includes(search.trim().toLowerCase())) return false;
    }
    return true;
  }), [search, chem, level, tier]);

  return (
    <section className="panel" aria-labelledby="battery-intel-heading" style={{ marginTop: "1rem" }}>
      <header style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem" }}>
        <div>
          <p className="vehicle-details-eyebrow">Procurement &amp; Engineering Intelligence</p>
          <h3 id="battery-intel-heading">C-EVOS Battery Supplier Intelligence Database</h3>
          <p className="field-note">Standardized <strong>V × Ah ÷ 1,000</strong> nominal kWh reconciliation for 60 / 80 / 90 / 120 kWh builds.</p>
        </div>
        <span className="status-badge">{list.length} of {BATTERY_SUPPLIER_INTELLIGENCE.length} entries</span>
      </header>
      <div className="bom-workspace-controls" style={{ marginTop: "0.75rem" }}>
        <label>Search<input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="CATL, EVE, VW MEB, Tesla, CTS..." /></label>
        <label>Chemistry<select value={chem} onChange={(e) => setChem(e.target.value)}><option value="All">All</option><option value="LFP">LFP</option><option value="NMC">NMC</option><option value="NCA">NCA</option><option value="Sodium-Ion">Sodium-Ion</option></select></label>
        <label>Level<select value={level} onChange={(e) => setLevel(e.target.value)}><option value="All">All</option><option value="Cell">Cell</option><option value="Module">Module</option><option value="Complete Pack">Complete Pack</option></select></label>
        <label>Target Tier<select value={tier} onChange={(e) => setTier(e.target.value)}><option value="All">All tiers</option><option value="60 kWh">60 kWh</option><option value="80 kWh">80 kWh</option><option value="90 kWh">90 kWh</option><option value="120 kWh">120 kWh</option></select></label>
      </div>
      <div style={{ display: "grid", gap: "0.75rem", marginTop: "0.75rem" }}>
        {list.map((item) => (
          <article key={item.id} className="panel" style={{ borderLeft: item.reconciliationFlags.some((f) => f.startsWith("CRITICAL")) ? "4px solid #ef4444" : "4px solid #38bdf8" }}>
            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem" }}>
              <div><strong>{item.supplier}</strong> — {item.product}<p className="field-note">{item.chemistry} · {item.formFactor} · {item.channel} · Tiers: {item.targetTiers.join(", ")}</p></div>
              <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                {item.productUrl && <a href={item.productUrl} target="_blank" rel="noreferrer" className="button-link">Source link</a>}
                {onApplyToBuild && <button type="button" onClick={() => { onApplyToBuild(item); setDone(`b-${item.id}`); }}>{done === `b-${item.id}` ? "Applied" : "Configure in Build"}</button>}
                {onImportToProcurement && <button type="button" onClick={() => { onImportToProcurement(item); setDone(`p-${item.id}`); }}>{done === `p-${item.id}` ? "Imported" : "Import Supplier & Quote"}</button>}
              </div>
            </div>
            <div className="bom-workspace-summary" style={{ marginTop: "0.5rem" }}>
              <article><span>V × Ah</span><strong>{item.nominalVoltageV}V × {item.ampHours}Ah</strong></article>
              <article><span>Calc. Nominal</span><strong>{item.calculatedNominalKwh.toFixed(1)} kWh</strong></article>
              <article><span>Usable kWh</span><strong>{item.usableKwh != null ? `${item.usableKwh} kWh` : "Undisclosed"}</strong></article>
              <article><span>Mass</span><strong>{item.weightLb != null ? `${item.weightKg}kg (${item.weightLb}lb)` : "Unknown"}</strong></article>
              <article><span>Est. Price</span><strong>{item.estimatedPriceUsd != null ? `$${item.estimatedPriceUsd.toLocaleString()}` : "Quote req."}</strong></article>
            </div>
            <p className="field-note" style={{ marginTop: "0.4rem" }}><strong>Discharge:</strong> {item.continuousDischarge} / {item.peakDischarge} · <strong>QX60 Fit:</strong> {item.qx60Suitability}</p>
            <ul style={{ margin: "0.3rem 0 0 1.2rem", fontSize: "0.85rem" }}>{item.reconciliationFlags.map((f, idx) => <li key={idx}>{f}</li>)}</ul>
          </article>
        ))}
      </div>
    </section>
  );
}
