# Conflict Resolution Log

**Review date:** 2026-11-24  
**Sprint 1 open conflicts reviewed:** 10  
**Resolution outcome:** 0 resolved; no supporting target evidence was supplied.

For each entry, existing repository evidence was reviewed for sufficiency.
Indexed/model-level values can describe alternatives but cannot establish the
target configuration. No conflict is marked resolved without direct supporting
evidence. “Calculation impact” distinguishes current calculation inputs from
contextual report effects; it does not assert that a calculation was run or
changed during Sprint 2.

| Conflict | Existing evidence sufficient? | Additional evidence required | Calculation impact | Report impact | Status |
|---|---|---|---|---|---|
| Curb weight: 4,385 / 4,420 / 4,383 / 4,519 lb | No. Catalog and indexed OEM values are unreconciled and not target measurements. | VIN/build record, directly inspected OEM weight table, calibrated target total/front/rear weigh-in and condition log. | Yes: weight-balance baseline and load comparisons. | Yes: vehicle specification and weight-balance outputs. | Open |
| GVWR: 5,986 / 5,985 lb | No. Model-level one-pound difference does not establish label value. | Target certification-label photograph/owner documentation linked to vehicle identity. | Yes: gross-load comparisons. | Yes: ratings and risk statements. | Open |
| Overall length: 196.4 / 199.8 / 200.1 in | No. Catalog, manual, and indexed press-kit values have differing definitions or applicability not resolved. | Complete directly inspected OEM table and measurement definition; target build/condition if target dimension is claimed. | No current calculation dependency identified; may affect future packaging assessment. | Yes: dimension and package-context statements. | Open |
| Cargo volume: 16 / 15.8 / 40.8 / 76.5 ft3 | No. Seating configuration and complete source table are not established consistently. | Complete OEM cargo table and specified seat configuration/measurement method. | No current conversion calculation dependency identified. | Yes: cargo-capacity and configuration reports. | Open |
| Battery complete-pack price: $11,500 / $10,450 | No. Both are catalog values without a dated exact-SKU quote or common scope. | Dated quote for identified pack/SKU with currency, inclusions, and validity. | Yes: cost estimate if either value is used as input. | Yes: cost and procurement reporting. | Open |
| Battery mass: unknown / 1,096 lb API-only | No. API value has no supplier provenance and frontend value is unknown. | Exact-pack supplier datasheet or documented measurement with included hardware/configuration. | Yes: weight-balance and packaging inputs. | Yes: mass, fit, and risk reporting. | Open |
| Motor price: $4,800 / $5,200 | No. Catalog values lack a dated exact-part quote and common scope. | Dated quote for exact motor part and scope. | Yes: cost estimate if either value is used as input. | Yes: cost and procurement reporting. | Open |
| Motor mass: unknown / 220 lb API-only | No. API value is unsourced and frontend mass is unknown. | Exact-part supplier drawing/datasheet or documented measurement. | Yes: weight-balance and packaging inputs. | Yes: mass and risk reporting. | Open |
| Body style: Crossover / Luxury SUV | No. Existing labels do not establish the target's OEM/build classification or presentation definition. | Target build record and applicable OEM classification; document the intended display taxonomy. | No vehicle-physics calculation established; can affect illustrative template selection. | Yes: class/template and package wording. | Open |
| Height / roof rack: 68.6 / 71.4 in | Partly at model level: the manual distinguishes no-rack and with-rack heights. Target rack configuration is unknown. | Target build/configuration or physical height record establishing roof-rack state and measurement condition. | No current calculation dependency identified; may affect future clearance assessment. | Yes: height and clearance context. | Open |

**Resolved: 0 | Open: 10 | New: 0**

No additional conflict was created by the Sprint 2 repository review. The
height values are distinguishable as model configurations in M1, but the
target configuration remains unknown; therefore the existing register entry
remains open rather than being represented as a target resolution. See the
[conflict register](conflict-register.md) and [evidence index](evidence-index.md).
