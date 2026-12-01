# Evidence Index - Sprint 2 Close

**Review date:** 2026-11-24  
**Acquisition result:** No new vehicle-specific or component evidence was
provided. The local review could not perform a physical inspection or contact
an owner because no target vehicle, owner, or source documents were available.
The tracking identifiers below refer to missing evidence requests, not
collected artifacts.

## Available Repository Sources

| Source ID | Source | Evidence located | Confidence / applicability |
|---|---|---|---|
| C1 | Canonical record, `data/vehicles.json`, `infiniti-qx60-2017` | Catalog identity/specification values | Level 0; legacy/unverified, not target evidence |
| C2 | Legacy record, `data/infiniti-qx60-2017.json` | Legacy values including 4,420 lb curb weight | Level 0; original provenance absent |
| M1 | 2017 INFINITI QX60 owner's manual, “Dimensions and weights,” p. 10-9 / PDF p. 594 | Directly inspected model-level dimension guidance; manual directs ratings check to certification label | Level 1 for quoted model information only; does not identify target |
| P1 | 2017 INFINITI QX60 press-kit specification tables | Indexed excerpts for weights, dimensions, and cargo; original page returned HTTP 403 in prior review | Level 1 provisional; headings/configuration not fully inspected, not target evidence |
| T1 | Edmunds indexed FWD/AWD specification pages | Secondary curb-weight values 4,383 / 4,519 lb | Secondary source; provisional, not assigned OEM confidence and not target evidence |
| L1 | `docs/qx60-engineering-traceability.csv` | Prior source-search results and acquisition requirements | Repository audit record, not primary evidence |

Detailed source locations and applicability notes are in the [vehicle matrix](../vehicle-verification-matrix.md).

## Sprint 2 Evidence Gap Entries

| Tracking ID | Evidence needed | Evidence collected | Status / confidence |
|---|---|---|---|
| S2-B01 | Target VIN | None | Missing; — |
| S2-B02 | Target model year | None | Missing for target; — |
| S2-B03 | Target model | None | Missing for target; — |
| S2-B04 | Exact trim / grade | None | Missing; — |
| S2-B05 | Target drivetrain | None | Missing; — |
| S2-B06 | Factory build date | None | Missing; — |
| S2-B07 | Factory configuration / options | None | Missing; — |
| S2-B08 | Market | None | Missing; — |
| S2-B09 | VIN-linked source record and dependent attributes | None | Missing; — |
| S2-L01 | Target GVWR from certification label | None | Missing; — |
| S2-L02 | Target front GAWR from certification label | None | Missing; — |
| S2-L03 | Target rear GAWR from certification label | None | Missing; — |
| S2-L04 | Tire and loading information | None | Missing; — |
| S2-L05 | Certification-label source/inspection metadata | None | Missing; — |
| S2-W01 | Calibrated front, rear, and total vehicle weigh-in with condition log | None | Missing; — |
| S2-R01 | Engine/fuel-system removal scope and measured masses/locations | None | Missing; — |
| S2-C01 | Exact battery supplier datasheet, identity, mass, dimensions, electrical and thermal limits | None | Missing; — |
| S2-C02 | Exact motor supplier documentation and part-specific ratings/mass | None | Missing; — |
| S2-C03 | Exact inverter identity, datasheet, ratings, mass, and interfaces | None | Missing; — |
| S2-P01 | Target packaging survey with datums, envelopes, mounts, clearances, and photographs | None | Missing; — |
| S2-E01 | Configuration-specific signed engineering review | None | Missing; — |
| S2-Q01 | Dated exact-SKU battery and motor quotes with scope | None | Missing; — |

The IDs match the individual rows in [build record](build-record.md) and
[certification label record](certification-label-record.md); they do not
represent collected evidence.

## Intake Totals

| Evidence class | Collected | Missing |
|---|---:|---:|
| Target build record | 0 | 1 |
| Certification label / tire and loading documentation | 0 | 1 |
| Calibrated axle/total weigh-in | 0 | 1 |
| Removal measurement record | 0 | 1 |
| Battery supplier documentation | 0 | 1 |
| Motor supplier documentation | 0 | 1 |
| Inverter supplier documentation | 0 | 1 |
| Packaging measurement record | 0 | 1 |
| Signed engineering review | 0 | 1 |
| Dated supplier quotes | 0 | 1 |

Repository-only model evidence is not reclassified as target evidence. No
engineering calculation, catalog value, or compatibility status was changed.
