import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { validateVehicleCatalog } from "./validate-vehicles.mjs";

const quoteSql = (value) => value === null || value === undefined
  ? "NULL"
  : `'${String(value).replaceAll("'", "''")}'`;

const jsonSql = (value) => `${quoteSql(JSON.stringify(value))}::jsonb`;

export const buildImportSql = (vehicles) => {
  const statements = ["BEGIN;"];
  for (const vehicle of vehicles) {
    statements.push(`
      INSERT INTO canonical_vehicles (
        canonical_id, legacy_api_id, make, model, year, trim,
        identity_provenance, planner_hints, migration_notes
      ) VALUES (
        ${quoteSql(vehicle.id)}, ${vehicle.legacyApiId ?? "NULL"},
        ${quoteSql(vehicle.make)}, ${quoteSql(vehicle.model)}, ${vehicle.year},
        ${quoteSql(vehicle.trim)}, ${jsonSql(vehicle.identityProvenance)},
        ${jsonSql(vehicle.plannerHints)}, ARRAY[${vehicle.migrationNotes.map(quoteSql).join(", ")}]::TEXT[]
      )
      ON CONFLICT (canonical_id) DO UPDATE SET
        legacy_api_id = EXCLUDED.legacy_api_id,
        make = EXCLUDED.make,
        model = EXCLUDED.model,
        year = EXCLUDED.year,
        trim = EXCLUDED.trim,
        identity_provenance = EXCLUDED.identity_provenance,
        planner_hints = EXCLUDED.planner_hints,
        migration_notes = EXCLUDED.migration_notes,
        updated_at = CURRENT_TIMESTAMP;
    `);
    for (const alias of vehicle.aliases) {
      statements.push(`
        INSERT INTO canonical_vehicle_aliases (alias, canonical_id)
        VALUES (${quoteSql(alias)}, ${quoteSql(vehicle.id)})
        ON CONFLICT (alias) DO NOTHING;
        DO $catalog_alias$
        BEGIN
          IF NOT EXISTS (
            SELECT 1 FROM canonical_vehicle_aliases
            WHERE alias = ${quoteSql(alias)} AND canonical_id = ${quoteSql(vehicle.id)}
          ) THEN
            RAISE EXCEPTION 'Vehicle alias is already assigned to another canonical record: %', ${quoteSql(alias)};
          END IF;
        END;
        $catalog_alias$;
      `);
    }
    for (const [key, specification] of Object.entries(vehicle.specifications)) {
      statements.push(`
        INSERT INTO canonical_vehicle_specifications (
          canonical_id, specification_key, value, unit, provenance_status,
          source_url, source_description, retrieved_at, notes
        ) VALUES (
          ${quoteSql(vehicle.id)}, ${quoteSql(key)}, ${jsonSql(specification.value)},
          ${quoteSql(specification.unit)}, ${quoteSql(specification.provenanceStatus)},
          ${quoteSql(specification.sourceUrl)}, ${quoteSql(specification.sourceDescription)},
          ${quoteSql(specification.retrievedAt)}, ${quoteSql(specification.notes)}
        )
        ON CONFLICT (canonical_id, specification_key) DO UPDATE SET
          value = EXCLUDED.value,
          unit = EXCLUDED.unit,
          provenance_status = EXCLUDED.provenance_status,
          source_url = EXCLUDED.source_url,
          source_description = EXCLUDED.source_description,
          retrieved_at = EXCLUDED.retrieved_at,
          notes = EXCLUDED.notes;
      `);
    }
  }
  statements.push("COMMIT;");
  return statements.join("\n");
};

export const importCanonicalVehicles = async ({
  databaseUrl,
  catalogPath = new URL("../../data/vehicles.json", import.meta.url),
}) => {
  if (!databaseUrl) {
    throw new Error("Set DATABASE_URL or pass --database-url <connection-string>.");
  }
  const catalog = JSON.parse(await readFile(catalogPath, "utf8"));
  const errors = validateVehicleCatalog(catalog);
  if (errors.length) throw new Error(`Catalog validation failed:\n${errors.join("\n")}`);

  const directory = await mkdtemp(path.join(tmpdir(), "cevos-catalog-"));
  const sqlPath = path.join(directory, "import.sql");
  try {
    await writeFile(sqlPath, buildImportSql(catalog), { mode: 0o600 });
    const result = spawnSync("psql", [
      "--no-psqlrc",
      "--set", "ON_ERROR_STOP=1",
      "--dbname", databaseUrl,
      "--file", sqlPath,
    ], { encoding: "utf8", stdio: "inherit" });
    if (result.error) throw result.error;
    if (result.status !== 0) {
      throw new Error(`psql catalog import failed with exit code ${result.status}.`);
    }
    console.log(`Imported ${catalog.length} canonical vehicle variants.`);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
};

const currentScript = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;
if (currentScript) {
  const databaseUrlIndex = process.argv.indexOf("--database-url");
  const databaseUrl = databaseUrlIndex >= 0
    ? process.argv[databaseUrlIndex + 1]
    : process.env.DATABASE_URL;
  await importCanonicalVehicles({ databaseUrl });
}
