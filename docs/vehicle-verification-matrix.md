# Vehicle verification matrix

This is a documentation and evidence inventory, not engineering approval,
roadworthiness, regulatory compliance, or permission to modify a vehicle.
Model-level specifications do not establish the condition or configuration of
an individual vehicle. This document does not change catalog values or
engineering calculations.

## Repeatable verification rules

For each vehicle, record one row per field with the value and units, source,
specific reference and revision, confidence level, status, applicability and
unresolved alternatives. Identify the vehicle and its configuration before
applying a value; retain dated evidence and conflicting values rather than
overwriting them. Record the measurement method and vehicle condition for
physical measurements. Protect VINs and other sensitive project records under
the applicable data-handling policy.

Confidence describes the **type of evidence**, not an approval or a ranking of
reliability between unrelated claims:

| Level | Evidence type |
|---|---|
| 0 | Legacy estimate or unverified legacy catalog entry |
| 1 | OEM documentation |
| 2 | Supplier documentation for the applicable item |
| 3 | Documented physical measurement |
| 4 | Documented engineering review of the applicable item |
| — | No evidence for the requested value |

A field may have sources at different levels. The level in the matrix is the
highest applicable evidence type located for that field, **not** an assertion
that a conflict is resolved. A supplier document or review is not inherently
applicable to an unrelated vehicle or configuration.

Statuses used below:

- **Verified — model only:** the quoted model-level value was directly checked
  in an accessible OEM document and no conflicting value was found in the
  reviewed sources. It is not a VIN-specific verification.
- **Verified — target:** for future evidence, an applicable Level 1–4 source
  has been directly inspected, the target configuration and measurement
  conditions are recorded, and any competing values have a documented
  disposition for the target. Historical disagreements and unknown origins
  must remain visible.
- **Verification needed:** a value or relevant evidence exists, but vehicle
  applicability, direct source inspection, or a conflict remains unresolved.
- **Missing:** the field has no usable value or target-specific evidence.

## Infiniti QX60 (2017)

Scope: the existing C-EVOS QX60 pilot record, not an identified physical
vehicle. No VIN, certification-label photograph, build sheet, measurement
record or signed engineering review was supplied. The catalog records AWD as
both its `trim` and drivetrain; AWD alone is not a verified trim/grade.

### Source key

Sources checked on 2026-11-21:

- **C1:** [Canonical C-EVOS vehicle catalog](../data/vehicles.json), record
  `infiniti-qx60-2017`; JSON field paths are given in the matrix. Its QX60
  identity and populated specifications are marked `legacy-unverified`.
- **C2:** [Legacy QX60 reference](../data/infiniti-qx60-2017.json), indicated
  JSON fields; no original provenance is recorded.
- **M1:** [2017 INFINITI QX60 owner's manual](https://www.infinitiusa.com/content/dam/Infiniti/US/manuals_guides/qx60/2017/2017-infiniti-qx60-owner-manual.pdf),
  “Dimensions and weights,” printed page 10-9, PDF page 594. The PDF was
  directly inspected. It directs readers to the vehicle certification label
  for GVWR and front/rear GAWR.
- **P1:** [2017 INFINITI QX60 press kit](https://usa.infinitinews.com/en-US/releases/us-2017-infiniti-qx60-press-kit),
  specifications tables: dimensions, weights and cargo. Indexed excerpts were
  available, but the original page returned HTTP 403 during this review.
  Treat every P1 value as **provisional pending direct inspection**, including
  table headings and configuration applicability.
- **T1:** Edmunds' indexed [FWD](https://www.edmunds.com/infiniti/qx60/2017/features-specs/)
  and [AWD](https://www.edmunds.com/infiniti/qx60/2017/st-401690294/features-specs/)
  listings report 4,383 lb and 4,519 lb respectively. These are secondary
  sources; their pages also returned HTTP 403. They suggest a possible
  configuration mapping but do not verify P1's column headings or a particular
  vehicle. They are not assigned an OEM confidence level.
- **L1:** [QX60 engineering traceability ledger](qx60-engineering-traceability.csv),
  especially V-001 through V-012, records earlier source searches and gaps.
  Its wheelbase note identifies a purported legacy discrepancy but no
  alternative number was found in the reviewed records.

### Vehicle identity

| Field | Value and applicability | Source and reference | Confidence | Status |
|---|---|---|---|---|
| Model year | 2017, catalog identity; no target vehicle identified | C1 `year` and `identityProvenance`; M1 identifies the manual as 2017 but does not identify the target | Level 0 | Verification needed |
| Model | Infiniti QX60, catalog identity; no target vehicle identified | C1 `make`, `model`, `identityProvenance`; M1 identifies the manual's model | Level 0 | Verification needed |
| Trim / grade | Unknown. `AWD` is recorded as trim but is a drivetrain designation, not a confirmed grade | C1 `trim`, `identityProvenance`; target build sheet or label not supplied | — | Missing |
| Drivetrain | AWD in catalog; FWD and AWD are offered in P1, but target build is unknown | C1 `specifications.drivetrain`; P1 drive configuration, indexed | Level 0 for target claim | Verification needed |
| VIN dependency notes | Target VIN, build date, market, grade, powertrain and options not recorded. These determine the applicability of vehicle-specific evidence | C1 `identityProvenance`; target VIN/build documentation not supplied | — | Missing |

### Weight ratings

| Field | Value and applicability | Source and reference | Confidence | Status |
|---|---|---|---|---|
| Curb weight | 4,385 lb (C1); 4,420 lb (C2); P1 indexed totals 4,383 lb and 4,519 lb. Neither OEM total is a measurement of the target vehicle | C1 `specifications.curbWeightLbs`; C2 `curbWeightLbs`; P1 weights table, indexed; T1 suggests FWD/AWD mapping | Level 1, provisional | Verification needed |
| GVWR | 5,986 lb (C1); 5,985 lb for both P1 columns, indexed. Actual label value unknown | C1 `specifications.gvwrLbs`; P1 weights table, indexed; M1 p. 10-9 directs reader to certification label | Level 1, provisional | Verification needed |
| Front GAWR | Unknown for target vehicle | C1 `specifications.frontAxleRatingLbs` is null; M1 p. 10-9 directs reader to certification label | — | Missing |
| Rear GAWR | Unknown for target vehicle | C1 `specifications.rearAxleRatingLbs` is null; M1 p. 10-9 directs reader to certification label | — | Missing |

### Chassis

| Field | Value and applicability | Source and reference | Confidence | Status |
|---|---|---|---|---|
| Wheelbase | 114.2 in (2,900 mm), model-level; C1 and C2 also record 114.2 in | M1 p. 10-9; C1 `specifications.wheelbaseIn`; C2 `wheelbaseIn` | Level 1 | Verified — model only |
| Front track width | 65.7 in (1,670 mm), model-level | M1 p. 10-9, “Front and rear track” | Level 1 | Verified — model only |
| Rear track width | 65.7 in (1,670 mm), model-level | M1 p. 10-9, “Front and rear track” | Level 1 | Verified — model only |

### Dimensions

| Field | Value and applicability | Source and reference | Confidence | Status |
|---|---|---|---|---|
| Length | 196.4 in (C1); 199.8 in (M1); 200.1 in (P1, indexed). Measurement boundaries or configuration differences are not established | C1 `specifications.lengthIn`; M1 p. 10-9; P1 dimensions table, indexed | Level 1 | Verification needed |
| Width | 77.2 in (1,960 mm), model-level; C1 records 77.2 in | M1 p. 10-9; C1 `specifications.widthIn` | Level 1 | Verified — model only |
| Height | 68.6 in (1,742 mm) without roof rack; 71.4 in (1,813 mm) with roof rack. C1 records 68.6 in without stating the condition | M1 p. 10-9; C1 `specifications.heightIn` | Level 1 | Verified — model only |

### Cargo and packaging

| Field | Value and applicability | Source and reference | Confidence | Status |
|---|---|---|---|---|
| Cargo volume | C1 and C2 record 16 ft³ without a seating configuration. P1 indexed values are 15.8 ft³ behind the third row, 40.8 ft³ with the third row folded, and 76.5 ft³ with the second and third rows folded | C1 `specifications.cargoVolumeFt3`; C2 `cargoVolumeFt3`; P1 cargo table, indexed | Level 1, provisional | Verification needed |
| Ground clearance | P1 indexed value: 6.5 in; exact vehicle condition and applicability not established | P1 dimensions table, indexed; no target measurement supplied | Level 1, provisional | Verification needed |

### Conversion-relevant parameters

| Field | Value and applicability | Source and reference | Confidence | Status |
|---|---|---|---|---|
| Estimated engine removal weight | Unknown; removed assembly and included fluids/accessories not defined | No applicable supplier specification, shop record or measurement supplied | — | Missing |
| Estimated fuel-system removal weight | Unknown; removed components and remaining fuel not defined | No applicable supplier specification, shop record or measurement supplied | — | Missing |
| Available packaging observations | No measured observations. Legacy suggestions: battery “Underbody Center,” motor “Front Engine Bay,” electronics “Rear Cargo Compartment,” and thermal system “Front Radiator Location.” These are not verified locations or evidence of fit | C1 `specifications.batteryLocation`, `motorLocation`, `electronicsLocation`, `thermalSystemLocation`; no target inspection or measured envelope supplied; see L1 P-001 | Level 0 | Verification needed |
| Known EV retrofit constraints | Target-specific constraints not yet established. Structural interfaces, high-voltage routing, crash protection, cooling, drivetrain integration and vehicle-network dependencies require review; this list is a review scope, not findings about the target | No target inspection or configuration-specific engineering review supplied; see L1 E-001 | — | Missing |

## Data conflicts

All discrepancies remain open; numerical closeness does not establish
equivalence or applicability.

| Field | Conflicting evidence | Disposition and recommended resolution |
|---|---|---|
| Curb weight | C1 4,385 lb; C2 4,420 lb; P1 indexed 4,383 and 4,519 lb. T1 separately associates 4,383 with FWD and 4,519 with AWD, but P1 headings were not directly inspected | **Unresolved.** Obtain the complete OEM table and the actual VIN/build; document a calibrated total and front/rear axle weigh-in in the relevant vehicle condition. Do not equate front/rear curb-weight figures to GAWR. |
| GVWR | C1 5,986 lb versus P1 indexed 5,985 lb | **Unresolved.** Record the target's certification label and applicable OEM build information. Do not infer the label from either model-level figure. |
| Overall length | C1 196.4 in; M1 199.8 in; P1 indexed 200.1 in | **Unresolved.** Inspect the complete OEM press-kit table and its measurement definition, confirm target build and measure applicable boundaries. Do not assume a cause for the difference. |
| Cargo volume | C1/C2 16 ft³ with unspecified seat configuration versus P1 indexed 15.8 ft³ behind the third row | **Unresolved.** Verify the full OEM cargo table and C1/C2 seat position and measurement method. Do not assume rounding or identical conditions. |

The manual's two height values are configuration-specific, not inherently
contradictory. No alternate numeric wheelbase value was found in the reviewed
QX60 records despite the historical note in L1.

## Evidence gap inventory

### Required before engineering validation

- Identify the exact VIN, market, build date, grade, drivetrain and options;
  retain an appropriately protected build record.
- Capture the target's certification label and its GVWR and both GAWRs.
- Obtain documented front, rear and total scale readings with scale
  identification, date, occupants, cargo, fuel, tires and installed equipment
  recorded in the same condition.
- Resolve the listed weight, length and cargo discrepancies against
  configuration-specific evidence; obtain the complete OEM press-kit table.
- Define and document the removed engine and fuel-system assemblies and their
  weights, as well as installed component masses and locations.
- Record datum-based packaging envelopes, clearances and mounting interfaces;
  obtain configuration-specific component documentation.
- Obtain qualified, documented structural, electrical, thermal, crash/interface
  and vehicle-network reviews for the proposed conversion. None is implied by
  this matrix.

### Required before fleet pilot

In addition to engineering validation, establish documented configuration
control, inspection and maintenance procedures, applicable regulatory and
insurance review, operating limits, and independent review and disposition
of material findings. A fleet pilot also remains subject to platform security
and deployment gates, including an independently assessed environment and
production-like recovery exercise; vehicle documentation does not waive them.

### Nice to have

- Additional OEM publications and revisions corroborating model-level figures.
- Photographs and drawings that improve traceability but do not replace
  required measurements or review.
- Repeat measurements or comparison records for additional vehicles, once
  their configurations and measurement conditions are recorded.

## Vehicle verification coverage

This dashboard measures **documentation coverage of the 21 field rows above**,
not vehicle engineering completeness, safety or readiness. Each row counts
once. “Verified” accepts either of the directly inspected evidence statuses
defined above; currently all five verified rows are model-level only.
“Missing” and “Verification needed” are mutually exclusive. No
target-specific field is established by this count.

| Category | Fields | Verified | Missing | Verification needed |
|---|---:|---:|---:|---:|
| Vehicle identity | 5 | 0 | 2 | 3 |
| Weight ratings | 4 | 0 | 2 | 2 |
| Chassis | 3 | 3 | 0 | 0 |
| Dimensions | 3 | 2 | 0 | 1 |
| Cargo and packaging | 2 | 0 | 0 | 2 |
| Conversion-relevant parameters | 4 | 0 | 3 | 1 |
| **Total** | **21** | **5** | **7** | **9** |

**Overall verification coverage: 5 / 21 = 23.8%.** This includes five
model-level fields only; it is not a percentage of the target vehicle's
engineering validation.

Confidence distribution uses the single highest applicable evidence level
shown in each field row. Mixed-source and conflicting rows count once; indexed
P1 evidence is Level 1 by source type but does not count as verified.

| Confidence | Fields |
|---|---:|
| Level 0 — legacy | 4 |
| Level 1 — OEM, including provisional indexed evidence | 10 |
| Level 2 — supplier | 0 |
| Level 3 — physical measurement | 0 |
| Level 4 — engineering review | 0 |
| No evidence for value | 7 |
| **Total** | **21** |

**Next action:** identify the actual pilot vehicle and obtain its build record
and certification-label evidence; then arrange a documented axle and total
weigh-in before choosing any weight baseline.

The [reference-vehicle verification package](qx60-reference-verification-package.md)
inventories the demo calculation inputs and defines the field-by-field path to
at least 80% coverage without changing calculation logic.
