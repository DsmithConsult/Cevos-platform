export const COMPONENT_VERIFICATION_STATUSES = Object.freeze([
  "Unreviewed",
  "Reviewed",
  "Verified",
]);

export const COMPONENT_ENTRY_STATUSES = Object.freeze(["user-provided", "estimated"]);

export const createSpecificationProvenance = ({
  status = "unknown",
  notes = null,
  sourceUrl = null,
  sourceType = null,
  verificationStatus = "Unreviewed",
  lastReviewedDate = null,
} = {}) => ({
  status,
  notes,
  sourceUrl,
  sourceType,
  verificationStatus,
  lastReviewedDate,
});

export const normalizeSpecificationProvenance = (provenance = {}) => ({
  status: typeof provenance.status === "string" ? provenance.status : "unknown",
  notes: typeof provenance.notes === "string" ? provenance.notes : null,
  sourceUrl: typeof provenance.sourceUrl === "string" ? provenance.sourceUrl : null,
  sourceType: typeof provenance.sourceType === "string" ? provenance.sourceType : null,
  verificationStatus: COMPONENT_VERIFICATION_STATUSES.includes(provenance.verificationStatus)
    ? provenance.verificationStatus
    : "Unreviewed",
  lastReviewedDate: typeof provenance.lastReviewedDate === "string" ? provenance.lastReviewedDate : null,
});