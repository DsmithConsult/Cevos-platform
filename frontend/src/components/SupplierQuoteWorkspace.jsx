import React, { useMemo, useState } from "react";
import {
  CURRENCIES,
  QUOTE_STATUSES,
  SUPPLIER_STATUSES,
  SUPPLIER_ONBOARDING_STATUSES,
  SUPPLIER_ONBOARDING_CHECKLIST,
  getProcurementSummary,
  getSupplierOnboardingSummary,
  validateSupplierOnboarding,
  parseSupplierListing,
} from "../services/procurement.js";
import BatterySupplierIntelligencePanel from "./BatterySupplierIntelligencePanel.jsx";
import MotorSupplierIntelligencePanel from "./MotorSupplierIntelligencePanel.jsx";

export default function SupplierQuoteWorkspace({
  suppliers = [],
  quotes = [],
  bomLines = [],
  tasks = [],
  evidenceRecords = [],
  onUpdateSupplier,
  onAddSupplier,
  onRemoveSupplier,
  onUpdateQuote,
  onAddQuote,
  onRemoveQuote,
  onUpdateBomLine,
  onAddBomLine,
  onNavigate,
}) {
  const [appliedQuoteId, setAppliedQuoteId] = useState(null);
  const [supplierFilter, setSupplierFilter] = useState("All");
  const [onboardingFilter, setOnboardingFilter] = useState("All");
  const [quoteFilter, setQuoteFilter] = useState("All");
  const [searchTerm, setSearchTerm] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [importUrl, setImportUrl] = useState("");
  const [importSnippet, setImportSnippet] = useState("");
  const [importBomLineId, setImportBomLineId] = useState("");
  const [importNotice, setImportNotice] = useState("");

  const summary = getProcurementSummary({ suppliers, quotes, bomLines });
  const onboardingSummary = getSupplierOnboardingSummary(suppliers);
  const visibleSuppliers = useMemo(() => suppliers.filter((supplier) => {
    if (supplierFilter !== "All" && supplier.status !== supplierFilter) return false;
    if (onboardingFilter !== "All" && supplier.onboardingStatus !== onboardingFilter) return false;
    if (searchTerm.trim()) {
      const haystack = `${supplier.name} ${supplier.contactName} ${supplier.email} ${supplier.phone}`.toLowerCase();
      if (!haystack.includes(searchTerm.trim().toLowerCase())) return false;
    }
    return true;
  }), [suppliers, supplierFilter, onboardingFilter, searchTerm]);

  const visibleQuotes = useMemo(() => quotes.filter((quote) => (
    (quoteFilter === "All" || quote.status === quoteFilter)
    && (!searchTerm.trim()
      || `${quote.quoteNumber} ${quote.revision} ${quote.terms} ${quote.notes}`.toLowerCase().includes(searchTerm.trim().toLowerCase()))
  )), [quotes, quoteFilter, searchTerm]);

  const supplierName = (supplierId) => suppliers.find((supplier) => supplier.id === supplierId)?.name || "No supplier selected";
  const bomLineName = (bomLineId) => bomLines.find((line) => line.id === bomLineId)?.description || "No BOM line selected";

  return (
    <section className="procurement-workspace" aria-labelledby="procurement-workspace-heading">
      <header className="procurement-header">
        <div>
          <p className="vehicle-details-eyebrow">Procurement</p>
          <h2 id="procurement-workspace-heading">Supplier &amp; Quote Management</h2>
        </div>
        <div className="procurement-actions">
          <button type="button" onClick={() => onAddSupplier({ name: "New supplier" })}>Add supplier</button>
          <button type="button" onClick={() => setImportOpen((open) => !open)}>
            {importOpen ? "Close URL importer" : "Import from Alibaba / eBay / URL"}
          </button>
          <button type="button" onClick={() => onAddQuote({ status: "Draft" })}>Add quote</button>
          {summary.missingQuotes > 0 && (
            <button
              type="button"
              onClick={() => {
                const linked = new Set(quotes.map((q) => q.bomLineId).filter(Boolean));
                bomLines
                  .filter((line) => line.required && !linked.has(line.id))
                  .forEach((line, idx) => {
                    const qty = Number(line.quantity) > 0 ? Number(line.quantity) : 1;
                    const estTotal = Number.isFinite(Number(line.unitCost)) ? Number(line.unitCost) * qty : null;
                    onAddQuote({
                      bomLineId: line.id,
                      quoteNumber: `RFQ-${quotes.length + idx + 1}`,
                      amount: estTotal,
                      status: "Draft",
                      notes: `Auto-generated RFQ for ${line.description || line.category}`,
                    });
                  });
              }}
            >
              Create quotes for {summary.missingQuotes} unquoted BOM lines
            </button>
          )}
        </div>
      </header>

      {importOpen && (
        <section
          className="procurement-url-importer"
          aria-label="Import supplier from website or Alibaba listing"
          style={{ border: "1px solid #334155", borderRadius: "8px", padding: "1rem", marginBottom: "1rem", display: "grid", gap: "0.75rem" }}
        >
          <div>
            <strong>Quick-Import Supplier &amp; Quote from Website / Alibaba</strong>
            <p style={{ margin: "0.25rem 0 0", fontSize: "0.9rem" }}>
              Paste a supplier or product URL (e.g. Alibaba store or listing link) and optionally paste listing text (title, US $ price, MOQ, lead time) to auto-fill a supplier and draft quote.
            </p>
          </div>
          <label>
            Supplier or product URL
            <input
              type="url"
              aria-label="Supplier or product URL"
              placeholder="https://alibaba.com... or https://ebay.com..."
              value={importUrl}
              onChange={(event) => setImportUrl(event.target.value)}
            />
          </label>
          <label>
            Optional listing text snippet (title, price, MOQ, lead time)
            <textarea
              rows={3}
              aria-label="Optional listing text snippet"
              placeholder="Alibaba: CTS 330V 100Ah LiFePO4, US $3,200, MOQ: 1, DDP, Lead time: 20 days | eBay: Tesla Model S Module, Used, $850 + $120 shipping..."
              value={importSnippet}
              onChange={(event) => setImportSnippet(event.target.value)}
            />
          </label>
          <label>
            Link extracted quote to BOM line (optional)
            <select
              aria-label="Link extracted quote to BOM line"
              value={importBomLineId}
              onChange={(event) => setImportBomLineId(event.target.value)}
            >
              <option value="">Supplier only (no quote yet)</option>
              {bomLines.map((line) => (
                <option key={line.id} value={line.id}>{line.category}: {line.description}</option>
              ))}
            </select>
          </label>
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
            <button
              type="button"
              disabled={!importUrl.trim() && !importSnippet.trim()}
              onClick={() => {
                const parsed = parseSupplierListing({ url: importUrl, snippet: importSnippet });
                const newSupplierId = `supplier-${Date.now().toString(36)}`;
                onAddSupplier({
                  id: newSupplierId,
                  name: parsed.supplierName,
                  website: parsed.website,
                  status: "Prospect",
                  notes: [
                    `Channel: ${parsed.channel}`,
                    parsed.itemId && `ID #${parsed.itemId}`,
                    parsed.itemTitle && `Listing: ${parsed.itemTitle}`,
                    parsed.condition && `Condition: ${parsed.condition}`,
                    parsed.incoterm && `Terms: ${parsed.incoterm}`,
                    parsed.leadTime && `Lead time: ${parsed.leadTime}`,
                  ].filter(Boolean).join(" · "),
                });
                if (importBomLineId || parsed.unitPrice !== null) {
                  const baseAmount = parsed.unitPrice !== null ? parsed.unitPrice * parsed.quantity : null;
                  const totalAmount = baseAmount !== null
                    ? Number((baseAmount + (parsed.shippingCost || 0)).toFixed(2))
                    : null;
                  const prefix = parsed.channel === "Alibaba" ? "ALI" : parsed.channel === "eBay" ? "EBAY" : "WEB";
                  onAddQuote({
                    supplierId: newSupplierId,
                    bomLineId: importBomLineId || "",
                    quoteNumber: `${prefix}-${quotes.length + 1}`,
                    amount: totalAmount,
                    currency: "USD",
                    sourceUrl: parsed.website,
                    terms: [
                      parsed.channel,
                      parsed.condition,
                      parsed.incoterm,
                      parsed.quantity > 1 && `MOQ ${parsed.quantity}`,
                      parsed.freeShipping ? "Free shipping" : (parsed.shippingCost > 0 && `+${parsed.shippingCost} shipping`),
                      parsed.leadTime && `Lead ${parsed.leadTime}`,
                    ].filter(Boolean).join(" · "),
                    status: totalAmount !== null ? "Received" : "Draft",
                    notes: [parsed.itemTitle, parsed.website].filter(Boolean).join(" — "),
                  });
                }
                setImportNotice(`Imported ${parsed.supplierName}${parsed.unitPrice !== null ? ` (${parsed.unitPrice.toLocaleString()})` : ""}`);
                setImportUrl("");
                setImportSnippet("");
              }}
            >
              Import supplier &amp; quote
            </button>
            {importNotice && <span role="status">{importNotice}</span>}
          </div>
        </section>
      )}

      <div className="procurement-summary" aria-label="Procurement summary">
        <article><span>Suppliers</span><strong>{summary.supplierCount}</strong></article>
        <article><span>Quotes</span><strong>{summary.quoteCount}</strong></article>
        <article><span>Open quotes</span><strong>{summary.openQuotes}</strong></article>
        <article><span>Approved quotes</span><strong>{summary.approvedQuotes}</strong></article>
        <article><span>Approved amount</span><strong>${summary.approvedAmount.toLocaleString("en-US", { maximumFractionDigits: 2 })}</strong></article>
        <article><span>Required BOM lines missing quotes</span><strong>{summary.missingQuotes}</strong></article>
        <article><span>Approved suppliers</span><strong>{onboardingSummary.Approved}</strong></article>
        <article><span>Onboarding review</span><strong>{onboardingSummary["Qualification Review"]}</strong></article>
      </div>

      <div className="procurement-controls">
        <label>
          Search
          <input aria-label="Search procurement" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Supplier or quote reference" />
        </label>
        <label>
          Supplier status
          <select aria-label="Filter suppliers by status" value={supplierFilter} onChange={(event) => setSupplierFilter(event.target.value)}>
            <option value="All">All suppliers</option>
            {SUPPLIER_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
        <label>
          Onboarding status
          <select aria-label="Filter suppliers by onboarding status" value={onboardingFilter} onChange={(event) => setOnboardingFilter(event.target.value)}>
            <option value="All">All onboarding statuses</option>
            {SUPPLIER_ONBOARDING_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
        <label>
          Quote status
          <select aria-label="Filter quotes by status" value={quoteFilter} onChange={(event) => setQuoteFilter(event.target.value)}>
            <option value="All">All quotes</option>
            {QUOTE_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
      </div>

      <section className="supplier-section" aria-labelledby="supplier-directory-heading">
        <h3 id="supplier-directory-heading">Supplier Directory</h3>
        {visibleSuppliers.length === 0 ? (
          <p className="procurement-empty">No suppliers match the selected filters.</p>
        ) : (
          <div className="supplier-grid">
            {visibleSuppliers.map((supplier) => (
              <article className="supplier-card" key={supplier.id}>
                <header>
                  <strong>{supplier.name || "Unnamed supplier"}</strong>
                  <span className={`supplier-status supplier-status-${supplier.status.toLowerCase()}`}>{supplier.status}</span>
                </header>
                <div className="procurement-fields">
                  <label>
                    Name
                    <input aria-label={`${supplier.id} supplier name`} value={supplier.name} onChange={(event) => onUpdateSupplier(supplier.id, "name", event.target.value)} />
                  </label>
                  <label>
                    Status
                    <select aria-label={`${supplier.id} supplier status`} value={supplier.status} onChange={(event) => onUpdateSupplier(supplier.id, "status", event.target.value)}>
                      {SUPPLIER_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
                    </select>
                  </label>
                  <label>
                    Website
                    <input aria-label={`${supplier.id} supplier website`} value={supplier.website} onChange={(event) => onUpdateSupplier(supplier.id, "website", event.target.value)} />
                  </label>
                  <label>
                    Contact name
                    <input aria-label={`${supplier.id} supplier contact`} value={supplier.contactName} onChange={(event) => onUpdateSupplier(supplier.id, "contactName", event.target.value)} />
                  </label>
                  <label>
                    Email
                    <input aria-label={`${supplier.id} supplier email`} type="email" value={supplier.email} onChange={(event) => onUpdateSupplier(supplier.id, "email", event.target.value)} />
                  </label>
                  <label>
                    Phone
                    <input aria-label={`${supplier.id} supplier phone`} value={supplier.phone} onChange={(event) => onUpdateSupplier(supplier.id, "phone", event.target.value)} />
                  </label>
                  <label>
                    Onboarding status
                    <select aria-label={`${supplier.id} supplier onboarding status`} value={supplier.onboardingStatus || "Prospect"} onChange={(event) => onUpdateSupplier(supplier.id, "onboardingStatus", event.target.value)}>
                      {SUPPLIER_ONBOARDING_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
                    </select>
                  </label>
                  <label>
                    Onboarding owner
                    <input aria-label={`${supplier.id} supplier onboarding owner`} value={supplier.onboardingOwner || ""} onChange={(event) => onUpdateSupplier(supplier.id, "onboardingOwner", event.target.value)} />
                  </label>
                  <label>
                    Onboarding due date
                    <input aria-label={`${supplier.id} supplier onboarding due date`} type="date" value={supplier.onboardingDueDate || ""} onChange={(event) => onUpdateSupplier(supplier.id, "onboardingDueDate", event.target.value)} />
                  </label>
                  <label>
                    Approval date
                    <input aria-label={`${supplier.id} supplier approval date`} type="date" value={supplier.approvalDate || ""} onChange={(event) => onUpdateSupplier(supplier.id, "approvalDate", event.target.value)} />
                  </label>
                  <label>
                    Onboarding evidence
                    <select aria-label={`${supplier.id} supplier onboarding evidence`} value={supplier.onboardingEvidenceId || ""} onChange={(event) => onUpdateSupplier(supplier.id, "onboardingEvidenceId", event.target.value)}>
                      <option value="">No evidence selected</option>
                      {evidenceRecords.map((record) => <option key={record.evidenceId} value={record.evidenceId}>{record.requirementId} · {record.source.locator || "No locator"}</option>)}
                    </select>
                  </label>
                  <label>
                    Onboarding notes
                    <textarea aria-label={`${supplier.id} supplier onboarding notes`} value={supplier.onboardingNotes || ""} onChange={(event) => onUpdateSupplier(supplier.id, "onboardingNotes", event.target.value)} />
                  </label>
                  <label>
                    Notes
                    <textarea aria-label={`${supplier.id} supplier notes`} value={supplier.notes} onChange={(event) => onUpdateSupplier(supplier.id, "notes", event.target.value)} />
                  </label>
                  <fieldset className="supplier-onboarding-checklist">
                    <legend>Qualification checklist</legend>
                    {SUPPLIER_ONBOARDING_CHECKLIST.map((item) => (
                      <label key={item.id}>
                        <input
                          aria-label={`${supplier.id} ${item.id}`}
                          type="checkbox"
                          checked={Boolean(supplier.onboardingChecklist?.[item.id])}
                          onChange={(event) => onUpdateSupplier(supplier.id, "onboardingChecklist", {
                            ...supplier.onboardingChecklist,
                            [item.id]: event.target.checked,
                          })}
                        />
                        {item.label}
                      </label>
                    ))}
                  </fieldset>
                  {!validateSupplierOnboarding(supplier).valid && (
                    <p className="procurement-validation">Missing: {validateSupplierOnboarding(supplier).missing.join(", ")}</p>
                  )}
                </div>
                <button type="button" onClick={() => onRemoveSupplier(supplier.id)}>Remove supplier</button>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="quote-section" aria-labelledby="quote-register-heading">
        <h3 id="quote-register-heading">Quote Register</h3>
        {visibleQuotes.length === 0 ? (
          <p className="procurement-empty">No quotes match the selected filters.</p>
        ) : (
          <div className="quote-grid">
            {visibleQuotes.map((quote) => (
              <article className="quote-card" key={quote.id}>
                <header>
                  <div>
                    <strong>{quote.quoteNumber || "Unnumbered quote"}</strong>
                    <span>{supplierName(quote.supplierId)}</span>
                  </div>
                  <span className={`quote-status quote-status-${quote.status.toLowerCase().replaceAll(" ", "-")}`}>{quote.status}</span>
                </header>

                <div className="procurement-fields">
                  <label>
                    Supplier
                    <select aria-label={`${quote.id} quote supplier`} value={quote.supplierId} onChange={(event) => onUpdateQuote(quote.id, "supplierId", event.target.value)}>
                      <option value="">No supplier selected</option>
                      {suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}
                    </select>
                  </label>
                  <label>
                    BOM line
                    <select aria-label={`${quote.id} quote BOM line`} value={quote.bomLineId} onChange={(event) => onUpdateQuote(quote.id, "bomLineId", event.target.value)}>
                      <option value="">No BOM line selected</option>
                      {bomLines.map((line) => <option key={line.id} value={line.id}>{line.description || line.category}</option>)}
                    </select>
                  </label>
                  <label>
                    Linked task
                    <select aria-label={`${quote.id} quote task`} value={quote.linkedTaskId} onChange={(event) => onUpdateQuote(quote.id, "linkedTaskId", event.target.value)}>
                      <option value="">No task selected</option>
                      {tasks.map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}
                    </select>
                  </label>
                  <label>
                    Evidence
                    <select aria-label={`${quote.id} quote evidence`} value={quote.evidenceId} onChange={(event) => onUpdateQuote(quote.id, "evidenceId", event.target.value)}>
                      <option value="">No evidence selected</option>
                      {evidenceRecords.map((record) => <option key={record.evidenceId} value={record.evidenceId}>{record.requirementId} · {record.source.locator || "No locator"}</option>)}
                    </select>
                  </label>
                  <label>
                    Quote number
                    <input aria-label={`${quote.id} quote number`} value={quote.quoteNumber} onChange={(event) => onUpdateQuote(quote.id, "quoteNumber", event.target.value)} />
                  </label>
                  <label>
                    Revision
                    <input aria-label={`${quote.id} quote revision`} value={quote.revision} onChange={(event) => onUpdateQuote(quote.id, "revision", event.target.value)} />
                  </label>
                  <label>
                    Issued date
                    <input aria-label={`${quote.id} quote issued date`} type="date" value={quote.issuedAt} onChange={(event) => onUpdateQuote(quote.id, "issuedAt", event.target.value)} />
                  </label>
                  <label>
                    Valid until
                    <input aria-label={`${quote.id} quote valid until`} type="date" value={quote.validUntil} onChange={(event) => onUpdateQuote(quote.id, "validUntil", event.target.value)} />
                  </label>
                  <label>
                    Amount
                    <input aria-label={`${quote.id} quote amount`} type="number" min="0" step="0.01" value={quote.amount ?? ""} onChange={(event) => onUpdateQuote(quote.id, "amount", event.target.value)} />
                  </label>
                  <label>
                    Currency
                    <select aria-label={`${quote.id} quote currency`} value={quote.currency} onChange={(event) => onUpdateQuote(quote.id, "currency", event.target.value)}>
                      {CURRENCIES.map((currency) => <option key={currency} value={currency}>{currency}</option>)}
                    </select>
                  </label>
                  <label>
                    Status
                    <select aria-label={`${quote.id} quote status`} value={quote.status} onChange={(event) => onUpdateQuote(quote.id, "status", event.target.value)}>
                      {QUOTE_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
                    </select>
                  </label>
                  <label>
                    Source URL
                    <input aria-label={`${quote.id} quote source URL`} type="url" value={quote.sourceUrl} onChange={(event) => onUpdateQuote(quote.id, "sourceUrl", event.target.value)} />
                  </label>
                  <label>
                    Terms
                    <textarea aria-label={`${quote.id} quote terms`} value={quote.terms} onChange={(event) => onUpdateQuote(quote.id, "terms", event.target.value)} />
                  </label>
                  <label>
                    Notes
                    <textarea aria-label={`${quote.id} quote notes`} value={quote.notes} onChange={(event) => onUpdateQuote(quote.id, "notes", event.target.value)} />
                  </label>
                </div>

                <footer>
                  <span>BOM: {bomLineName(quote.bomLineId)}</span>
                  <div className="procurement-actions">
                    {onUpdateBomLine && quote.bomLineId && Number.isFinite(Number(quote.amount)) && Number(quote.amount) > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const targetLine = bomLines.find((l) => l.id === quote.bomLineId);
                          const qty = Number(targetLine?.quantity) > 0 ? Number(targetLine.quantity) : 1;
                          const unitCost = Number((Number(quote.amount) / qty).toFixed(2));
                          const supName = suppliers.find((s) => s.id === quote.supplierId)?.name;
                          onUpdateBomLine(quote.bomLineId, {
                            unitCost,
                            ...(supName ? { supplier: supName } : {}),
                            lineStatus: "Selected",
                            sourcingStatus: quote.status === "Approved" ? "Ordered" : "Quoted",
                          });
                          setAppliedQuoteId(quote.id);
                        }}
                      >
                        {appliedQuoteId === quote.id ? "Applied to BOM" : "Apply price to BOM"}
                      </button>
                    )}
                    {onAddBomLine && !quote.bomLineId && (
                      <button
                        type="button"
                        onClick={() => {
                          const newBomId = `bom-${Date.now().toString(36)}`;
                          const supName = suppliers.find((s) => s.id === quote.supplierId)?.name || "";
                          const hasAmount = Number.isFinite(Number(quote.amount)) && Number(quote.amount) > 0;
                          const desc = String(quote.notes || "").split("—")[0].trim() || quote.quoteNumber || "Quoted component";
                          onAddBomLine({
                            id: newBomId,
                            category: "Other",
                            description: desc,
                            supplier: supName,
                            quantity: 1,
                            unitCost: hasAmount ? Number(quote.amount) : null,
                            currency: quote.currency || "USD",
                            lineStatus: hasAmount ? "Selected" : "Estimated",
                            sourcingStatus: quote.status === "Approved" ? "Ordered" : "Quoted",
                            notes: quote.notes || "",
                          });
                          onUpdateQuote(quote.id, "bomLineId", newBomId);
                          setAppliedQuoteId(quote.id);
                        }}
                      >
                        Create BOM line from quote
                      </button>
                    )}
                    <button type="button" onClick={() => onRemoveQuote(quote.id)}>Remove quote</button>
                  </div>
                </footer>
              </article>
            ))}
          </div>
        )}
      </section>

      <BatterySupplierIntelligencePanel onImportToProcurement={(entry) => {
  const supId = `sup-${entry.id}-${Date.now().toString(36)}`;
  onAddSupplier({ id: supId, name: entry.supplier, website: entry.productUrl || entry.websiteUrl || "", notes: `[${entry.channel}] ${entry.product} · ${entry.datasheetStatus}` });
  const batLine = (bomLines || []).find((l) => l.category === "Battery");
  onAddQuote({
    supplierId: supId,
    bomLineId: batLine?.id || "",
    quoteNumber: `INT-${quotes.length + 1}`,
    amount: entry.estimatedPriceUsd,
    currency: "USD",
    status: entry.estimatedPriceUsd != null ? "Received" : "Draft",
    sourceUrl: entry.productUrl || entry.websiteUrl || "",
    terms: `${entry.channel} · MOQ: ${entry.moq} · ${entry.priceProvenance}`,
    notes: `${entry.product} (${entry.calculatedNominalKwh} kWh nominal) — ${entry.reconciliationFlags.join(" | ")}`,
  });
  
}} />
      <MotorSupplierIntelligencePanel
        suppliers={suppliers}
        quotes={quotes}
        onAddSupplier={onAddSupplier}
        onAddQuote={onAddQuote}
      />
      {onNavigate && (
        <footer className="procurement-actions">
          <button type="button" onClick={() => onNavigate("bom")}>Review BOM</button>
          <button type="button" onClick={() => onNavigate("tasks")}>Review tasks</button>
          <button type="button" onClick={() => onNavigate("evidence")}>Review evidence</button>
          <button type="button" onClick={() => onNavigate("report")}>Open package report</button>
        </footer>
      )}
    </section>
  );
}
