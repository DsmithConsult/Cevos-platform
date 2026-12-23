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
  const cleanSnippet = String(snippet || "").trim();
  const lines = cleanSnippet.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  let channel = "Direct / Web";
  let urlSlugTitle = "";
  let inferredSupplierFromSlug = "";
  let itemId = "";

  if (/alibaba\.com/i.test(cleanUrl)) {
    channel = "Alibaba";
    const slugMatch = cleanUrl.match(/\/product-detail\/([^_/?#]+)(?:_(\d+))?/i);
    if (slugMatch?.[1]) {
      urlSlugTitle = decodeURIComponent(slugMatch[1]).replace(/[-+]+/g, " ").trim();
      const firstToken = urlSlugTitle.split(/\s+/)[0] || "";
      if (/^[A-Z0-9]{2,12}$/.test(firstToken)) inferredSupplierFromSlug = firstToken;
    }
    if (slugMatch?.[2]) itemId = slugMatch[2];
  } else if (/ebay\./i.test(cleanUrl)) {
    channel = "eBay";
    const ebayMatch = cleanUrl.match(/\/itm\/(?:([^/?#]+)\/)?(\d{9,15})/i);
    if (ebayMatch?.[1]) {
      urlSlugTitle = decodeURIComponent(ebayMatch[1]).replace(/[-+]+/g, " ").trim();
    }
    if (ebayMatch?.[2]) itemId = ebayMatch[2];
  }

  let supplierName = inferredSupplierFromSlug;
  if (cleanUrl) {
    try {
      const parsedUrl = new URL(/^https?:\/\//i.test(cleanUrl) ? cleanUrl : `https://${cleanUrl}`);
      const host = parsedUrl.hostname.replace(/^www\./i, "");
      if (host.endsWith(".en.alibaba.com")) {
        supplierName = host.replace(".en.alibaba.com", "").replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
      } else if (!supplierName && !/^(www\.)?(alibaba|ebay)\./i.test(host)) {
        supplierName = host.split(".")[0].replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
      } else if (!supplierName && channel === "eBay") {
        supplierName = "eBay Seller";
      } else if (!supplierName && channel === "Alibaba") {
        supplierName = "Alibaba Supplier";
      }
    } catch {
      // ignore malformed URL
    }
  }

  const sellerMatch = cleanSnippet.match(/(?:seller|store|company|manufacturer|supplier)\s*[:\-]\s*([^\n|·]+)/i);
  if (sellerMatch?.[1]) supplierName = sellerMatch[1].trim();
  if (!supplierName) supplierName = lines[0] || "Web Supplier";

  const priceMatch = cleanSnippet.match(/(?:US\s*)?\$\s*([0-9,]+(?:\.[0-9]{1,2})?)/i);
  const unitPrice = priceMatch ? Number(priceMatch[1].replace(/,/g, "")) : null;

  const shippingMatch = cleanSnippet.match(/(?:\+\s*|shipping\s*[:\-]?\s*)(?:US\s*)?\$\s*([0-9,]+(?:\.[0-9]{1,2})?)/i);
  const freeShipping = /free\s+shipping/i.test(cleanSnippet);
  const shippingCost = freeShipping ? 0 : (shippingMatch ? Number(shippingMatch[1].replace(/,/g, "")) : null);

  const moqMatch = cleanSnippet.match(/(?:min\.?\s*order|moq)\s*[:\-]?\s*(\d+)/i);
  const quantity = moqMatch ? Math.max(1, Number(moqMatch[1])) : 1;

  const leadMatch = cleanSnippet.match(/(?:lead\s*time|delivery|est\.?\s*delivery)\s*[:\-]?\s*([^\n.;]+)/i);
  const leadTime = leadMatch ? leadMatch[1].trim() : "";

  const incotermMatch = cleanSnippet.match(/\b(DDP|DDU|CIF|FOB|EXW|DAP)\b/i);
  const incoterm = incotermMatch ? incotermMatch[1].toUpperCase() : "";

  const conditionMatch = cleanSnippet.match(/\b(Brand New|New|Used|Remanufactured|Refurbished|Salvage|For parts)\b/i);
  const condition = conditionMatch ? conditionMatch[1] : "";

  const itemTitle = lines.find((l) => !/^https?:\/\//i.test(l) && l.length > 4) || urlSlugTitle || "";

  return {
    channel,
    itemId,
    supplierName,
    website: cleanUrl,
    itemTitle,
    unitPrice,
    shippingCost,
    freeShipping,
    quantity,
    leadTime,
    incoterm,
    condition,
  };
};
