export const EXTRA_DEMO_PRESETS = {
  camry: {
    vehicleIds: ["camry-2018"],
    batteryBaseIds: ["workhorse-60kwh", "workhorse-80kwh"],
    batteryOverride: { name: "60 kWh LFP 2-Zone Sedan Pack", chemistry: "LFP", capacity: 60, usableCapacityKWh: 57.6, weightLb: 790, cost: 9600 },
    motorId: "hyperdrive180", motorCost: 3800,
    inverterLabel: "180 kW 400V FWD transaxle inverter (planning estimate)",
    energyConsumptionKWhPerMile: 0.24, targetMinRangeMiles: 220, targetMaxRangeMiles: 280,
    layoutPreset: "2-zone-front-rear", evidencePrefix: "demo://camry",
    notes: "2018 Toyota Camry midsize fleet demo (400V FWD single-speed transaxle, 2-zone split pack)."
  },
  f150: {
    vehicleIds: ["f150-2018"],
    batteryBaseIds: ["workhorse-80kwh", "workhorse-60kwh"],
    batteryOverride: { name: "120 kWh LFP 3-Zone Frame-Rail Pack", chemistry: "LFP", capacity: 120, usableCapacityKWh: 115.2, weightLb: 1520, cost: 17800 },
    motorId: "hyperdrive250", motorCost: 4900,
    inverterLabel: "250 kW 400V heavy-duty traction inverter (planning estimate)",
    energyConsumptionKWhPerMile: 0.46, targetMinRangeMiles: 220, targetMaxRangeMiles: 280,
    layoutPreset: "3-zone-front-tunnel-rear", evidencePrefix: "demo://f150",
    notes: "2018 Ford F-150 4WD pickup demo (400V scalable platform, 3-zone ladder-frame rail pack)."
  }
};
