# Changelog

All notable changes to the CEVOS project will be documented in this file.

The format is based on Keep a Changelog and follows Semantic Versioning principles.

---

# [Unreleased]

# [0.4.0] - Local internal demo

> Local version metadata only; not tagged, committed, published, or approved for Installer Beta or Fleet Pilot.

### Added

- Build Readiness Dashboard displaying existing compatibility, checklist, documentation coverage, range, and cost statuses without a new score
- Conversion-package summary of selected components and existing screening and planning results
- QX60 reference-vehicle verification matrix and evidence-acquisition package, including unresolved conflicts
- **200–300 Mile Conversion Range Target & 240-Mile Demo Build:** Added target-window validation (200–300 mi), required usable kWh readout, readiness blockers, and updated the 2017 Infiniti QX60 reference demo build to an 80 kWh LFP Split Pack (76.8 kWh usable @ 0.32 kWh/mi = 240 miles expected)
- **1/2/3-Zone Split Battery Installation Layout & 3D Packaging:** Added 1-zone, 2-zone, and 3-zone split battery layout presets across wheelbase zones (Front Bay Cradle, Center Tunnel Spine, Rear Fuel/Cargo Well), Split-Zone Volume Fit packaging screening, and multi-zone 3D CAD viewport and STL export support
- **Calibrated Performance Simulator:** Calibrated City/Highway Wh/mi energy consumption to the configured range consumption basis and surfaced Peak vs. Continuous gradeability
- **Procurement-to-Cost Pipeline (Steps 8 → 7 → 5):** Added one-click bulk RFQ generation for unquoted required BOM lines, one-click supplier quote price sync into BOM items, and BOM category total sync into the Conversion Cost Calculator
- **63-Vehicle Canonical Catalog & Unit Tests:** Verified all 63 donor entries in `data/vehicles.json` and added unit test coverage for the 200–300 mi range target, 3-zone split layout, split-zone volume fit, and calibrated simulator

### Changed

- Clarified reference-build, empty-state, and completion-record persistence messaging
- QX60 verification remains 5/21 fields (23.8%) at model level; no new evidence was available. Documentation coverage in the app uses a different set of requirements and does not indicate engineering approval.
- PostgreSQL project persistence and authenticated owner-based access are available when configured; production-like recovery targets and independent security assessment remain unverified

# [0.4.0-rc.2] - 2026-11-09

> Local pre-release candidate; not tagged, committed, or published.

### Fixed

- Battery packaging screening assigns each pack dimension to a distinct envelope axis (all six permutations) and no longer reports a false fit
- PostgreSQL identity provenance is deserialized with the same case-insensitive options as the JSON fallback, preserving `legacy-unverified` and other statuses
- Vehicle detail modal shows "Unknown" instead of invented defaults for missing battery, motor, range, confidence, weight, or seating values

### Documentation

- Added [battery data sources](docs/battery-data-sources.md); the frontend battery catalog is authoritative for application workflows
- README demo build is labeled legacy and unverified; unsourced 400 V and 0-60 mph claims were removed


# [0.4.0-rc.1] - 2026-11-07

> Pre-release candidate for validation; not a final or published release.

### Added

- Editable battery configuration for LFP, NMC, and sodium-ion options, with nullable pack specifications, supplier and warranty assumptions, separate cell/pack/installed pricing, and configurable cost assumptions
- Canonical year/trim-aware vehicle catalog with field-level provenance, import validation, PostgreSQL migration, and compatible API IDs
- Side-by-side Workhorse 50/60/80 reference-package configuration with explicit usable-energy range, user-entered mass assumptions, supplier pricing, preliminary fit/weight screening, documented engineer overrides, and saved comparison inputs
- Improved range calculator using usable capacity and estimated/measured kWh-per-mile inputs, editable vehicle/pack mass, drivetrain, aerodynamic, rolling-resistance, HVAC/accessory, and temperature assumptions, and conservative/expected/optimistic scenarios; retains the former 3 mi/kWh estimate as a labeled reference
- Optional preliminary axle-rating and GVWR comparisons based on user-entered ratings
- Optional occupants/cargo weight and location included in estimated axle loads and total weight
- Editable conversion-cost calculator with component-level low/expected/high scenarios, vehicle-class labor assumptions, supplier-quote metadata, cost-per-usable-kWh, cost drivers, and honest comparison to the $15,000 investigation target
- Vehicle-specific compatibility screening classifications with measured battery-envelope and mass-budget checks, axle-load/rating flags, component-location evidence, structural/high-voltage/network review tracking, and explicit non-certification limitations
- Shared project configuration contract with unique project identifiers, immutable saved revisions, full snapshots, field-level change tracking, module-specific Planner/Battery/Cost/CAD/Simulator/Reporting views, saved calculations, and JSON export

### Changed

- Cost estimates no longer count an unknown battery price as zero
- Weight-balance guidance and PDF reports explicitly distinguish rating comparisons from engineering or compliance determinations
- Project API validation rejects whitespace-only required identifiers
- README demo build is labeled as legacy, unverified planning defaults; unsourced 400 V and 0-60 mph (5.6 s) claims were removed

### Removed

- `CostOptimizationEngine.jsx` (the "Illustrative Cost Scenario" card) was replaced by the itemized conversion-cost calculator. It used hard-coded labor ($10,000), engineering ($2,500), and component ($3,000) constants, a $121/kWh battery rate, $20/kW motor rate, and fixed percentage "savings" assumptions, and treated unknown battery/motor prices as $0. Its "optimized cost projection" and "fleet metrics" (average cost and count at/below $15,000 across the catalog) are not carried forward; reconsider them for v0.5.0 only with documented, editable, sourced assumptions.

### Testing

- Frontend: 77 Node tests and 3 Vitest smoke tests pass, including battery, range, conversion-cost, compatibility, catalog, revision, saved-vehicle identity, and real jsPDF output coverage
- Backend: 14 API and validation tests pass, including existing vehicle IDs, search/pagination, battery/motor routes, and project CRUD
- PostgreSQL 16: migrations passed apply, rerun, and rollback checks; the canonical importer loaded 20 vehicles and 500 specifications and preserved all 20 legacy API IDs. A live API check confirmed recovery to PostgreSQL-backed results after a temporary startup connection failure.
- Independent code review: two medium-severity findings were fixed and regression-tested; public API access control and deployment CORS remain documented limitations
- Production frontend build succeeds; Vite reports an existing advisory that the main JavaScript chunk exceeds 500 kB

# [0.3.0] - 2026-11-06

### Added

- Input-based static axle-load estimates with saved measurements and component weights
- Additional added/removed component entries with source URLs and longitudinal positions
- Conversion reports with estimate assumptions, screening basis, next steps, and page numbers

### Changed

- Compatibility guidance now explains rule-of-thumb references and avoids implying validation
- CI uses Node.js 24-compatible GitHub Actions

---

# [0.2.0] - 2026-11-06

## Added

- Web-based build designer with a searchable vehicle catalog and QX60 demo build
- Battery and motor configuration with range and cost estimates, preliminary compatibility screening, and bills of materials
- Browser-local project save, reload, and comparison workflows
- Vehicle catalog API with a local catalog fallback
- PDF conversion report exports

## Changed

- Load PDF generation on demand to reduce the initial app bundle
- Upgrade frontend build and test tooling to patched Vite and Vitest versions
- Expand and reorganize structured vehicle catalog data

## Fixed

- Prevent the demo and powertrain selection workflow from blanking the page

---

# [0.1.0] - 2026-08-04

## Added

- Initial repository structure and documentation
- Contribution guide and code of conduct
- Project roadmap, architecture, and security policy
- Placeholder directories for frontend, backend, simulator, AI, assets, and CAD
- Initial vehicle-library foundation for the Infiniti QX60 prototype
