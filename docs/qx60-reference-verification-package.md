# 2017 Infiniti QX60 reference-vehicle verification package

Assessment date: 2026-11-21. This package describes the **default demo build**
loaded by `loadDemoBuild`, not an inspected vehicle or an arbitrary saved
project. Saved projects and later user edits can contain different values.
No VIN, target label, physical measurements, component datasheets, quotes or
qualified review for this demo have been supplied.

The [vehicle verification matrix](vehicle-verification-matrix.md) remains the
21-field coverage baseline: **5/21 = 23.8%**, all model-level. Its evidence
levels and statuses apply here. This package inventories additional calculation
inputs; those inputs do **not** silently enlarge the 21-field denominator or
increase its score. It does not change calculation logic, catalog data,
engineering completion records, traceability records or readiness.

## Boundaries and source key

The active demo selects canonical `infiniti-qx60-2017` / `qx60`, the frontend
`95kwh` battery and `hyperdrive250` motor. The vehicle may come from the API
or the local catalog; the demo battery and motor come from frontend catalogs,
not the separate API battery and motor catalog. Weight-balance inputs are
blank; range and cost inputs have the defaults listed below. No target-specific
evidence is inferred from a UI selection.

| Key | Source and scope |
|---|---|
| V | [Canonical QX60 record](../data/vehicles.json), `infiniti-qx60-2017`; [legacy reference](../data/infiniti-qx60-2017.json); [vehicle adapter](../frontend/src/data/vehicles.js) and [API adapter](../frontend/src/services/api.js). |
| B | [Frontend battery catalog](../frontend/src/data/batteries.js), `95kwh`. |
| M | [Frontend motor catalog](../frontend/src/data/motors.js), `hyperdrive250`. |
| API | [Separate API component catalog](../backend/Cevos.Api/Data/CatalogDataStore.cs); it is not the source of the demo's selected battery or motor. |
| D | [Demo state and input wiring](../frontend/src/hooks/useBuildConfiguration.js). |
| W | [Weight-balance calculation](../frontend/src/services/weightBalance.js). |
| R | [Primary range calculation](../frontend/src/services/rangeCalculator.js). |
| C | [Itemized conversion-cost calculation](../frontend/src/services/conversionCostCalculator.js). |
| K | [Compatibility screening](../frontend/src/services/compatibility.js). |
| P | [Battery, legacy range and Workhorse calculations](../frontend/src/services/batteryConfiguration.js). |
| X | [Executive summary](../frontend/src/components/ExecutiveSummary.jsx). |
| F | [Fleet dashboard](../frontend/src/components/FleetElectrificationDashboard.jsx) and [catalog rankings](../frontend/src/components/ConversionCandidateRankings.jsx). |
| T | [Engineering completion](../frontend/src/services/engineeringCompletion.js) and [documentation traceability](../frontend/src/services/engineeringTraceability.js). |
| O | [2017 QX60 owner's manual](https://www.infinitiusa.com/content/dam/Infiniti/US/manuals_guides/qx60/2017/2017-infiniti-qx60-owner-manual.pdf), printed p. 10-9 / PDF p. 594, inspected directly. The [OEM press kit](https://usa.infinitinews.com/en-US/releases/us-2017-infiniti-qx60-press-kit) was accessible only through indexed excerpts; see the matrix for source limitations. |
| L | [Existing engineering traceability ledger](qx60-engineering-traceability.csv) and [battery catalog comparison](battery-data-sources.md). |

`L0` means legacy or unverified input; `L1` OEM documentation, `L2` supplier
documentation, `L3` physical measurement and `L4` documented engineering
review. `—` means no evidence. `A/L0` means a code or user planning assumption:
the code establishes what value is used, **not** that it is physically valid.
`K` means a mathematical conversion or software rule, not a measured vehicle
parameter. An empty value is not a measured zero. “Verified model-only” does not
establish this vehicle's build. A calculated result is not independent evidence
for its inputs.

## Baseline outputs and dependency map

| Output | Default demo result | Input path and limitation |
|---|---|---|
| Compatibility | Requires additional engineering; 16 missing-evidence items, no hard conflict identified by the limited checks | V, B, M, D, K and W. Missing information is not a pass and absence of a hard conflict is not proof of fit. |
| Static weight balance | Incomplete | W requires entered baseline mass, front axle load, wheelbase, removed drivetrain, battery and motor masses and positions. It does not automatically use the catalog's curb weight or wheelbase. |
| Primary range | Incomplete; no scenario range | B has no usable capacity; R has no baseline kWh/mile. Gross capacity is not substituted in this calculation. |
| Legacy range reference | 285 miles, gross-capacity proxy | P: 95 kWh × 3 miles/kWh. This is a separate legacy reference, not a measured prediction. |
| Itemized conversion cost | Incomplete; expected known subtotal $16,300; expected total unavailable | C: $11,500 battery + $4,800 motor; other required scenario lines and labor are blank. A subtotal is not an installed price. |
| Executive-summary cost | $30,300 illustrative total for the default selected components | X separately adds $10,000 labor, $1,500 engineering and $2,500 miscellaneous to the two catalog prices. It is not C's itemized total or a quote. |
| Completion and traceability | Depend on saved/user-entered records | T calculates separate documentation indicators; they do not supply engineering values to W, R, C or K. Their percentages are not the 21-field matrix coverage. |

The baseline service results were reproduced using the current frontend
catalogs and default input objects. They do not represent a saved project or a
physical build.

## Calculation-input inventory

Each row gives the current default, source, confidence and verification
status. Fields shown as separate names within one row share the same default
and evidence status; each must be recorded individually when populated.

### Vehicle and selected component inputs

| Calculation input | Demo value / units | Source | Confidence | Verification status / use |
|---|---|---|---|---|
| Vehicle identity, `vehicleType`, drivetrain and body style | 2017 QX60, SUV, AWD; planner body style “Luxury SUV” | V, D | L0 | Unverified target identity; type/drivetrain feed K rule-of-thumb and body style selects C labor class. |
| Catalog curb weight | 4,385 lb | V | L0; competing indexed OEM L1 | Conflict; K checks availability only. W baseline is a separate blank input. |
| Catalog wheelbase | 114.2 in | V, O | L1 | Verified model-only; K checks availability, W requires separate entry. |
| Catalog length | 196.4 in | V, O | L0; competing OEM L1 | Conflict; K checks availability, not packaging fit. |
| Catalog width | 77.2 in | V, O | L1 | Verified model-only; K checks availability. |
| Catalog height | 68.6 in, roof-rack condition not stated in V | V, O | L1 | Model manual confirms 68.6 in without rack and 71.4 in with rack; target condition unknown. K checks availability. |
| Catalog GVWR; front/rear GAWR | 5,986 lb; null; null | V | L0 / — | Target label missing; GVWR conflicts with indexed OEM figure. K checks availability; W rating fields are separate entries. |
| Catalog battery location | “Underbody Center” | V | L0 | Unverified suggestion; K uses its presence in a missing-location check. It is not an actual mounting measurement. |
| Battery gross capacity | 95 kWh | B | L0 | Unsourced; used by K rules, P legacy reference and range validation. |
| Battery usable capacity | null | B | — | Missing; required by R and cost per usable kWh. |
| Battery mass | null | B | — | Missing in frontend; K can use a separate W entry. API's 1,096 lb is unsourced and not selected by this demo. |
| Battery dimensions | `lengthMm`, `widthMm`, `heightMm`: all null | B | — | Missing; used by K rectangular-envelope comparison. |
| Battery specific energy | null Wh/kg | B | — | Missing; P can derive an illustrative mass when entered, not a measurement. |
| Battery complete-pack price | $11,500 | B | L0 | Unverified legacy expected-cost seed; pricing scope unknown. Used by C and X. |
| Battery chemistry | NMC | B | L0 | Inferred from legacy name, not supplier-confirmed; shown in report, not a measured compatibility input. |
| Motor power | 250 kW | M | L0 | Unsourced; K rule-of-thumb input, rating conditions unknown. |
| Motor torque | 450 Nm | M | L0 | Unsourced; displayed in report and used in saved-build torque comparisons, not in K load calculation. |
| Motor mass | null | M | — | Missing; separate W entry required. API's 220 lb is unsourced and not selected by this demo. |
| Motor price | $4,800 | M | L0 | Unverified expected-cost seed used by C and X. |

Pack voltage, current limits, charging, BMS, thermal requirements, motor
dimensions/cooling, inverter identity and limits are unknown. They are
important acquisition items (L B-009–B-010, M-006 and I-001), but the current
primary range, weight and compatibility formulas do not calculate electrical
or thermal compatibility from them. Do not treat their absence from a formula
as evidence that they are unnecessary.

### Compatibility and packaging

| Calculation input | Demo value | Source | Confidence | Verification status / action |
|---|---|---|---|---|
| `availablePackEnvelope.lengthMm`, `widthMm`, `heightMm` | null each | D, K | — | Missing; document target envelope, datums and condition. The rectangular check does not establish clearances, structure or crash behavior. |
| `batteryWeightBudgetLb` | null | D, K | — | Missing; establish and document a configuration-specific budget through engineering review; it is not automatically derived from GVWR. |
| Battery mass, removed drivetrain mass/position, motor mass/position, battery position and inverter additional component | blank / none | D, W, K | — | Missing; see weight-balance inventory. K can accept the legacy location string above as present, which does not verify actual mounting. |
| Structural, high-voltage and network review status | `not-reviewed` each; reviewer and notes blank | D, K | — | No qualified reviews provided. User-entered review labels alone are not independent verification. |
| Capacity reference and tolerance | SUV 95 kWh; flag below 75 or above 115 kWh | K | A/L0 | Legacy rule-of-thumb only; not a fitment or safety limit. Other supported classes use 120 kWh van / 75 kWh sedan with the same ±20 kWh tolerance. |
| Power reference and tolerance | AWD/4WD 250 kW; flag below 220 or above 300 kW | K | A/L0 | Legacy rule-of-thumb only; FWD/RWD reference is 180 kW with −30/+50 kW tolerance. Not a validated powertrain requirement. |
| Pack orientation | Six permutations of three entered dimensions | K | K | Algorithmic rectangular comparison; actual clearance and mounting evidence still missing. |

### Weight-balance inputs

All W fields are initially blank, including wheelbase and ratings; no numerical
values below are inferred from the catalog or another field. The model uses a
level-ground static two-axle moment calculation, with positions measured
rearward from the front axle. It is not a suspension, braking, tire, dynamic
load or compliance assessment.

| Field | Default / source | Confidence | Verification status and needed evidence |
|---|---|---|---|
| `vehicleWeightLb` | blank; W/D | — | Missing; scale ticket for the baseline vehicle and documented condition. |
| `frontAxleWeightLb` | blank; W/D | — | Missing; front axle scale measurement in that same condition; collect rear reading separately for reconciliation. |
| `wheelbaseIn` | blank; W/D | — | Missing as an input; O gives 114.2 in model-level. Establish applicability and/or measure the target. |
| `removedDrivetrainWeightLb` | blank; W/D | — | Missing; define assembly scope and evidence of the combined removed mass. |
| `removedDrivetrainPositionIn` | blank; W/D | — | Missing; document the longitudinal center of that defined removed mass. |
| `batteryWeightLb` | blank; W/D | — | Missing; exact pack/enclosure mass from applicable supplier evidence or measurement. |
| `batteryPositionIn` | blank; W/D | — | Missing; configuration-specific center position. |
| `motorWeightLb` | blank; W/D | — | Missing; applicable supplier evidence or measurement. |
| `motorPositionIn` | blank; W/D | — | Missing; configuration-specific center position. |
| `frontAxleRatingLb`, `rearAxleRatingLb`, `grossVehicleWeightRatingLb` | blank each; W/D | — | Optional in software, but target certification-label values are needed for meaningful rating comparisons. |
| `occupantsCargoWeightLb`, `occupantsCargoPositionIn` | blank each; W/D | — | Optional scenario inputs; record a defined load and its center when assessing that scenario. |
| `additionalComponents[]`: name, direction, weight, position | empty array; W/D | — | None included by default. Document each applicable added/removed part, including inverter, once; identify mass and position. |
| `batteryWeightSourceUrl`, `motorWeightSourceUrl`, component `sourceUrl` | blank; W/D | — | References only; a URL is not independent verification. |

### Range inputs

All numeric R inputs are null except the two scenario margins. The primary
estimate is usable kWh divided by adjusted kWh/mile. Optional adjustment
groups apply only when their required inputs are present; do not assume an
omitted effect is zero or double-count an effect already in the baseline.

| Field | Default / source | Confidence | Verification status and needed evidence |
|---|---|---|---|
| `usableCapacityKWh` | null; B/R | — | Missing; exact-pack usable energy and test conditions. |
| `energyConsumptionKWhPerMile` | null; R | — | Missing; documented applicable duty-cycle estimate or controlled measurement. |
| `efficiencySource`, `efficiencySourceNotes`, `efficiencySourceUrl` | `estimated`, blank notes/URL; R | A/L0 | A default label, not evidence; record method, conditions and source. |
| `vehicleWeightLb` | null; R | — | Optional configured vehicle mass excluding battery; document basis. |
| `batteryWeightLb` | null; R | — | Optional battery mass; document exact pack and included hardware. |
| `referenceVehicleWeightLb` | null; R | — | Optional reference mass corresponding to baseline consumption. |
| `rollingResistanceSharePercent` | null; R | — | Optional baseline rolling-energy share; source and scope needed. |
| `rollingResistanceAdjustmentPercent` | null; R | — | Optional relative rolling-resistance change; source and conditions needed. |
| `aerodynamicEnergySharePercent` | null; R | — | Optional baseline aerodynamic-energy share; source needed. |
| `aerodynamicAdjustmentPercent` | null; R | — | Optional relative aerodynamic-energy change; source needed. |
| `drivetrainEnergySharePercent` | null; R | — | Optional baseline traction-energy share; source needed. |
| `referenceMotorEfficiencyPercent`, `motorEfficiencyPercent` | null each; R | — | Optional reference/configured motor efficiencies at representative conditions. |
| `referenceInverterEfficiencyPercent`, `inverterEfficiencyPercent` | null each; R | — | Optional reference/configured inverter efficiencies at representative conditions. |
| `hvacAccessoryKWhPerMile` | null; R | — | Optional additive consumption; document duty cycle and avoid double counting. |
| `temperatureAdjustmentPercent` | null; R | — | Optional relative change; document baseline and temperature conditions. |
| `conservativeConsumptionIncreasePercent` | 15%; R | A/L0 | Editable scenario sensitivity, not a validated confidence bound. |
| `optimisticConsumptionDecreasePercent` | 10%; R | A/L0 | Editable scenario sensitivity, not a validated confidence bound. |
| Legacy `milesPerKWh` | 3 miles/kWh; P | A/L0 | Unsourced legacy assumption. P uses gross capacity as a proxy if usable capacity is unknown; separate from R. |

### Itemized cost inputs

C uses low/expected/high amounts. Every amount is initially null except the
two expected catalog values below; no supplier quote or labor profile is
provided. Non-labor lines also have `pricingStatus`, supplier, reference,
date, HTTPS URL, notes and origin; defaults are `estimate`, blank metadata and
`unset` origin, except the two `catalog` seeds. Quotation metadata is
user-entered, not independently verified. Each row represents all three
scenario amounts; an unknown amount is not zero.

| Cost category | Default low / expected / high (USD) | Source | Confidence | Verification status |
|---|---|---|---|---|
| Battery pack | null / 11,500 / null | B, C | L0 | Legacy estimate; exact pack and price scope unverified. |
| Battery management system | null / null / null | C | — | Missing; quote and inclusions needed. |
| Motor | null / 4,800 / null | M, C | L0 | Legacy estimate; exact part and price scope unverified. |
| Inverter | null / null / null | C | — | Missing; exact item and quote needed. |
| Drivetrain components | null / null / null | C | — | Missing; defined scope and quote needed. |
| Mounting and enclosure | null / null / null | C | — | Missing; defined scope and quote needed. |
| Thermal management | null / null / null | C | — | Missing; defined scope and quote needed. |
| High-voltage wiring | null / null / null | C | — | Missing; defined scope and quote needed. |
| Low-voltage electronics | null / null / null | C | — | Missing; defined scope and quote needed. |
| Vehicle control integration | null / null / null | C | — | Derived from scenario integration hours × labor rate; both blank. |
| Fabrication | null / null / null | C | — | Missing; defined scope and quote needed. |
| Installation labor | null / null / null | C | — | Derived from scenario installation hours × labor rate; both blank. |
| Testing and validation | null / null / null | C | — | Missing; defined scope and estimate needed. |
| Shipping | null / null / null | C | — | Missing; destination and quote needed. |
| Warranty reserve | null / null / null | C | — | Missing; documented reserve method needed. |
| Other parts and consumables | null / null / null | C | — | Missing; defined scope and estimate needed. |
| Vehicle class | `crossover-suv` | D, C, V | L0 | Inferred from unsourced “Luxury SUV” body-style label; determines labor profile. |
| Low/expected/high labor rates | null each | C | — | Missing; documented rate and currency/basis needed. |
| Low/expected/high installation hours | null each | C | — | Missing; scoped work estimate needed. |
| Low/expected/high control-integration hours | null each | C | — | Missing; scoped work estimate needed. |
| Comparison target | $15,000 | C | A/L0 | Product planning objective, not a quote or engineering threshold. |

A quote covers the expected amount only; low and high scenario estimates need
their own basis. Establish whether BMS, enclosure, installation and shipping
are included in a pack quote to avoid double counting. Prices and labor
assumptions change with date, location and scope.

### Other visible calculation and policy assumptions

| Input / rule | Value and source | Confidence | Verification status / interpretation |
|---|---|---|---|
| Executive summary labor | 125 USD/hour × 80 hours = $10,000; X | A/L0 | Hard-coded illustration; no QX60 work estimate or rate evidence. |
| Executive summary engineering and miscellaneous | $1,500 and $2,500; X | A/L0 | Hard-coded illustrations; no scope or quotes. |
| Workhorse comparison | 50/60/80 kWh nominal tiers; usable capacity, vehicle miles/kWh, pack mass/dimensions, envelope and mass budget initially unknown; B, D, P | L0 for tier labels; — for missing fields | Generic alternative comparison, not the selected 95 kWh demo pack; range uses usable energy × entered efficiency. Mass may be estimated from gross energy and entered specific energy. |
| Mass unit conversion | 2.2046226218 lb/kg; P | K | Mathematical unit conversion; does not validate pack specific energy or mass. |
| Generic crossover package | Workhorse 80 kWh reference selected by vehicle body-style class; [package generator](../frontend/src/components/ConversionPackageGenerator.jsx) | A/L0 | Generic starting template, not a fitment or purchasing recommendation. |
| Fleet/ranking inputs | QX60 `estimatedRange` “285 miles”, `suitabilityScore` 92, recommended 95 kWh battery and 250 kW motor; V/F | L0 | Unverified catalog hints, not engineering results. Local/API vehicle adapters use planner hints in the displayed fleet view. |
| Fleet annual assumptions | 12,000 mi; $3.50/gal; 25 mpg; 0.3 kWh/mi; $0.16/kWh; 8.89 kg CO₂/gal; 0.35 kg CO₂/kWh; F | A/L0 | Generic hard-coded scenario, not measured QX60 duty cycle, tariffs or verified emissions factors. |
| Fleet conversion-cost assumptions | $121/kWh battery; $20/kW motor; 125 × 80 labor; $1,500 engineering; $2,500 components; F | A/L0 | Generic fleet illustration, distinct from both C and X; QX60 catalog hints feed it. |
| Fleet/ranking policy | Missing numeric hints fall back to 0; index bands 90/75/50; fleet averages divide by vehicle count or 1 for an empty list; F | K / A/L0 | Display policy, not validated vehicle evidence or engineering readiness. |
| Completion credits | Unknown 0, legacy 0.25, user-provided 0.5, verified 1; T | A/L0 | User-recorded weighted documentation/readiness policy, not the matrix score or a validation of evidence. |
| Traceability coverage | Applicable requirements with a non-superseded record and nonempty locator divided by applicable requirements; T | K | Documentation presence only: even an unverified active reference can count. Separate denominator from the matrix and not engineering approval. |
| Saved build comparison | Current minus saved range, cost, motor power and torque when available; [App](../frontend/src/App.jsx) | K | Derived from current and saved project inputs; neither difference independently verifies a value. |
| Report | [Report generator](../frontend/src/services/conversionReport.js) formats and repeats the inputs and results above | K | Rounding and presentation add no independent evidence. |

## Conflict register

| Item | Recorded alternatives | Status / disposition |
|---|---|---|
| Curb weight | 4,385 lb canonical; 4,420 lb legacy reference; OEM press-kit indexed 4,383 / 4,519 lb | Open. Match the complete OEM table to a VIN/build and documented scale condition. Preserve unsourced historical values and their unknown origins. |
| GVWR | 5,986 lb catalog; 5,985 lb indexed OEM table | Open. Obtain target label; retain both earlier values. |
| Length | 196.4 in catalog; 199.8 in directly inspected manual; 200.1 in indexed press kit | Open. Compare source definitions and target measurements; do not assume why they differ. |
| Cargo | 16 ft³ catalog/reference with unspecified seat state; 15.8 ft³ indexed OEM behind third row | Open. Confirm seat state and measurement method; do not assume rounding. |
| Battery price | Frontend $11,500; API $10,450 | Open; possibly different or incomplete scopes are not established. Obtain an exact-SKU dated quote. Only frontend is used by this demo. |
| Motor price | Frontend $4,800; API $5,200 | Open; scope and exact part not established. Obtain exact-part dated quote. Only frontend is used by this demo. |
| Battery mass | Frontend unknown; API 1,096 lb without source | Missing evidence / catalog discrepancy, not proof either value describes the same pack. Obtain supplier or measurement evidence. |
| Motor mass | Frontend unknown; API 220 lb without source | Missing evidence / catalog discrepancy, not proof either value describes the same motor. Obtain supplier or measurement evidence. |
| Cost presentations | C expected subtotal $16,300 and no complete total; X illustration $30,300 | Different scope and assumptions, not interchangeable quotes. Reconcile defined scope and labor evidence before comparing. |
| Range presentations | R unavailable; P legacy gross-proxy reference 285 mi; fleet catalog hint “285 miles” | Different evidence/definitions, not corroborating results. Obtain usable energy and a documented consumption basis. |
| Body style | Planner “Luxury SUV”; canonical specification “Crossover” | Legacy labels differ; they can be overlapping descriptions, but original classification basis is unknown. Both affect class context rather than proving a vehicle configuration. |

The different manual heights are explicitly roof-rack configurations, not a
proven contradiction. The ledger's historic wheelbase-discrepancy note has no
alternative numeric value in the reviewed QX60 records.

## Evidence acquisition plan and 80% target

### Counting rule and acceptance

The denominator stays **21 rows**, exactly as in the
[matrix dashboard](vehicle-verification-matrix.md#vehicle-verification-coverage).
At least **17 verified rows** are needed: `17/21 = 80.95%`; 16/21 is only
76.19%. The existing five model-only rows are retained as the baseline.
Progress is **not achieved** until evidence is actually obtained and reviewed.

For a proposed “verified — target” row, retain the applicable dated source,
revision/locator, VIN or protected vehicle reference, configuration, units and
measurement conditions; obtain review of relevance and conflicts. Directly
inspect OEM/supplier documents or retain calibrated measurement records and
the qualified review as appropriate. Record a disposition explaining which
value applies to the target and why; unresolved origins of legacy values
remain visible. Indexed excerpts, an unsupported user assertion, or a score
alone do not qualify. Protect sensitive evidence; record references rather
than putting VINs, credentials or private supplier documents in public files.

| Priority / dependency | Evidence package and acceptance | Matrix rows newly verifiable | Incremental / cumulative projection |
|---|---|---|---|
| P0 — identify vehicle | Protected VIN/build documentation directly establishes year, model, trim/grade, drivetrain and VIN/build applicability. Record market, options and document revision. | Model year; model; trim/grade; drivetrain; VIN dependency notes | +5 → 10/21 = 47.62% |
| P1 — ratings and baseline, after P0 | Certification-label record identifies GVWR and both GAWRs; documented calibrated scale ticket establishes total, front and rear readings with condition. Reconcile curb-weight and GVWR alternatives for this target without erasing legacy uncertainty. | Curb weight; GVWR; front GAWR; rear GAWR | +4 → 14/21 = 66.67% |
| P2 — packaging and clearance, after P0 | Datum-based target inspection records packaging observations and relevant existing interfaces; documented target ground-clearance measurement includes configuration and method. These are observations, not proof of fit or structural capacity. | Available packaging observations; ground clearance | +2 → 16/21 = 76.19% |
| P3 — qualified constraint review, after P0–P2 and component identification | A qualified reviewer records configuration-specific structural, electrical, thermal, crash/interface and network constraints, source basis, limitations and dispositions. An unresolved blocker remains a finding, not an automatic pass. | Known EV retrofit constraints | +1 → **17/21 = 80.95%** |

The projections assume every listed acceptance criterion is met; they are not
claims about completed work. If the vehicle, components or authorized
measurements are unavailable, the target cannot be reached by inventing or
borrowing values.

### Complete the remaining four matrix rows

1. **Engine removal weight:** define exact assembly/inclusions and obtain an
   applicable supplier or documented shop measurement and review.
2. **Fuel-system removal weight:** define components and condition separately;
   obtain an applicable shop record or measurement and review.
3. **Length:** obtain the complete OEM sources and definitions and a
   documented target measurement; disposition all three values.
4. **Cargo volume:** obtain the complete OEM table and establish seat state
   and measurement method for both the target and legacy entries. If legacy
   scope cannot be recovered, retain that uncertainty and document why a
   target-specific value is applicable.

Completing these four as well would yield **21/21 = 100% documentation
coverage**, subject to acceptance—not engineering certification.

### Additional calculation evidence, independent of the 21-row score

| Priority | Acquire | Acceptance / dependency |
|---|---|---|
| P1 | Baseline axle readings, defined removed masses and centers, motor/battery/inverter masses and centers, other parts and payload scenarios | Same-condition scale records; applicable component drawings/weights and dated configuration-specific positions; certification-label ratings. Avoid counting a removed or installed part twice. |
| P1 | Exact battery, motor and inverter identities and revisions | Supplier datasheets/drawings covering usable energy, dimensions, mass, rating conditions, electrical limits, cooling and interfaces. Do not infer identity or specifications from a generic catalog name. |
| P2 | Range consumption evidence | Document duty cycle, vehicle configuration, mass, ambient conditions, energy boundaries and method. Acquire evidence for optional adjustment inputs only when used; keep +15%/−10% labeled assumptions until supported. |
| P2 | Cost evidence | Dated exact-scope supplier quotations for each applicable category; separate low/expected/high estimates, labor rates and hours, shipping, warranty reserve, taxes/exclusions and inclusions. Resolve the frontend/API price differences without changing the historical entries. |
| P3 | Engineering reviews | Qualified, configuration-specific structural, HV, thermal, crash/interface and network assessments, including open findings and disposition; record evidence separately from calculator inputs. |

Recommended owners: vehicle owner/installer for identity and records;
qualified measurement provider for scales and documented dimensions;
component supplier for controlled datasheets and quotes; responsible engineer
for applicability, reconciliation and review. Effort is **high** overall
because a physical vehicle, supplier cooperation and qualified reviews are
required; risk is **high** until those dependencies are met.

## Release and operational impact

Coverage is an evidence-management metric, not a readiness score. Even a
future 80% or 100% result cannot approve a conversion, resolve omitted
engineering or close Installer Beta/Fleet Pilot deployment controls. Existing
platform gates—including production-like recovery validation and independent
security assessment—remain separate.

**Highest-value next action:** identify and authorize access to the actual demo
vehicle, then obtain a protected VIN/build record and certification-label
evidence before acquiring its matched scale readings.
