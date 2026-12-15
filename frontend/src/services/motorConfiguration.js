import {
  COMPONENT_ENTRY_STATUSES,
  COMPONENT_VERIFICATION_STATUSES,
} from "../data/componentProvenance.js";

const provenanceKeyByPath = Object.freeze({
  name: "name",
  power: "power",
  torque: "torque",
  voltageV: "voltageV",
  weightLb: "weightLb",
  coolingMethod: "coolingMethod",
  cost: "cost",
  "supplier.name": "supplierName",
  "supplier.url": "supplierUrl",
  "exactIdentity.manufacturer": "exactIdentityManufacturer",
  "exactIdentity.modelSku": "exactIdentityModelSku",
  "exactIdentity.datasheetTitle": "exactIdentityDatasheetTitle",
  "exactIdentity.documentRevision": "exactIdentityDocumentRevision",
  "exactIdentity.documentUrl": "exactIdentityDocumentUrl",
});

export const mergeMotorConfiguration = (catalogMotor, savedMotor) => {
  if (!catalogMotor) return null;
  if (!savedMotor || typeof savedMotor !== "object") return structuredClone(catalogMotor);
  return {
    ...structuredClone(catalogMotor),
    ...structuredClone(savedMotor),
    supplier: {
      ...structuredClone(catalogMotor.supplier ?? {}),
      ...structuredClone(savedMotor.supplier ?? {}),
    },
    exactIdentity: {
      ...structuredClone(catalogMotor.exactIdentity ?? {}),
      ...structuredClone(savedMotor.exactIdentity ?? {}),
    },
    specificationProvenance: {
      ...structuredClone(catalogMotor.specificationProvenance ?? {}),
      ...structuredClone(savedMotor.specificationProvenance ?? {}),
    },
  };
};

const setAtPath = (object, path, value) => {
  const keys = path.split(".");
  const result = structuredClone(object);
  let target = result;
  for (const key of keys.slice(0, -1)) target = target[key];
  target[keys.at(-1)] = value;
  return result;
};

export const updateMotorConfiguration = (motor, path, value) => {
  if (!motor || typeof motor !== "object") throw new TypeError("Motor configuration is required.");
  const updated = setAtPath(motor, path, value);
  const fieldKey = provenanceKeyByPath[path];
  if (path === "entryStatus") {
    if (!COMPONENT_ENTRY_STATUSES.includes(value)) {
      throw new RangeError("Motor entry status must be user-provided or estimated.");
    }
    return updated;
  }
  if (!fieldKey) return updated;

  const existing = updated.specificationProvenance?.[fieldKey] ?? {};
  const isEmpty = value === null || value === "";
  const isLegacyValue = ["power", "torque", "cost", "name"].includes(fieldKey)
    && motor.specificationProvenance?.[fieldKey]?.status === "legacy-unverified";
  updated.specificationProvenance = {
    ...updated.specificationProvenance,
    [fieldKey]: {
      ...existing,
      status: isEmpty ? "unknown" : isLegacyValue ? "legacy-unverified" : updated.entryStatus || "user-provided",
      notes: isEmpty ? null : existing.notes || "Entered in project configuration; not independently verified.",
      verificationStatus: "Unreviewed",
      lastReviewedDate: null,
    },
  };
  return updated;
};

export const updateMotorProvenance = (motor, fieldKey, property, value) => {
  if (!motor || typeof motor !== "object") throw new TypeError("Motor configuration is required.");
  if (property === "verificationStatus" && !COMPONENT_VERIFICATION_STATUSES.includes(value)) {
    throw new RangeError("Motor verification status is not supported.");
  }
  return setAtPath(motor, `specificationProvenance.${fieldKey}.${property}`, value || null);
};