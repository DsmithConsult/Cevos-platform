# QX60 Vehicle Verification Matrix - Sprint 2 Close

**Assessment date:** 2026-11-24  
**Scope:** Repository evidence review only. No target vehicle or owner records
were available for physical inspection.

## Coverage

| Measure | Result |
|---|---:|
| Starting coverage | 5/21 = 23.8% |
| Ending coverage | 5/21 = 23.8% |
| Target-specific verified fields | 0/21 |
| Sprint 2 outcome | Evidence gaps documented more precisely; no coverage increase |

Coverage uses the established 21-field matrix and counts only fields marked
**Verified - model only** or **Verified - target**. It is documentation
coverage, not a safety, engineering-readiness, or fitment score. No supplied
evidence supports promoting a field.

## Field Status

| Category | Field | Current evidence / value | Confidence | Status |
|---|---|---|---|---|
| Vehicle identity | Model year | 2017 model documentation; target identity unknown | Level 0 | Verification needed |
| Vehicle identity | Model | Infiniti QX60 model documentation; target identity unknown | Level 0 | Verification needed |
| Vehicle identity | Trim / grade | No target build record; catalog `AWD` is not a grade | — | Missing |
| Vehicle identity | Drivetrain | Catalog says AWD; target configuration unestablished | Level 0 | Verification needed |
| Vehicle identity | VIN / build dependency | No VIN, build date, market, or options record | — | Missing |
| Weight ratings | Curb weight | 4,385 / 4,420 / 4,383 / 4,519 lb sources remain unreconciled | Level 1, provisional | Verification needed |
| Weight ratings | GVWR | Catalog 5,986 lb; indexed press-kit 5,985 lb; target label absent | Level 1, provisional | Verification needed |
| Weight ratings | Front GAWR | No target label or rating document | — | Missing |
| Weight ratings | Rear GAWR | No target label or rating document | — | Missing |
| Chassis | Wheelbase | 114.2 in in directly inspected 2017 owner's manual | Level 1 | Verified - model only |
| Chassis | Front track | 65.7 in in directly inspected 2017 owner's manual | Level 1 | Verified - model only |
| Chassis | Rear track | 65.7 in in directly inspected 2017 owner's manual | Level 1 | Verified - model only |
| Dimensions | Length | Catalog 196.4; manual 199.8; indexed press kit 200.1 in | Level 1 | Verification needed |
| Dimensions | Width | 77.2 in in directly inspected 2017 owner's manual | Level 1 | Verified - model only |
| Dimensions | Height | 68.6 in without roof rack; 71.4 in with rack in manual | Level 1 | Verified - model only |
| Cargo and packaging | Cargo volume | Catalog 16; indexed press kit 15.8 / 40.8 / 76.5 ft3 | Level 1, provisional | Verification needed |
| Cargo and packaging | Ground clearance | 6.5 in indexed press-kit value; source/configuration provisional | Level 1, provisional | Verification needed |
| Conversion-relevant | Engine removal weight | No removal scope, shop record, or measurement | — | Missing |
| Conversion-relevant | Fuel-system removal weight | No removal scope, shop record, or measurement | — | Missing |
| Conversion-relevant | Packaging observations | Legacy location suggestions only; no target survey | Level 0 | Verification needed |
| Conversion-relevant | Known retrofit constraints | No configuration-specific engineering review | — | Missing |

## Status Counts

| Status | Count |
|---|---:|
| Verified - model only | 5 |
| Verified - target | 0 |
| Missing | 7 |
| Verification needed | 9 |
| **Total** | **21** |

The seven missing fields are trim/grade, VIN/build dependency, front GAWR,
rear GAWR, engine-removal weight, fuel-system-removal weight, and known target
retrofit constraints. Packaging observations are **Verification needed**,
not Missing, because legacy location suggestions exist but are not target
measurements.

## Certification-Label Supplement

These label-program items are tracked separately and do not change the
21-field coverage denominator. Their gap IDs are indexed in
[evidence index](evidence-index.md).

| Label item | Matrix relation | Target status | Evidence ID | Confidence |
|---|---|---|---|---|
| GVWR | Weight ratings / GVWR | Verification needed; model-level values conflict and target label is absent | S2-L01 | — for target |
| Front GAWR | Weight ratings / Front GAWR | Missing | S2-L02 | — |
| Rear GAWR | Weight ratings / Rear GAWR | Missing | S2-L03 | — |
| Tire and loading information | Supplemental label requirement | Missing | S2-L04 | — |
| Certification-label source information | Supplemental provenance requirement | Missing | S2-L05 | — |

## Confidence And Evidence Rules

Confidence levels describe evidence type: Level 0 legacy/unverified, Level 1
OEM, Level 2 supplier, Level 3 physical measurement, Level 4 engineering
review, and `—` no usable evidence for the requested target value. Indexed
press-kit extracts are provisional and do not establish target applicability.
See [the source key and detailed field findings](../vehicle-verification-matrix.md).

No target-specific field is established. The certification label, build
record, physical measurements, and exact component documents remain absent;
see [evidence index](evidence-index.md) and [open questions](open-questions.md).
