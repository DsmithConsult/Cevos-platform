# QX60 Value Inventory

Confidence levels follow the repository matrix: L0 legacy, L1 OEM, L2 supplier, L3 physical measurement, L4 engineering review. “Verified” below is limited to the repository's existing model-level status; it does not establish target applicability.

## 21-Field Verification Matrix

| Field | Current value | Usage locations | Source type | Confidence | Verification status | Resolution requirement |
|---|---|---|---:|---|---|---|
| Model year | 2017 in catalog | Catalog, demo, detail cards, reports | Legacy Estimate / OEM manual | L0 | Verification needed | Build Record |
| Model | Infiniti QX60 | Catalog, UI, reports | Legacy Estimate / OEM manual | L0 | Verification needed | Build Record |
| Trim/grade | Unknown; AWD recorded as trim | Catalog, identity, compatibility | Legacy Estimate | L0 | Missing | Build Record |
| Drivetrain | AWD | Catalog, compatibility, conversion class | Legacy Estimate | L0 | Verification needed | Build Record |
| VIN/build dependency | Unknown | Engineering traceability | Unknown | — | Missing | Build Record |
| Curb weight | 4,385; 4,420; 4,383/4,519 indexed | Catalog, legacy record, evidence, weight planning | Legacy Estimate / OEM Documentation | L1 conflict | Conflicting | Physical Measurement / OEM Specification |
| GVWR | 5,986 catalog; 5,985 OEM indexed | Catalog, W/B, compatibility, reports | Legacy Estimate / OEM Documentation | L1 conflict | Conflicting | Certification Label |
| Front GAWR | Unknown | Compatibility, weight planning | Unknown | — | Missing | Certification Label |
| Rear GAWR | Unknown | Compatibility, weight planning | Unknown | — | Missing | Certification Label |
| Wheelbase | 114.2 in | Catalog, compatibility, W/B, packaging | OEM Documentation | L1 | Verified — model only | Build Record for target applicability |
| Front track | 65.7 in | OEM manual/model data | OEM Documentation | L1 | Verified — model only | Build Record / OEM Specification |
| Rear track | 65.7 in | OEM manual/model data | OEM Documentation | L1 | Verified — model only | Build Record / OEM Specification |
| Length | 196.4 catalog; 199.8 manual; 200.1 indexed press kit | Catalog, detail UI, compatibility context | Legacy Estimate / OEM Documentation | L1 conflict | Conflicting | OEM Specification / Physical Measurement |
| Width | 77.2 in | Catalog, detail UI | OEM Documentation | L1 | Verified — model only | Build Record for target applicability |
| Height | 68.6 in / 71.4 with rack | Catalog, manual, detail UI | OEM Documentation | L1 | Verified — model only | Build Record / OEM Specification |
| Cargo volume | 16 ft³ catalog; 15.8/40.8/76.5 ft³ press kit | Catalog, detail UI | Legacy Estimate / OEM Documentation | L1 conflict | Conflicting | OEM Specification |
| Ground clearance | 6.5 in indexed | Documentation/verification package | OEM Documentation | L1 | Unverified / provisional | OEM Specification / build applicability |
| Engine removal weight | Unknown | Weight-balance planning | Unknown | — | Missing | Physical Measurement |
| Fuel-system removal weight | Unknown | Weight-balance planning | Unknown | — | Missing | Physical Measurement |
| Available packaging observations | Legacy location suggestions only | Packaging diagram, compatibility | Legacy Estimate | L0 | Assumed | Physical Measurement / Build Record |
| Known retrofit constraints | Unknown; review scope only | Compatibility, engineering review | Engineering Review | — | Missing | Engineering Review |

## Vehicle and catalog values

| Field | Current value | Usage locations | Source type | Confidence | Status | Resolution requirement |
|---|---|---|---:|---|---|---|
| Vehicle type | SUV | Catalog and compatibility | Legacy Estimate | L0 | Unverified | Build Record / OEM Specification |
| Body style | Crossover catalog; Luxury SUV planner | Catalog adapter, package generation | Legacy Estimate | L0 | Conflicting/Unverified | OEM Specification |
| Seating capacity | 7 | Catalog/detail/report | Legacy Estimate | L0 | Unverified | OEM Specification |
| Door count | 4 | Catalog/detail/report | Legacy Estimate | L0 | Unverified | OEM Specification |
| Battery location suggestion | Underbody Center | Catalog, compatibility, packaging diagram | Legacy Estimate | L0 | Assumed | Physical Measurement |
| Motor location suggestion | Front Engine Bay | Catalog, compatibility, packaging diagram | Legacy Estimate | L0 | Assumed | Physical Measurement |
| Electronics location suggestion | Rear Cargo Compartment | Catalog, packaging diagram | Legacy Estimate | L0 | Assumed | Physical Measurement |
| Thermal location suggestion | Front Radiator Location | Catalog, packaging diagram | Legacy Estimate | L0 | Assumed | Physical Measurement |
| Battery packaging score | 8 | Catalog/planner hints | Legacy Estimate | L0 | Assumed | Engineering Review |
| Motor packaging score | 7 | Catalog/planner hints | Legacy Estimate | L0 | Assumed | Engineering Review |
| Conversion difficulty | Moderate | Catalog/planner hints | Legacy Estimate | L0 | Assumed | Engineering Review |
| Recommended battery | 95 kWh NMC Pack | Demo, catalog hints, summary | Legacy Estimate | L0 | Unverified | Supplier Datasheet |
| Recommended motor | Phoenix HyperDrive 250 | Demo, catalog hints, summary | Legacy Estimate | L0 | Unverified | Supplier Datasheet |
| Estimated range | 285 miles | Catalog and executive summary | Legacy Estimate | L0 | Unverified | Physical Measurement / supplier range method |
| Suitability/confidence score | 92/100 | Catalog/planner hints | Legacy Estimate | L0 | Unverified | Engineering Review |

## Battery 95-kWh demo configuration

| Field | Current value | Usage locations | Source type | Confidence | Status | Resolution requirement |
|---|---|---|---:|---|---|---|
| Supplier and exact SKU | Unknown | Battery selection, reports | Unknown | — | Missing | Supplier Datasheet |
| Gross/nominal capacity | 95 kWh | Catalog, K/P calculations, report | Legacy Estimate | L0 | Unverified | Supplier Datasheet |
| Usable capacity | Unknown | Range, cost-per-kWh, battery configuration | Unknown | — | Missing | Supplier Datasheet |
| Chemistry | NMC, inferred from name | Catalog, summary/report | Legacy Estimate | L0 | Unverified | Supplier Datasheet |
| Pack mass | Unknown frontend; 1,096 lb API-only | W/B, compatibility, cost package | Unknown / Legacy Estimate | L0 API | Unverified conflict | Supplier Datasheet / Physical Measurement |
| Dimensions | Unknown mm | Envelope compatibility | Unknown | — | Missing | Supplier Datasheet |
| Voltage | Unknown | HV review, report gaps | Unknown | — | Missing | Supplier Datasheet |
| Continuous/peak current and power | Unknown | HV compatibility | Unknown | — | Missing | Supplier Datasheet |
| Charging limits | Unknown | HV/thermal planning | Unknown | — | Missing | Supplier Datasheet |
| BMS requirements | Unknown | HV/thermal planning | Unknown | — | Missing | Supplier Datasheet |
| Thermal requirements | Unknown | Thermal review | Unknown | — | Missing | Supplier Datasheet |
| Complete-pack price | $11,500 frontend; $10,450 API; both no quote | Cost, executive summary | Legacy Estimate | L0 | Conflicting | Supplier Datasheet / dated quote |

## Motor and inverter demo configuration

| Field | Current value | Usage locations | Source type | Confidence | Status | Resolution requirement |
|---|---|---|---:|---|---|---|
| Motor identity / exact SKU | Phoenix HyperDrive 250; no exact part number | Demo, summary, report | Legacy Estimate | L0 | Unverified | Supplier Datasheet |
| Power | 250 kW | Compatibility and report | Legacy Estimate | L0 | Unverified | Supplier Datasheet |
| Torque | 450 Nm | Report/detail | Legacy Estimate | L0 | Unverified | Supplier Datasheet |
| Motor mass | Unknown frontend; 220 lb API-only | W/B | Unknown / Legacy Estimate | L0 API | Unverified conflict | Supplier Datasheet / Physical Measurement |
| Motor price | $4,800 frontend; $5,200 API-only | Cost/report | Legacy Estimate | L0 | Conflicting | dated supplier quote |
| Efficiency | 95.5% API-only | Range and thermal | Legacy Estimate | L0 | Unverified | Supplier Datasheet |
| Cooling | Liquid API-only | Thermal planning | Legacy Estimate | L0 | Unverified | Supplier Datasheet |
| Inverter identity | Unknown | BOM, W/B, HV review | Unknown | — | Missing | Supplier Datasheet |
| Inverter voltage/current/power/cooling/interfaces | Unknown | HV, thermal, network, W/B | Unknown | — | Missing | Supplier Datasheet / Engineering Review |

## Physical measurement and weight-balance inputs

Front axle scale, rear axle scale, total baseline weight, wheelbase input, removed-drivetrain mass/position, battery/motor/inverter mass and position, occupants/cargo, and rating inputs are initially blank. They appear in [weightBalance.js](../../frontend/src/services/weightBalance.js), its UI, compatibility, reports, and saved projects. Their status is **Missing** and they require Level 3 physical evidence. The `measuredRearAxleScaleWeightLb` collection field is not currently fed into the static weight-balance formula.

## Range and cost assumptions

Usable capacity, measured consumption, vehicle/battery/reference mass, share adjustments, motor/inverter efficiencies, HVAC energy, temperature adjustment, quote data, labor rates, labor hours, and all unlisted cost categories are missing or assumption-only. The 15%/10% scenario margins and 3 miles/kWh proxy are Level 0 assumptions. The executive-summary $125/hour, 80-hour labor, $1,500 engineering, and $2,500 miscellaneous values are fixed planning illustrations, not QX60 evidence.
