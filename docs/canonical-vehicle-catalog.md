# Canonical Vehicle Catalog

`data/vehicles.json` is the canonical vehicle catalog shared by the frontend and .NET API. Each record describes one make/model/year/trim variant. The canonical string `id` is stable; `legacyApiId` preserves the existing integer API identifier, and `aliases` retains legacy planner IDs such as `qx60`.

Specifications are individually nullable and carry `provenanceStatus`, `sourceUrl`, `sourceDescription`, `retrievedAt`, and `notes`. Statuses are:

- `verified`: a cited value with a source URL, description, and retrieval date.
- `estimated`: a sourced or explicitly estimated value; review its notes before use.
- `user-provided`: entered by a user, not independently verified.
- `legacy-unverified`: retained from an existing C-EVOS catalog without recoverable source metadata.
- `unknown`: the value is `null`.

The original catalogs did not record reliable sources for their values. Migrated values and planner hints therefore remain `legacy-unverified`; the migration does not add source URLs, dates, or vehicle specifications. Where legacy sources conflict, the selected compatibility value is retained and the discrepancy is noted. For example, the QX60 planner and API catalogs use different body-style labels, and its API catalog and reference file disagree on curb weight and wheelbase; the canonical record preserves the legacy planner label and documents the differences. These records are planning inputs, not evidence of fit, safety, roadworthiness, or regulatory compliance.

The 43 additional variants come from the user-compiled dataset in `tools/vehicle-catalog/user-compiled-vehicles.csv`. Their values are `user-provided`, not independently verified; planning hints are explicitly unverified and do not establish range or fitment. No source URLs are implied. The 2018 Tesla Model 3 is an OEM EV benchmark, not an ICE conversion donor.

## Validate and migrate

Run the local checks from the repository root:

```bash
node tools/vehicle-catalog/validate-vehicles.mjs
node tools/vehicle-catalog/migrate-legacy-catalog.mjs
```

The legacy migration utility reconciles the former frontend, JSON, and API catalogs, preserving each existing identifier and variant. It validates the canonical file on subsequent runs rather than re-importing the already-migrated source data.

To add a variant, edit the canonical JSON record, use `null` with `unknown` provenance for unavailable values, then run the validator and tests. Do not copy a specification from another year or trim unless a source verifies it for that exact variant.

## PostgreSQL

The additive migration creates `canonical_vehicles`, `canonical_vehicle_aliases`, and `canonical_vehicle_specifications`, plus the `canonical_vehicle_compatibility` view. It does not drop or rewrite the existing `catalog_vehicles` table. The view presents the legacy API fields while retaining canonical IDs, aliases, provenance, and nullable values.

Apply the schema and import the validated catalog:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 \
  -f backend/Cevos.Api/Migrations/002_CreateCanonicalVehicleCatalog.sql
DATABASE_URL="$DATABASE_URL" node tools/vehicle-catalog/import-vehicles.mjs
```

The importer validates before connecting, performs transactional upserts, and preserves nulls and provenance. Run it again after updating the JSON to synchronize canonical record fields and specifications. It does not delete catalog records. The API continues to serve `/api/vehicles` and `/api/vehicles/{id:int}`; `/api/vehicles/canonical/{id}` additionally resolves canonical IDs and aliases. The API reads PostgreSQL after the migration is applied and otherwise uses the shared JSON catalog when no database is configured or reachable.

Before migration, take a database backup. To roll back the added schema, use:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 \
  -f backend/Cevos.Api/Migrations/002_CreateCanonicalVehicleCatalog.down.sql
```

The down migration removes the canonical tables and imported catalog records; it leaves the legacy catalog table untouched. Export any new canonical entries before rolling it back.
