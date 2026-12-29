
import JSZip from "jszip";
import { buildCadAssemblyExport } from "./cadAssemblyExport.js";
import {
  createGroundReferencedMeasurementRegister,
} from "./groundReferencedMeasurements.js";

export async function buildCadAssemblyArchive(
  configuration,
  options = {},
) {
  const assembly = buildCadAssemblyExport(configuration, options);
  const measurementRegister =
    createGroundReferencedMeasurementRegister();

  const zip = new JSZip();

  for (const file of assembly.files) {
    zip.file(`geometry/${file.fileName}`, file.content);
  }

  zip.file(
    "CEVOS-CAD-assembly-manifest.json",
    JSON.stringify(assembly.manifest, null, 2),
  );

  zip.file(
    "CEVOS-QX60-ground-measurement-register.json",
    JSON.stringify(measurementRegister, null, 2),
  );

  zip.file(
    "README.txt",
    [
      "C-EVOS CAD ASSEMBLY EXPORT",
      "",
      "Geometry units: millimeters",
      "Scope: planning-only",
      "Fitment: not performed",
      "",
      "CONTENTS",
      "",
      "- geometry/: Individual conceptual STL files",
      "- CEVOS-CAD-assembly-manifest.json: Assembly metadata",
      "- CEVOS-QX60-ground-measurement-register.json: Ground-referenced measurement register",
      "",
      "Import individual STL files into FreeCAD.",
      "Use the JSON manifest to identify objects and their planning coordinates.",
      "Use the measurement register to document future physical donor measurements.",
      "",
      "Unmeasured coordinates are intentionally null.",
      "These files are conceptual planning geometry, not measured donor CAD.",
      "Do not use this package as manufacturing or fitment approval.",
    ].join("\n"),
  );

  return zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
}
