const unknownProvenance = () => ({
  status: "unknown",
  notes: null,
});

const legacyPriceProvenance = () => ({
  status: "legacy-unverified",
  notes: "Existing C-EVOS catalog price retained; source and pricing scope were not recorded.",
});

const battery = ({
  id,
  name,
  capacity,
  cost,
  chemistry,
  workhorseTier = null,
  intendedVehicleSegment = null,
  packageDescription = null,
}) => ({
  id,
  name,
  capacity,
  cost,
  workhorseTier,
  intendedVehicleSegment,
  packageDescription,
  entryStatus: "user-provided",
  weightLb: null,
  weightSourceUrl: null,
  chemistry: chemistry ?? null,
  usableCapacityKWh: null,
  packSpecificEnergyWhKg: null,
  dimensions: {
    lengthMm: null,
    widthMm: null,
    heightMm: null,
  },
  voltageV: null,
  maxDischargePowerKw: null,
  charging: {
    acPowerKw: null,
    dcPowerKw: null,
    maxChargeRateC: null,
  },
  costs: {
    currency: "USD",
    cellPrice: null,
    completePackPrice: cost,
    installedConversionSystemPrice: null,
  },
  requirements: {
    bms: null,
    thermalManagement: null,
  },
  supplier: {
    name: null,
    url: null,
  },
  warranty: {
    years: null,
    miles: null,
    assumptions: null,
  },
  measurementOverride: {
    packWeightLb: null,
    engineerName: null,
    engineerCredential: null,
    measuredAt: null,
    evidenceUrl: null,
    notes: null,
    applied: false,
    previousPackWeightLb: null,
    previousPackWeightProvenance: null,
  },
  specificationProvenance: {
    chemistry: chemistry
      ? { status: "legacy-unverified", notes: "Inferred only from the existing pack name." }
      : unknownProvenance(),
    grossCapacityKWh: {
      status: "legacy-unverified",
      notes: "Existing C-EVOS battery capacity retained; no pack-level datasheet was recorded.",
    },
    usableCapacityKWh: unknownProvenance(),
    packSpecificEnergyWhKg: unknownProvenance(),
    packWeightLb: unknownProvenance(),
    lengthMm: unknownProvenance(),
    widthMm: unknownProvenance(),
    heightMm: unknownProvenance(),
    voltageV: unknownProvenance(),
    maxDischargePowerKw: unknownProvenance(),
    acPowerKw: unknownProvenance(),
    dcPowerKw: unknownProvenance(),
    maxChargeRateC: unknownProvenance(),
    cellPrice: unknownProvenance(),
    completePackPrice: cost === null ? unknownProvenance() : legacyPriceProvenance(),
    installedConversionSystemPrice: unknownProvenance(),
  },
});

const batteries = [
  battery({
    id: "95kwh",
    name: "95 kWh NMC Pack",
    capacity: 95,
    cost: 11500,
    chemistry: "NMC",
  }),
  battery({
    id: "75kwh",
    name: "75 kWh NMC Pack",
    capacity: 75,
    cost: 9000,
    chemistry: "NMC",
  }),
  battery({
    id: "120kwh",
    name: "120 kWh NMC Pack",
    capacity: 120,
    cost: 14000,
    chemistry: "NMC",
  }),
  battery({
    id: "workhorse-50kwh",
    name: "Workhorse 50 kWh Pack",
    capacity: 50,
    cost: null,
    workhorseTier: "Workhorse 50",
    intendedVehicleSegment: "Efficient compact vehicles and selected sedans",
    packageDescription: "Entry-level consumer conversion reference configuration.",
  }),
  battery({
    id: "workhorse-60kwh",
    name: "Workhorse 60 kWh Pack",
    capacity: 60,
    cost: null,
    workhorseTier: "Workhorse 60",
    intendedVehicleSegment: "Mainstream consumer sedans",
    packageDescription: "Primary engineering reference configuration.",
  }),
  battery({
    id: "workhorse-80kwh",
    name: "Workhorse 80 kWh Pack",
    capacity: 80,
    cost: null,
    workhorseTier: "Workhorse 80",
    intendedVehicleSegment: "Selected larger sedans and crossovers",
    packageDescription: "Extended-range consumer conversion reference configuration.",
  }),
];

export default batteries;