import React, { useMemo, useState } from "react";
import {
  BOM_LINE_STATUSES,
  BOM_PRIORITY_STATUSES,
  BOM_SOURCING_STATUSES,
  getProjectBomSummary,
} from "../services/conversionPackagePlanning.js";

export default function BomWorkspace({
  items = [],
  suppliers = [],
  quotes = [],
  tasks = [],
  evidenceRecords = [],
  onUpdateLine,
  onAddLine,
  onRemoveLine,
  onUpdateQuote,
  onAddSupplier,
  onUpdateSupplier,
  onAddQuote,
  onSyncCosts,
  onNavigate,
}) {
  const [syncedNotice, setSyncedNotice] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [searchTerm, setSearchTerm] = useState("");

  const summary = getProjectBomSummary(items);
  const categories = [...new Set(items.map((item) => item.category).filter(Boolean))].sort();
  const visibleItems = useMemo(() => items.filter((item) => {
    if (categoryFilter !== "All" && item.category !== categoryFilter) return false;
    if (statusFilter !== "All" && item.lineStatus !== statusFilter) return false;
    if (priorityFilter !== "All" && item.priority !== priorityFilter) return false;
    if (searchTerm.trim()) {
      const haystack = `${item.category} ${item.description} ${item.partNumber} ${item.supplier}`.toLowerCase();
      if (!haystack.includes(searchTerm.trim().toLowerCase())) return false;
    }
    return true;
  }), [items, categoryFilter, statusFilter, priorityFilter, searchTerm]);

  return (
    <section className="bom-workspace" aria-labelledby="bom-workspace-heading">
      <header className="bom-workspace-header">
        <div>
          <p className="vehicle-details-eyebrow">Parts and sourcing</p>
          <h2 id="bom-workspace-heading">Line-Item BOM</h2>
        </div>
        <div className="bom-workspace-header-actions" style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <button type="button" onClick={() => onAddLine({ category: "Other", description: "New BOM item" })}>Add line item</button>
          {onSyncCosts && summary.estimatedCost > 0 && (
            <button
              type="button"
              onClick={() => {
                onSyncCosts(mapBomLinesToCostCategories(items));
                setSyncedNotice(true);
              }}
            >
              {syncedNotice ? "Synced to Cost Calculator" : "Sync BOM totals to Cost Calculator"}
            </button>
          )}
        </div>
      </header>

      <div className="bom-workspace-summary" aria-label="BOM summary">
        <article><span>Total lines</span><strong>{summary.totalLines}</strong></article>
        <article><span>Selected</span><strong>{summary.Selected}</strong></article>
        <article><span>Estimated</span><strong>{summary.Estimated}</strong></article>
        <article><span>Pending / Missing</span><strong>{summary.Pending + summary.Missing}</strong></article>
        <article><span>Estimated extension</span><strong>${Math.round(summary.estimatedCost).toLocaleString("en-US")}</strong></article>
        <article><span>Missing required</span><strong>{summary.missingRequired}</strong></article>
      </div>

      <div className="bom-workspace-controls">
        <label>
          Search
          <input aria-label="Search BOM items" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Part, supplier, category, or description" />
        </label>
        <label>
          Category
          <select aria-label="Filter BOM by category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
            <option value="All">All categories</option>
            {categories.map((category) => <option key={category} value={category}>{category}</option>)}
          </select>
        </label>
        <label>
          Line status
          <select aria-label="Filter BOM by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option value="All">All statuses</option>
            {BOM_LINE_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
        <label>
          Priority
          <select aria-label="Filter BOM by priority" value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)}>
            <option value="All">All priorities</option>
            {BOM_PRIORITY_STATUSES.map((priority) => <option key={priority} value={priority}>{priority}</option>)}
          </select>
        </label>
      </div>

      {visibleItems.length === 0 ? (
        <p className="bom-workspace-empty">No BOM items match the selected filters.</p>
      ) : (
        <div className="bom-workspace-list">
          {visibleItems.map((item) => (
            <article className={`bom-line-item bom-line-${item.lineStatus.toLowerCase()}`} key={item.id}>
              <header>
                <div>
                  <strong>{item.description || "Unnamed BOM item"}</strong>
                  {item.partNumber && <span>{item.partNumber}</span>}
                </div>
                <span className={`bom-line-priority bom-line-priority-${item.priority.toLowerCase()}`}>{item.priority}</span>
              </header>

              <div className="bom-line-fields">
                <label>
                  Category
                  <input aria-label={`${item.id} category`} value={item.category} onChange={(event) => onUpdateLine(item.id, "category", event.target.value)} />
                </label>
                <label>
                  Description
                  <input aria-label={`${item.id} description`} value={item.description} onChange={(event) => onUpdateLine(item.id, "description", event.target.value)} />
                </label>
                <label>
                  Part number
                  <input aria-label={`${item.id} part number`} value={item.partNumber} onChange={(event) => onUpdateLine(item.id, "partNumber", event.target.value)} />
                </label>
                <label>
                  Supplier
                  <input aria-label={`${item.id} supplier`} value={item.supplier} onChange={(event) => onUpdateLine(item.id, "supplier", event.target.value)} />
                </label>
                <label>
                  Supplier / Product URL
                  <input
                    aria-label={`${item.id} supplier URL`}
                    type="text"
                    inputMode="url"
                    placeholder="https://..."
                    value={item.supplierUrl || ""}
                    onChange={(event) => onUpdateLine(item.id, "supplierUrl", event.target.value)}
                  />
                </label>
                {quotes.length > 0 && (
                  <label>
                    Apply supplier quote ({quotes.filter((q) => q.bomLineId === item.id).length} linked)
                    <select
                      aria-label={`${item.id} supplier quote`}
                      value={quotes.find((q) => q.bomLineId === item.id && Number(q.amount) > 0)?.id || ""}
                      onChange={(event) => {
                        const selectedQuote = quotes.find((q) => q.id === event.target.value);
                        if (!selectedQuote) return;
                        const supName = suppliers.find((s) => s.id === selectedQuote.supplierId)?.name || item.supplier;
                        const qty = Number(item.quantity) > 0 ? Number(item.quantity) : 1;
                        const hasAmount = Number.isFinite(Number(selectedQuote.amount)) && Number(selectedQuote.amount) > 0;
                        const unitCost = hasAmount ? Number((Number(selectedQuote.amount) / qty).toFixed(2)) : item.unitCost;
                        onUpdateLine(item.id, {
                          supplier: supName,
                          unitCost,
                          currency: selectedQuote.currency || item.currency,
                          lineStatus: hasAmount ? "Selected" : item.lineStatus,
                          sourcingStatus: selectedQuote.status === "Approved" ? "Ordered" : "Quoted",
                        });
                        if (onUpdateQuote && selectedQuote.bomLineId !== item.id) {
                          onUpdateQuote(selectedQuote.id, "bomLineId", item.id);
                        }
                      }}
                    >
                      <option value="">Select supplier quote to apply...</option>
                      {quotes.map((quote) => {
                        const supName = suppliers.find((s) => s.id === quote.supplierId)?.name || "Unassigned supplier";
                        const priceTag = Number.isFinite(Number(quote.amount)) && Number(quote.amount) > 0
                          ? ` · ${quote.currency || "USD"} ${Number(quote.amount).toLocaleString()}`
                          : " · Price pending";
                        return (
                          <option key={quote.id} value={quote.id}>
                            {quote.quoteNumber || quote.id} — {supName}{priceTag} ({quote.status})
                          </option>
                        );
                      })}
                    </select>
                  </label>
                )}
                <label>
                  Quantity
                  <input aria-label={`${item.id} quantity`} type="number" min="0" step="1" value={item.quantity} onChange={(event) => onUpdateLine(item.id, "quantity", event.target.value)} />
                </label>
                <label>
                  Unit
                  <input aria-label={`${item.id} unit`} value={item.unit} onChange={(event) => onUpdateLine(item.id, "unit", event.target.value)} />
                </label>
                <label>
                  Line status
                  <select aria-label={`${item.id} line status`} value={item.lineStatus} onChange={(event) => onUpdateLine(item.id, "lineStatus", event.target.value)}>
                    {BOM_LINE_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
                  </select>
                </label>
                <label>
                  Sourcing status
                  <select aria-label={`${item.id} sourcing status`} value={item.sourcingStatus} onChange={(event) => onUpdateLine(item.id, "sourcingStatus", event.target.value)}>
                    {BOM_SOURCING_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
                  </select>
                </label>
                <label>
                  Priority
                  <select aria-label={`${item.id} priority`} value={item.priority} onChange={(event) => onUpdateLine(item.id, "priority", event.target.value)}>
                    {BOM_PRIORITY_STATUSES.map((priority) => <option key={priority} value={priority}>{priority}</option>)}
                  </select>
                </label>
                <label>
                  Unit cost
                  <input aria-label={`${item.id} unit cost`} type="number" min="0" step="0.01" value={item.unitCost ?? ""} onChange={(event) => onUpdateLine(item.id, "unitCost", event.target.value)} />
                </label>
                <label>
                  Currency
                  <input aria-label={`${item.id} currency`} value={item.currency} onChange={(event) => onUpdateLine(item.id, "currency", event.target.value)} />
                </label>
                <label>
                  Linked task
                  <select aria-label={`${item.id} linked task`} value={item.linkedTaskId} onChange={(event) => onUpdateLine(item.id, "linkedTaskId", event.target.value)}>
                    <option value="">No task linked</option>
                    {tasks.map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}
                  </select>
                </label>
                <label>
                  Evidence
                  <select aria-label={`${item.id} evidence`} value={item.evidenceId} onChange={(event) => onUpdateLine(item.id, "evidenceId", event.target.value)}>
                    <option value="">No evidence linked</option>
                    {evidenceRecords.map((record) => <option key={record.evidenceId} value={record.evidenceId}>{record.requirementId} · {record.source.locator || "No locator"}</option>)}
                  </select>
                </label>
                <label>
                  Notes
                  <textarea aria-label={`${item.id} notes`} value={item.notes} onChange={(event) => onUpdateLine(item.id, "notes", event.target.value)} />
                </label>
                <label className="bom-line-required">
                  <input type="checkbox" checked={item.required} onChange={(event) => onUpdateLine(item.id, "required", event.target.checked)} />
                  Required for build readiness
                </label>
              </div>

              <footer className="bom-line-footer">
                {(item.supplier || item.supplierUrl) && onAddSupplier && onAddQuote && (
                  <button
                    type="button"
                    onClick={() => {
                      const cleanName = String(item.supplier || "").trim() || (() => {
                        try { return new URL(item.supplierUrl).hostname.replace(/^www\./, ""); } catch { return "BOM Supplier"; }
                      })();
                      const existingSup = suppliers.find((s) => s.name.toLowerCase() === cleanName.toLowerCase());
                      const supId = existingSup ? existingSup.id : `sup-${Date.now().toString(36)}`;
                      if (existingSup) {
                        if (item.supplierUrl && !existingSup.website && onUpdateSupplier) {
                          onUpdateSupplier(existingSup.id, "website", item.supplierUrl);
                        }
                      } else {
                        onAddSupplier({
                          id: supId,
                          name: cleanName,
                          website: item.supplierUrl || "",
                          notes: item.supplierUrl ? `Added from BOM: ${item.supplierUrl}` : "Added from BOM line item",
                        });
                      }
                      const existingQuote = quotes.find((q) => q.bomLineId === item.id);
                      const qty = Number(item.quantity) > 0 ? Number(item.quantity) : 1;
                      const extAmount = Number.isFinite(Number(item.unitCost)) && Number(item.unitCost) > 0
                        ? Number((Number(item.unitCost) * qty).toFixed(2))
                        : null;
                      if (existingQuote && onUpdateQuote) {
                        onUpdateQuote(existingQuote.id, "supplierId", supId);
                        if (item.supplierUrl) onUpdateQuote(existingQuote.id, "sourceUrl", item.supplierUrl);
                        if (extAmount !== null) onUpdateQuote(existingQuote.id, "amount", extAmount);
                      } else {
                        onAddQuote({
                          supplierId: supId,
                          bomLineId: item.id,
                          quoteNumber: `BOM-${quotes.length + 1}`,
                          amount: extAmount,
                          currency: item.currency || "USD",
                          status: extAmount !== null ? "Received" : "Draft",
                          sourceUrl: item.supplierUrl || "",
                          notes: `${item.description || item.category} (synced from BOM)`,
                        });
                      }
                    }}
                  >
                    {quotes.some((q) => q.bomLineId === item.id) ? "Update Step 8 supplier & quote" : "Push supplier & URL to Step 8"}
                  </button>
                )}
                <span>Extended cost: {item.unitCost == null ? "Not set" : `${item.currency} ${(item.unitCost * item.quantity).toLocaleString("en-US", { maximumFractionDigits: 2 })}`}</span>
                <button type="button" onClick={() => onRemoveLine(item.id)}>Remove line item</button>
              </footer>
            </article>
          ))}
        </div>
      )}

      {onNavigate && (
        <footer className="bom-workspace-actions">
          <button type="button" onClick={() => onNavigate("procurement")}>Manage supplier quotes</button>
          <button type="button" onClick={() => onNavigate("tasks")}>Review linked tasks</button>
          <button type="button" onClick={() => onNavigate("evidence")}>Review evidence</button>
          <button type="button" onClick={() => onNavigate("report")}>Open package report</button>
        </footer>
      )}
    </section>
  );
}
