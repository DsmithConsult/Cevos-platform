
const MAX_GEOMETRY_BYTES = 100 * 1024 * 1024;
const MAX_MANIFEST_BYTES = 5 * 1024 * 1024;

const SUPPORTED_GEOMETRY = [".stl", ".step", ".stp"];

const getExtension = (fileName = "") => {
  const index = fileName.lastIndexOf(".");
  return index < 0 ? "" : fileName.slice(index).toLowerCase();
};

export function validateCadImportFile(file) {
  if (!file || typeof file.name !== "string") {
    return { valid: false, reason: "No valid file selected." };
  }

  const extension = getExtension(file.name);

  if (SUPPORTED_GEOMETRY.includes(extension)) {
    if (file.size > MAX_GEOMETRY_BYTES) {
      return { valid: false, reason: "Geometry file exceeds 100 MB." };
    }

    return {
      valid: true,
      category: "geometry",
      format: extension.slice(1),
      verificationStatus: "imported-unverified",
    };
  }

  if (extension === ".json") {
    if (file.size > MAX_MANIFEST_BYTES) {
      return { valid: false, reason: "Manifest exceeds 5 MB." };
    }

    return {
      valid: true,
      category: "manifest",
      format: "json",
      verificationStatus: "imported-unverified",
    };
  }

  return {
    valid: false,
    reason: "Supported formats: STL, STEP, STP and JSON.",
  };
}

export async function readCadManifest(file) {
  const validation = validateCadImportFile(file);

  if (!validation.valid || validation.category !== "manifest") {
    throw new Error(validation.reason || "A JSON manifest is required.");
  }

  let manifest;

  try {
    manifest = JSON.parse(await file.text());
  } catch {
    throw new Error("The selected file is not valid JSON.");
  }

  if (
    manifest?.schema !== "CEVOS-CAD-ENGINEERING-MANIFEST" ||
    manifest?.schemaVersion !== "1.0.0"
  ) {
    throw new Error("Unsupported C-EVOS CAD manifest schema.");
  }

  return {
    fileName: file.name,
    schemaVersion: manifest.schemaVersion,
    generatedAt: manifest.generatedAt ?? null,
    project: manifest.project ?? {},
    vehicle: manifest.vehicle ?? {},
    units: manifest.units ?? {},
    coordinateSystem: manifest.coordinateSystem ?? {},
    components: manifest.components ?? {},
    placementOffsets: manifest.placementOffsets ?? {},
    engineeringLimitations: manifest.engineeringLimitations ?? [],
    verificationStatus: "imported-unverified",
  };
}

export function createCadGeometryRecord(file) {
  const validation = validateCadImportFile(file);

  if (!validation.valid || validation.category !== "geometry") {
    throw new Error(validation.reason || "A supported geometry file is required.");
  }

  return {
    file,
    fileName: file.name,
    format: validation.format,
    sizeBytes: file.size,
    verificationStatus: "imported-unverified",
    source: "external-cad-import",
    importedAt: new Date().toISOString(),
  };
}
