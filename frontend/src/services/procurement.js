export const SUPPLIER_STATUSES = Object.freeze([
  "Prospect",
  "Active",
  "Preferred",
  "Inactive",
]);

export const QUOTE_STATUSES = Object.freeze([
  "Draft",
  "Requested",
  "Received",
  "Under Review",
  "Approved",
  "Rejected",
  "Expired",
  "Superseded",
]);

export const CURRENCIES = Object.freeze(["USD", "EUR", "CAD", "GBP"]);

export const SUPPLIER_ONBOARDING_STATUSES = Object.freeze([
  "Prospect",
  "Contacted",
  "Qualification Review",
  "Approved",
  "Rejected",
]);

export const SUPPLIER_ONBOARDING_CHECKLIST = Object.freeze([
  { id: "identity-verification", label: "Supplier identity verified" },
  { id: "contact-verification", label: "Primary contact verified" },
  { id: "insurance-verification", label: "Insurance coverage verified" },
  { id: "quality-documentation", label: "Quality and traceability documentation recorded" },
  { id: "capability-review", label: "Technical capability reviewed" },
  { id: "commercial-review", label: "Commercial terms reviewed" },
  { id: "approval-record", label: "Approval disposition recorded" },
]);

const makeId = (prefix) => `${prefix}-${globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}`;

const normalizeDate = (value) => typeof value === "string" ? value : "";

export const createSupplier = (overrides = {}) => {
  const supplier = {
    id: makeId("supplier"),
    name: "",
    website: "",
    contactName: "",
    email: "",
    phone: "",
    status: "Prospect",
    onboardingStatus: "Prospect",
    onboardingOwner: "",
    onboardingDueDate: "",
    onboardingEvidenceId: "",
    onboardingChecklist: Object.fromEntries(SUPPLIER_ONBOARDING_CHECKLIST.map((item) => [item.id, false])),
    onboardingNotes: "",
    approvalDate: "",
    notes: "",
    ...overrides,
  };
  return normalizeSupplier(supplier);
};

export const normalizeSupplier = (supplier) => {
  if (!supplier || typeof supplier !== "object") throw new TypeError("Supplier must be an object.");
  return {
    id: typeof supplier.id === "string" && supplier.id ? supplier.id : makeId("supplier"),
    name: typeof supplier.name === "string" ? supplier.name : "",
    website: typeof supplier.website === "string" ? supplier.website : "",
    contactName: typeof supplier.contactName === "string" ? supplier.contactName : "",
    email: typeof supplier.email === "string" ? supplier.email : "",
    phone: typeof supplier.phone === "string" ? supplier.phone : "",
    status: SUPPLIER_STATUSES.includes(supplier.status) ? supplier.status : "Prospect",
    onboardingStatus: SUPPLIER_ONBOARDING_STATUSES.includes(supplier.onboardingStatus) ? supplier.onboardingStatus : "Prospect",
    onboardingOwner: typeof supplier.onboardingOwner === "string" ? supplier.onboardingOwner : "",
    onboardingDueDate: normalizeDate(supplier.onboardingDueDate),
    onboardingEvidenceId: typeof supplier.onboardingEvidenceId === "string" ? supplier.onboardingEvidenceId : "",
    onboardingChecklist: Object.fromEntries(SUPPLIER_ONBOARDING_CHECKLIST.map((item) => [
      item.id,
      Boolean(supplier.onboardingChecklist?.[item.id]),
    ])),
    onboardingNotes: typeof supplier.onboardingNotes === "string" ? supplier.onboardingNotes : "",
    approvalDate: normalizeDate(supplier.approvalDate),
    notes: typeof supplier.notes === "string" ? supplier.notes : "",
  };
};

export const normalizeSuppliers = (suppliers = []) => (
  Array.isArray(suppliers) ? suppliers.map(normalizeSupplier) : []
);

export const createQuote = (overrides = {}) => {
  const quote = {
    id: makeId("quote"),
    supplierId: "",
    bomLineId: "",
    linkedTaskId: "",
    evidenceId: "",
    quoteNumber: "",
    revision: "",
    issuedAt: "",
    validUntil: "",
    amount: null,
    currency: "USD",
    status: "Draft",
    sourceUrl: "",
    terms: "",
    notes: "",
    supersedesQuoteId: null,
    ...overrides,
  };
  return normalizeQuote(quote);
};

export const normalizeQuote = (quote) => {
  if (!quote || typeof quote !== "object") throw new TypeError("Quote must be an object.");
  const amount = quote.amount == null || quote.amount === "" ? null : Number(quote.amount);
  return {
    id: typeof quote.id === "string" && quote.id ? quote.id : makeId("quote"),
    supplierId: typeof quote.supplierId === "string" ? quote.supplierId : "",
    bomLineId: typeof quote.bomLineId === "string" ? quote.bomLineId : "",
    linkedTaskId: typeof quote.linkedTaskId === "string" ? quote.linkedTaskId : "",
    evidenceId: typeof quote.evidenceId === "string" ? quote.evidenceId : "",
    quoteNumber: typeof quote.quoteNumber === "string" ? quote.quoteNumber : "",
    revision: typeof quote.revision === "string" ? quote.revision : "",
    issuedAt: normalizeDate(quote.issuedAt),
    validUntil: normalizeDate(quote.validUntil),
    amount: amount != null && Number.isFinite(amount) && amount >= 0 ? amount : null,
    currency: CURRENCIES.includes(quote.currency) ? quote.currency : "USD",
    status: QUOTE_STATUSES.includes(quote.status) ? quote.status : "Draft",
    sourceUrl: typeof quote.sourceUrl === "string" ? quote.sourceUrl : "",
    terms: typeof quote.terms === "string" ? quote.terms : "",
    notes: typeof quote.notes === "string" ? quote.notes : "",
    supersedesQuoteId: typeof quote.supersedesQuoteId === "string" ? quote.supersedesQuoteId : null,
  };
};

export const normalizeQuotes = (quotes = []) => (
  Array.isArray(quotes) ? quotes.map(normalizeQuote) : []
);

export const updateSupplier = (suppliers, supplierId, updates) => normalizeSuppliers(
  normalizeSuppliers(suppliers).map((supplier) => supplier.id === supplierId
    ? normalizeSupplier({ ...supplier, ...updates })
    : supplier),
);

export const addSupplier = (suppliers, overrides = {}) => normalizeSuppliers([
  ...normalizeSuppliers(suppliers),
  createSupplier(overrides),
]);

export const removeSupplier = (suppliers, supplierId) => normalizeSuppliers(
  normalizeSuppliers(suppliers).filter((supplier) => supplier.id !== supplierId),
);

export const updateQuote = (quotes, quoteId, updates) => normalizeQuotes(
  normalizeQuotes(quotes).map((quote) => quote.id === quoteId
    ? normalizeQuote({ ...quote, ...updates })
    : quote),
);

export const addQuote = (quotes, overrides = {}) => normalizeQuotes([
  ...normalizeQuotes(quotes),
  createQuote(overrides),
]);

export const removeQuote = (quotes, quoteId) => normalizeQuotes(
  normalizeQuotes(quotes).filter((quote) => quote.id !== quoteId),
);

export const validateSupplierOnboarding = (supplier) => {
  const normalized = normalizeSupplier(supplier);
  const missing = SUPPLIER_ONBOARDING_CHECKLIST
    .filter((item) => !normalized.onboardingChecklist[item.id])
    .map((item) => item.label);
  if (normalized.onboardingStatus === "Approved") {
    if (!normalized.approvalDate) missing.push("Approval date");
    if (!normalized.onboardingEvidenceId) missing.push("Approval evidence reference");
  }
  return { valid: missing.length === 0, missing };
};

export const getSupplierOnboardingSummary = (suppliers = []) => {
  const normalizedSuppliers = normalizeSuppliers(suppliers);
  const counts = Object.fromEntries(SUPPLIER_ONBOARDING_STATUSES.map((status) => [
    status,
    normalizedSuppliers.filter((supplier) => supplier.onboardingStatus === status).length,
  ]));
  const incomplete = normalizedSuppliers.filter((supplier) => !validateSupplierOnboarding(supplier).valid).length;
  return { ...counts, incomplete };
};

export const getProcurementSummary = ({ suppliers = [], quotes = [], bomLines = [] } = {}) => {
  const normalizedSuppliers = normalizeSuppliers(suppliers);
  const normalizedQuotes = normalizeQuotes(quotes);
  const acceptedQuotes = normalizedQuotes.filter((quote) => quote.status === "Approved");
  const openQuotes = normalizedQuotes.filter((quote) => (
    ["Draft", "Requested", "Received", "Under Review"].includes(quote.status)
  )).length;
  const quotedAmount = acceptedQuotes.reduce((total, quote) => total + (quote.amount ?? 0), 0);
  const linkedBomLines = new Set(normalizedQuotes.map((quote) => quote.bomLineId).filter(Boolean));
  const missingQuotes = bomLines.filter((line) => line.required && !linkedBomLines.has(line.id)).length;
  return {
    supplierCount: normalizedSuppliers.length,
    quoteCount: normalizedQuotes.length,
    openQuotes,
    approvedQuotes: acceptedQuotes.length,
    approvedAmount: quotedAmount,
    missingQuotes,
  };
};

const toTitleCase = (raw) => raw
  .replace(/[-_]+/g, " ")
  .replace(/\s+/g, " ")
  .trim()
  .replace(/\b\w/g, (ch) => ch.toUpperCase());

export const parseSupplierListing = ({ url = "", snippet = "" } = {}) => {
  const cleanUrl = String(url || "").trim();
  const text = String(snippet || "").trim();
  let supplierName = "";
  let itemTitle = "";
  let unitPrice = null;
  let quantity = 1;
  let leadTime = "";

  if (cleanUrl) {
    try {
      const parsed = new URL(cleanUrl.startsWith("http") ? cleanUrl : `https://${cleanUrl}`);
      const host = parsed.hostname.toLowerCase();
      if (host.endsWith(".en.alibaba.com") || host.endsWith(".alibaba.com")) {
        const sub = host.split(".")[0];
        if (sub && sub !== "www" && sub !== "m" && sub !== "offer") {
          supplierName = toTitleCase(sub);
        }
      } else {
        const domainBase = host.replace(/^www\./, "").split(".")[0];
        if (domainBase) supplierName = toTitleCase(domainBase);
      }
      const productMatch = parsed.pathname.match(/\/product-detail\/([^_/]+)/i);
      if (productMatch?.[1]) {
        itemTitle = toTitleCase(decodeURIComponent(productMatch[1]));
      }
    } catch {
      // Ignore malformed URL during typing
    }
  }

  if (text) {
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const companyLine = lines.find((l) => /\b(co\.,?\s*ltd|limited|technology|tech|corp|inc|power|motor|battery|energy)\b/i.test(l) && l.length <= 90);
    if (companyLine) supplierName = companyLine;

    if (!itemTitle && lines[0]) {
      itemTitle = lines[0].slice(0, 120);
    }

    const priceMatch = text.match(/(?:US\s*)?\$\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i);
    if (priceMatch?.[1]) {
      const parsedPrice = Number(priceMatch[1].replace(/,/g, ""));
      if (Number.isFinite(parsedPrice) && parsedPrice > 0) unitPrice = parsedPrice;
    }

    const moqMatch = text.match(/(?:min\.?\s*order|moq)\s*:?\s*([0-9]+)/i);
    if (moqMatch?.[1]) {
      const parsedQty = Number(moqMatch[1]);
      if (Number.isFinite(parsedQty) && parsedQty >= 1) quantity = parsedQty;
    }

    const leadMatch = text.match(/(?:lead\s*time|delivery)\s*:?\s*([0-9]+(?:\s*[-–]\s*[0-9]+)?\s*(?:days?|weeks?))/i);
    if (leadMatch?.[1]) {
      leadTime = leadMatch[1].trim();
    }
  }

  const normalizedUrl = cleanUrl
    ? (cleanUrl.startsWith("http://") || cleanUrl.startsWith("https://") ? cleanUrl : `https://${cleanUrl}`)
    : "";

  return {
    supplierName: supplierName || "Imported Supplier",
    website: normalizedUrl,
    itemTitle,
    unitPrice,
    quantity,
    leadTime,
  };
};
