# Battery Data Sources

C-EVOS currently has two independent battery lists. They were reconciled by inspection only; no record was removed, renamed, renumbered, or migrated, and no conflicting value was silently chosen.

## Catalog comparison

| Original record | Frontend (`frontend/src/data/batteries.js`) | API (`backend/Cevos.Api/Data/CatalogDataStore.cs`, `GET /api/batteries`) |
|-----------------|---------------------------------------------|---------------------------------------------------------------------------|
| 95 kWh | ID `95kwh`, "95 kWh NMC Pack", price $11,500 | ID `1`, "95 kWh NMC", price $10,450, weight 1,096 lb |
| 75 kWh | ID `75kwh`, "75 kWh NMC Pack", price $9,000 | ID `2`, "75 kWh NMC", price $8,200, weight 875 lb |
| 120 kWh | ID `120kwh`, "120 kWh NMC Pack", price $14,000 | ID `3`, "120 kWh NMC", price $13,500, weight 1,450 lb |
| Workhorse 50/60/80 | IDs `workhorse-50kwh`, `-60kwh`, `-80kwh`; price unknown | Not present |

| Attribute | Frontend | API | Conflict? |
|-----------|----------|-----|-----------|
| Pack price | Legacy, `legacy-unverified`; scope (cell vs. pack vs. installed) not recorded | Unlabeled hard-coded value | **Yes, all three legacy packs differ** (frontend is $550 / $800 / $500 higher) |
| Pack weight | `null` (unknown) | 1,096 / 875 / 1,450 lb, no source | **Yes.** Unknown versus unsourced numbers |
| Chemistry | `"NMC"` for legacy packs, labeled `legacy-unverified` (inferred from the name only); `null` for Workhorse | Only implied by the name | Consistent label, but not verified for either |
| Nominal (gross) capacity | 75 / 95 / 120 / 50 / 60 / 80 kWh, `legacy-unverified` for the legacy packs | 75 / 95 / 120 kWh | No conflict |
| Usable capacity | `null`, user-entered | No field | No data in either |
| Dimensions | `null`, user-entered | No field | No data in either |
| Voltage, discharge, charging | `null`, user-entered | No field | No data in either |
| Supplier | `null`, user-entered | No field | No data in either |
| ID type | String | Integer | Different identifier schemes, same ordering (95, 75, 120 ↔ 1, 2, 3) |

## Authoritative source by workflow

| Workflow | Authoritative source | Notes |
|----------|----------------------|-------|
| Battery configuration, Workhorse comparison, range, conversion cost, compatibility screening, PDF report, saved projects and revisions | Frontend catalog, plus user edits stored in the project | The frontend never calls `/api/batteries`; no UI workflow reads the API battery list |
| `GET /api/batteries` consumers | API list | Legacy-compatibility list only. Its prices and weights have no recorded source and must be treated as unverified illustrative planning values |
| Vehicle specifications | `data/vehicles.json` canonical catalog | Unrelated to batteries |

Only the frontend carries provenance (`legacy-unverified`, `unknown`, `user-provided`, `estimated`). No value in either catalog is a verified supplier quotation.

## Status of existing values

- The frontend legacy prices ($9,000 / $11,500 / $14,000) are retained as `legacy-unverified` pack prices. They are illustrative planning assumptions.
- The API prices and weights are retained for backward compatibility only. They are not used to calculate any frontend estimate and must not be used as verified data.
- The Workhorse packs carry nominal capacity only. Chemistry, usable capacity, weight, dimensions, price, and supplier remain unknown until entered by a user from a supplier datasheet or measurement.

## Recommendation (proposed; not yet implemented)

1. Keep the frontend catalog as the authoritative source for application workflows. It is the only one with provenance, nullable fields, and Workhorse records.
2. Do not edit the API values or add Workhorse records until a decision is made, because API consumers may rely on current values. As a minimal v0.5.0 follow-up, publish one shared catalog file (for example `data/batteries.json`, modeled on [battery.schema.json](../data/battery.schema.json)) that both sides load, with an explicit mapping `95kwh↔1`, `75kwh↔2`, `120kwh↔3`, and expose the API fields as nullable with provenance. Existing IDs and the existing response shape (`id`, `name`, `capacityKWh`, `weightLbs`, `cost`) would remain available.
3. Until then, mark the API response as legacy and unverified in documentation (done here) rather than changing its numbers.
