import { useMemo, useState } from "react";
import { MOTOR_SUPPLIER_INTELLIGENCE } from "../data/motorSupplierIntelligence";
import { createQuote, createSupplier } from "../services/procurement";

const normalizeText = (value) => String(value || "").trim().toLowerCase();

const normalizeWebsite = (value) =>
  normalizeText(value)
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/+$/, "");

const findMatchingSupplier = (suppliers = [], entry) => {
  const targetName = normalizeText(entry.supplier.name);
  const targetSite = normalizeWebsite(entry.supplier.website);
  return suppliers.find((item) => {
    const itemName = normalizeText(item.name);
    const itemSite = normalizeWebsite(item.website);
    return (targetName && itemName === targetName) || (targetSite && itemSite && itemSite === targetSite);
  }) || null;
};

const formatNullableSpec = (value, unit = "") =>
  Number.isFinite(value) ? `${value}${unit ? " " + unit : ""}` : "Pending RFQ (null)";

export default function MotorSupplierIntelligencePanel({
  suppliers = [],
  quotes = [],
  onAddSupplier,
  onAddQuote,
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  const filteredEntries = useMemo(() => {
    const query = normalizeText(searchTerm);
    if (!query) return MOTOR_SUPPLIER_INTELLIGENCE;
    return MOTOR_SUPPLIER_INTELLIGENCE.filter((entry) => {
      const haystack = [
        entry.supplier.name,
        entry.supplier.website,
        entry.rfqOutreach.status,
        entry.rfqOutreach.statusSummary,
        ...entry.candidateProducts.map((product) => `${product.label} ${product.architecture}`),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [searchTerm]);

  const ensureSupplierRecord = (entry) => {
    const existing = findMatchingSupplier(suppliers, entry);
    if (existing) {
      return { supplierRecord: existing, created: false, error: null };
    }

    if (typeof onAddSupplier !== "function") {
      return {
        supplierRecord: null,
        created: false,
        error: `Cannot import ${entry.supplier.name}: supplier import handler is unavailable.`,
      };
    }

    const createdSupplier = createSupplier({
      name: entry.supplier.name,
      website: entry.supplier.website,
      status: "Prospect",
      onboardingStatus: "Contacted",
      notes: `RFQ outreach: ${entry.rfqOutreach.statusSummary}. ${entry.rfqOutreach.notes}`,
    });

    onAddSupplier(createdSupplier);
    return { supplierRecord: createdSupplier, created: true, error: null };
  };

  const handleImportSupplier = (entry) => {
    const { supplierRecord, created, error } = ensureSupplierRecord(entry);

    if (error || !supplierRecord) {
      setStatusMessage(error || `Unable to import ${entry.supplier.name}.`);
      return;
    }

    if (!created) {
      setStatusMessage(`${supplierRecord.name} is already in the supplier directory.`);
      return;
    }

    setStatusMessage(`Imported supplier ${supplierRecord.name} (Prospect ? Contacted).`);
  };

  const handleRequestQuote = (entry, product) => {
    if (typeof onAddQuote !== "function") {
      setStatusMessage(`Cannot request quote for ${entry.supplier.name}: quote creation handler is unavailable.`);
      return;
    }

    const { supplierRecord, error } = ensureSupplierRecord(entry);

    if (error || !supplierRecord) {
      setStatusMessage(error || `Cannot request quote for ${entry.supplier.name}: supplier record unavailable.`);
      return;
    }

    const candidateNote = `Candidate product: ${product.label} (${product.architecture}). RFQ status: ${entry.rfqOutreach.statusSummary}. Technical specs and pricing unverified (null) pending manufacturer datasheet.`;

    const duplicateQuote = quotes.find(
      (quote) =>
        quote.supplierId === supplierRecord.id &&
        quote.status === "Requested" &&
        normalizeText(quote.notes).includes(normalizeText(product.label))
    );

    if (duplicateQuote) {
      setStatusMessage(`Requested quote for ${entry.supplier.name} (${product.label}) is already logged.`);
      return;
    }

    const requestedQuote = createQuote({
      supplierId: supplierRecord.id,
      status: "Requested",
      amount: null,
      currency: product.commercial?.currency || "USD",
      sourceUrl: product.datasheetUrl || entry.supplier.website,
      notes: candidateNote,
    });

    onAddQuote(requestedQuote);
    setStatusMessage(`Logged Requested quote for ${entry.supplier.name} linked to supplier ID ${supplierRecord.id}.`);
  };

  return (
    <section className="motor-supplier-intelligence-panel" aria-labelledby="motor-supplier-intelligence-heading">
      <div className="panel-header">
        <h3 id="motor-supplier-intelligence-heading">Motor Supplier Intelligence &amp; RFQ Tracker</h3>
        <p>
          Manufacturer outreach status and unverified traction motor candidates. Unverified specifications and pricing remain null until authoritative datasheets are received.
        </p>
      </div>

      <div className="intelligence-search">
        <label htmlFor="motor-supplier-search">Filter Motor Suppliers</label>
        <input
          id="motor-supplier-search"
          type="search"
          placeholder="Search Cascadia Motion, Dana TM4, Inovance..."
          value={searchTerm}
          onChange={(event) => setSearchTerm(event.target.value)}
        />
      </div>

      {statusMessage && (
        <p role="status" className="intelligence-status-banner">
          {statusMessage}
        </p>
      )}

      <div className="motor-supplier-grid">
        {filteredEntries.map((entry) => {
          const existingSupplier = findMatchingSupplier(suppliers, entry);
          return (
            <article key={entry.id} className="motor-supplier-card">
              <header>
                <h4>{entry.supplier.name}</h4>
                <p>
                  <strong>Supplier Identity:</strong> {entry.supplier.verificationStatus} ?{" "}
                  <a href={entry.supplier.website} target="_blank" rel="noreferrer">
                    {entry.supplier.website}
                  </a>
                </p>
                <p>
                  <strong>RFQ Outreach:</strong> {entry.rfqOutreach.statusSummary}
                </p>
                <p>{entry.rfqOutreach.notes}</p>
              </header>

              <div>
                <button
                  type="button"
                  onClick={() => handleImportSupplier(entry)}
                  disabled={Boolean(existingSupplier)}
                >
                  {existingSupplier ? "Supplier Imported" : `Import ${entry.supplier.name}`}
                </button>
              </div>

              {entry.candidateProducts.map((product) => {
                const alreadyRequested = Boolean(
                  existingSupplier &&
                    quotes.some(
                      (quote) =>
                        quote.supplierId === existingSupplier.id &&
                        quote.status === "Requested" &&
                        normalizeText(quote.notes).includes(normalizeText(product.label))
                    )
                );

                return (
                  <div key={product.id} className="motor-candidate-item">
                    <h5>{product.label}</h5>
                    <p>
                      <strong>Architecture:</strong> {product.architecture} ?{" "}
                      <strong>Provenance:</strong> {product.provenance} ({product.verificationStatus})
                    </p>
                    <dl>
                      <div>
                        <dt>Peak Power</dt>
                        <dd>{formatNullableSpec(product.specs.peakPowerKw, "kW")}</dd>
                      </div>
                      <div>
                        <dt>Continuous Power</dt>
                        <dd>{formatNullableSpec(product.specs.continuousPowerKw, "kW")}</dd>
                      </div>
                      <div>
                        <dt>Peak Torque</dt>
                        <dd>{formatNullableSpec(product.specs.peakTorqueNm, "Nm")}</dd>
                      </div>
                      <div>
                        <dt>Weight</dt>
                        <dd>{formatNullableSpec(product.specs.weightLb, "lb")}</dd>
                      </div>
                      <div>
                        <dt>Quoted Price</dt>
                        <dd>{formatNullableSpec(product.commercial.quotedAmount, product.commercial.currency)}</dd>
                      </div>
                    </dl>
                    <p>{product.notes}</p>
                    <button
                      type="button"
                      onClick={() => handleRequestQuote(entry, product)}
                      disabled={alreadyRequested}
                    >
                      {alreadyRequested ? "RFQ Quote Requested" : `Request Quote (${entry.supplier.name})`}
                    </button>
                  </div>
                );
              })}
            </article>
          );
        })}
      </div>
    </section>
  );
}
