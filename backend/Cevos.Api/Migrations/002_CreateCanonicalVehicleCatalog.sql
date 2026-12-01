BEGIN;

CREATE TABLE IF NOT EXISTS canonical_vehicles (
    canonical_id TEXT PRIMARY KEY,
    legacy_api_id INTEGER UNIQUE,
    make TEXT NOT NULL CHECK (length(btrim(make)) > 0),
    model TEXT NOT NULL CHECK (length(btrim(model)) > 0),
    year INTEGER NOT NULL CHECK (year BETWEEN 1886 AND 2100),
    trim TEXT,
    identity_provenance JSONB NOT NULL,
    planner_hints JSONB NOT NULL DEFAULT '{}'::jsonb,
    migration_notes TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_canonical_vehicles_variant
    ON canonical_vehicles (lower(make), lower(model), year, lower(COALESCE(trim, '')));

CREATE TABLE IF NOT EXISTS canonical_vehicle_aliases (
    alias TEXT PRIMARY KEY CHECK (length(btrim(alias)) > 0),
    canonical_id TEXT NOT NULL REFERENCES canonical_vehicles(canonical_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS canonical_vehicle_specifications (
    canonical_id TEXT NOT NULL REFERENCES canonical_vehicles(canonical_id) ON DELETE CASCADE,
    specification_key TEXT NOT NULL CHECK (length(btrim(specification_key)) > 0),
    value JSONB NOT NULL,
    unit TEXT,
    provenance_status TEXT NOT NULL CHECK (
        provenance_status IN ('verified', 'estimated', 'user-provided', 'legacy-unverified', 'unknown')
    ),
    source_url TEXT CHECK (source_url IS NULL OR source_url LIKE 'https://%'),
    source_description TEXT,
    retrieved_at DATE,
    notes TEXT,
    PRIMARY KEY (canonical_id, specification_key),
    CHECK (provenance_status <> 'unknown' OR value = 'null'::jsonb),
    CHECK (
        provenance_status <> 'verified'
        OR (source_url IS NOT NULL AND source_description IS NOT NULL AND retrieved_at IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS ix_canonical_vehicles_search
    ON canonical_vehicles (lower(make), lower(model), year);

CREATE OR REPLACE VIEW canonical_vehicle_compatibility AS
SELECT
    vehicle.legacy_api_id AS vehicle_id,
    vehicle.canonical_id,
    vehicle.make,
    vehicle.model,
    COALESCE(vehicle.trim, '') AS trim,
    vehicle.year,
    vehicle.aliases,
    vehicle.specifications,
    vehicle.identity_provenance,
    vehicle.planner_hints,
    vehicle.migration_notes,
    vehicle.vehicle_type,
    vehicle.body_style,
    vehicle.drive_type,
    vehicle.wheelbase_in,
    vehicle.length_in,
    vehicle.width_in,
    vehicle.height_in,
    vehicle.curb_weight_lbs,
    vehicle.gvwr_lbs,
    vehicle.front_axle_rating_lbs,
    vehicle.rear_axle_rating_lbs,
    vehicle.seating_capacity,
    vehicle.door_count,
    vehicle.cargo_volume_ft3,
    vehicle.horsepower,
    vehicle.torque_lb_ft,
    vehicle.fuel_tank_gallons,
    vehicle.recommended_battery_kwh,
    vehicle.recommended_motor_kw,
    vehicle.estimated_range_miles,
    vehicle.confidence_score,
    vehicle.battery_location,
    vehicle.motor_location,
    vehicle.electronics_location,
    vehicle.thermal_system_location
FROM (
    SELECT
        canonical_vehicles.*,
        ARRAY(
            SELECT alias.alias
            FROM canonical_vehicle_aliases AS alias
            WHERE alias.canonical_id = canonical_vehicles.canonical_id
            ORDER BY alias.alias
        ) AS aliases,
        COALESCE((
            SELECT jsonb_object_agg(
                specification.specification_key,
                jsonb_build_object(
                    'value', specification.value,
                    'unit', specification.unit,
                    'provenanceStatus', specification.provenance_status,
                    'sourceUrl', specification.source_url,
                    'sourceDescription', specification.source_description,
                    'retrievedAt', specification.retrieved_at,
                    'notes', specification.notes
                )
            )
            FROM canonical_vehicle_specifications AS specification
            WHERE specification.canonical_id = canonical_vehicles.canonical_id
        ), '{}'::jsonb) AS specifications,
        (
            SELECT specification.value #>> '{}'
            FROM canonical_vehicle_specifications AS specification
            WHERE specification.canonical_id = canonical_vehicles.canonical_id
              AND specification.specification_key = 'vehicleType'
        ) AS vehicle_type,
        (
            SELECT specification.value #>> '{}'
            FROM canonical_vehicle_specifications AS specification
            WHERE specification.canonical_id = canonical_vehicles.canonical_id
              AND specification.specification_key = 'bodyStyle'
        ) AS body_style,
        (
            SELECT specification.value #>> '{}'
            FROM canonical_vehicle_specifications AS specification
            WHERE specification.canonical_id = canonical_vehicles.canonical_id
              AND specification.specification_key = 'drivetrain'
        ) AS drive_type,
        (
            SELECT (specification.value #>> '{}')::NUMERIC
            FROM canonical_vehicle_specifications AS specification
            WHERE specification.canonical_id = canonical_vehicles.canonical_id
              AND specification.specification_key = 'wheelbaseIn'
        ) AS wheelbase_in,
        (
            SELECT (specification.value #>> '{}')::NUMERIC
            FROM canonical_vehicle_specifications AS specification
            WHERE specification.canonical_id = canonical_vehicles.canonical_id
              AND specification.specification_key = 'lengthIn'
        ) AS length_in,
        (
            SELECT (specification.value #>> '{}')::NUMERIC
            FROM canonical_vehicle_specifications AS specification
            WHERE specification.canonical_id = canonical_vehicles.canonical_id
              AND specification.specification_key = 'widthIn'
        ) AS width_in,
        (
            SELECT (specification.value #>> '{}')::NUMERIC
            FROM canonical_vehicle_specifications AS specification
            WHERE specification.canonical_id = canonical_vehicles.canonical_id
              AND specification.specification_key = 'heightIn'
        ) AS height_in,
        (
            SELECT (specification.value #>> '{}')::INTEGER
            FROM canonical_vehicle_specifications AS specification
            WHERE specification.canonical_id = canonical_vehicles.canonical_id
              AND specification.specification_key = 'curbWeightLbs'
        ) AS curb_weight_lbs,
        (
            SELECT (specification.value #>> '{}')::INTEGER
            FROM canonical_vehicle_specifications AS specification
            WHERE specification.canonical_id = canonical_vehicles.canonical_id
              AND specification.specification_key = 'gvwrLbs'
        ) AS gvwr_lbs,
        (
            SELECT (specification.value #>> '{}')::INTEGER
            FROM canonical_vehicle_specifications AS specification
            WHERE specification.canonical_id = canonical_vehicles.canonical_id
              AND specification.specification_key = 'frontAxleRatingLbs'
        ) AS front_axle_rating_lbs,
        (
            SELECT (specification.value #>> '{}')::INTEGER
            FROM canonical_vehicle_specifications AS specification
            WHERE specification.canonical_id = canonical_vehicles.canonical_id
              AND specification.specification_key = 'rearAxleRatingLbs'
        ) AS rear_axle_rating_lbs,
        (
            SELECT (specification.value #>> '{}')::INTEGER
            FROM canonical_vehicle_specifications AS specification
            WHERE specification.canonical_id = canonical_vehicles.canonical_id
              AND specification.specification_key = 'seatingCapacity'
        ) AS seating_capacity,
        (
            SELECT (specification.value #>> '{}')::INTEGER
            FROM canonical_vehicle_specifications AS specification
            WHERE specification.canonical_id = canonical_vehicles.canonical_id
              AND specification.specification_key = 'doorCount'
        ) AS door_count,
        (
            SELECT (specification.value #>> '{}')::NUMERIC
            FROM canonical_vehicle_specifications AS specification
            WHERE specification.canonical_id = canonical_vehicles.canonical_id
              AND specification.specification_key = 'cargoVolumeFt3'
        ) AS cargo_volume_ft3,
        (
            SELECT (specification.value #>> '{}')::INTEGER
            FROM canonical_vehicle_specifications AS specification
            WHERE specification.canonical_id = canonical_vehicles.canonical_id
              AND specification.specification_key = 'horsepower'
        ) AS horsepower,
        (
            SELECT (specification.value #>> '{}')::INTEGER
            FROM canonical_vehicle_specifications AS specification
            WHERE specification.canonical_id = canonical_vehicles.canonical_id
              AND specification.specification_key = 'torqueLbFt'
        ) AS torque_lb_ft,
        (
            SELECT (specification.value #>> '{}')::NUMERIC
            FROM canonical_vehicle_specifications AS specification
            WHERE specification.canonical_id = canonical_vehicles.canonical_id
              AND specification.specification_key = 'fuelTankGallons'
        ) AS fuel_tank_gallons,
        (
            SELECT (specification.value #>> '{}')::INTEGER
            FROM canonical_vehicle_specifications AS specification
            WHERE specification.canonical_id = canonical_vehicles.canonical_id
              AND specification.specification_key = 'recommendedBatteryKWh'
        ) AS recommended_battery_kwh,
        (
            SELECT (specification.value #>> '{}')::INTEGER
            FROM canonical_vehicle_specifications AS specification
            WHERE specification.canonical_id = canonical_vehicles.canonical_id
              AND specification.specification_key = 'recommendedMotorKW'
        ) AS recommended_motor_kw,
        (
            SELECT (specification.value #>> '{}')::INTEGER
            FROM canonical_vehicle_specifications AS specification
            WHERE specification.canonical_id = canonical_vehicles.canonical_id
              AND specification.specification_key = 'estimatedRangeMiles'
        ) AS estimated_range_miles,
        (
            SELECT (specification.value #>> '{}')::INTEGER
            FROM canonical_vehicle_specifications AS specification
            WHERE specification.canonical_id = canonical_vehicles.canonical_id
              AND specification.specification_key = 'confidenceScore'
        ) AS confidence_score,
        (
            SELECT specification.value #>> '{}'
            FROM canonical_vehicle_specifications AS specification
            WHERE specification.canonical_id = canonical_vehicles.canonical_id
              AND specification.specification_key = 'batteryLocation'
        ) AS battery_location,
        (
            SELECT specification.value #>> '{}'
            FROM canonical_vehicle_specifications AS specification
            WHERE specification.canonical_id = canonical_vehicles.canonical_id
              AND specification.specification_key = 'motorLocation'
        ) AS motor_location,
        (
            SELECT specification.value #>> '{}'
            FROM canonical_vehicle_specifications AS specification
            WHERE specification.canonical_id = canonical_vehicles.canonical_id
              AND specification.specification_key = 'electronicsLocation'
        ) AS electronics_location,
        (
            SELECT specification.value #>> '{}'
            FROM canonical_vehicle_specifications AS specification
            WHERE specification.canonical_id = canonical_vehicles.canonical_id
              AND specification.specification_key = 'thermalSystemLocation'
        ) AS thermal_system_location
    FROM canonical_vehicles
) AS vehicle;

COMMIT;
