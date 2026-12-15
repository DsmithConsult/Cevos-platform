import { createSpecificationProvenance } from "./componentProvenance.js";

const legacySpecification = (label) => createSpecificationProvenance({
  status: "legacy-unverified",
  notes: `${label} was retained from the existing C-EVOS catalog; exact source URL and conditions were not recorded.`,
  sourceType: "Legacy C-EVOS catalog",
});

const unknownSpecification = () => createSpecificationProvenance();

const motor = ({ id, name, power, torque, cost }) => ({
  id,
  name,
  power,
  torque,
  cost,
  weightLb: null,
  weightSourceUrl: null,
  voltageV: null,
  coolingMethod: null,
  supplier: { name: null, url: null },
  exactIdentity: {
    manufacturer: null,
    modelSku: null,
    datasheetTitle: null,
    documentRevision: null,
    documentUrl: null,
  },
  sourceUrl: null,
  sourceType: "Legacy C-EVOS catalog",
  verificationStatus: "Unreviewed",
  lastReviewedDate: null,
  entryStatus: "user-provided",
  specificationProvenance: {
    name: legacySpecification("Motor name"),
    power: legacySpecification("Power rating"),
    torque: legacySpecification("Torque rating"),
    voltageV: unknownSpecification(),
    weightLb: unknownSpecification(),
    coolingMethod: unknownSpecification(),
    cost: legacySpecification("Catalog price"),
    supplierName: unknownSpecification(),
    supplierUrl: unknownSpecification(),
    exactIdentityManufacturer: unknownSpecification(),
    exactIdentityModelSku: unknownSpecification(),
    exactIdentityDatasheetTitle: unknownSpecification(),
    exactIdentityDocumentRevision: unknownSpecification(),
    exactIdentityDocumentUrl: unknownSpecification(),
  },
});

const motors = [
  motor({ id: "hyperdrive250", name: "Phoenix HyperDrive 250", power: 250, torque: 450, cost: 4800 }),
  motor({ id: "hyperdrive180", name: "Phoenix HyperDrive 180", power: 180, torque: 350, cost: 3900 }),
  motor({ id: "hyperdrive300", name: "Phoenix HyperDrive 300", power: 300, torque: 550, cost: 6200 }),
];

export default motors;