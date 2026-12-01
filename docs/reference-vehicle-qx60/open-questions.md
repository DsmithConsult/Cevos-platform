# Open Questions - Sprint 2 Close

**Assessment date:** 2026-11-24

## Required Metrics

| Metric | Sprint 2 result |
|---|---:|
| Starting coverage | 5/21 = 23.8% |
| Ending coverage | 5/21 = 23.8% |
| Target-specific verified fields | 0/21 |
| Conflicts resolved | 0 |
| Conflicts open | 10 |
| New conflicts | 0 |
| Missing critical evidence | 15 critical risk-register rows lack target-applicable evidence |

Coverage did not increase. Sprint 2 meets the evidence-gap success criterion:
the matrix, source inventory, label/build evidence requests, and conflict
dispositions now distinguish missing target evidence from provisional
model-level information. See [matrix](vehicle-verification-matrix.md),
[evidence index](evidence-index.md), and
[conflict-resolution log](conflict-resolution-log.md).

The 15-item count is the number of rows marked **Critical** in the existing
[risk register](risk-register.md) for which target-applicable evidence is
absent. It is not the matrix count of 7 fields marked Missing. The matrix has
7 Missing and 9 Verification needed fields; these are mutually exclusive
statuses, while the risk-register count groups distinct engineering evidence
risks, including some fields that currently have conflicting model-level
values.

## Missing Critical Evidence

1. Target VIN, build, and exact grade/configuration.
2. Applicable curb weight and calibrated total/front/rear weigh-in.
3. Target GVWR from its certification label.
4. Target front GAWR from its certification label.
5. Target rear GAWR from its certification label.
6. Calibrated front axle scale reading and measurement condition.
7. Calibrated rear axle scale reading and measurement condition.
8. Removed drivetrain mass, scope, and center/location record.
9. Exact battery identity and usable-capacity documentation.
10. Exact battery mass and dimensional documentation.
11. Battery voltage/current limits, BMS, and thermal documentation.
12. Exact motor identity, power/torque ratings, and mass documentation.
13. Inverter identity, ratings, mass, and interface documentation.
14. Target packaging envelope, mounts, clearances, and measurements.
15. Configuration-specific signed engineering review.

The certification-label program additionally lacks tire/loading information
and label-source/inspection metadata; those are listed separately in the
[label record](certification-label-record.md) and are not separate rows in
the 15-row risk-register count.

## Highest Remaining Risk

Target identity and configuration remain unestablished. Without a VIN-linked
build record, model-level and legacy values cannot be shown to apply to the
reference vehicle. Ratings, weight baseline, and retrofit constraints remain
unverified as a result.

## Highest-Value Evidence Still Missing

The highest-value evidence bundle is a protected VIN-linked factory build
record plus legible certification-label and tire/loading-label photographs
with source, observer, and date metadata. This can establish applicability
and target ratings without inferring missing values. Next, obtain a calibrated
front/rear/total weigh-in under a recorded vehicle condition.

## Sprint 3 Direction

No access to an actual 2017 QX60 is confirmed in the available project
records, and no vehicle or owner documentation was supplied. Keep the QX60
explicitly labeled as a **model-level reference vehicle** at **5/21 = 23.8%**;
do not pursue a higher verification percentage without a real target vehicle
and traceable source artifacts.

For v0.5, shift effort to Conversion Package, BOM, and installer workflow
improvements. Reopen vehicle-instance acquisition only when access to a
specific QX60 and its owner/build records is confirmed. At that point use the
[instance verification checklist](vehicle-instance-verification.md) to
collect the build record, labels, and calibrated weigh-in. Do not change
engineering calculations or compatibility behavior in the meantime.
