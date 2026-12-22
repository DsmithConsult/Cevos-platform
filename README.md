# CEVOS
## Community EV Operating System

**Affordable • Modular • Open Source**

CEVOS is an open-source prototype for planning electric vehicle conversions.

The current web app brings vehicle data, powertrain selection, preliminary screening, planning estimates, and project reports into one workflow. The longer-term vision is a collaborative engineering workspace; not all planned capabilities are implemented yet.

---

## Vision

Converting a vehicle to electric power often requires information scattered across forums, spreadsheets, CAD files, build threads, and vendor catalogs.

CEVOS brings these tools together into a single platform.

The current prototype lets users:

- Browse or search donor vehicles and load an Infiniti QX60 demo build
- Select a battery pack and motor
- Review preliminary compatibility findings and planning estimates
- Review existing screening, checklist, documentation coverage, range, and cost statuses in the Build Readiness Dashboard
- Inspect a conversion-package summary of the selected components and existing planning results
- Follow transparent rule-of-thumb screening with explicit next steps and engineering review limitations
- Enter measured vehicle and component data, including additional added/removed parts, for a preliminary static axle-load estimate
- Generate a bill of materials and PDF conversion report with estimate assumptions, weight-balance inputs/results, and preliminary review limitations
- Save, reload, and compare builds in the current browser

---

## Core Objectives

### Affordable

Reduce the cost and complexity of planning EV conversions.

### Modular

Support multiple vehicle platforms, battery architectures, and powertrain options.

### Open Source

Enable builders, engineers, educators, and enthusiasts to collaborate and contribute.

### Community Driven

Create a shared knowledge base of proven EV conversion designs.

---

## Current Prototype

### Demo Build (illustrative, unverified)

The app loads a **2017 Infiniti QX60** demo build for exploring the workflow. The values below are **legacy, unverified planning defaults** carried over from earlier C-EVOS catalogs. Their original sources were not recorded; they are not measured, validated, or manufacturer-confirmed, and they are not performance claims.

| Item | Demo default | Status |
|------|--------------|--------|
| Vehicle | 2017 Infiniti QX60 AWD | Legacy catalog identity; verify year/trim against vehicle documentation |
| Battery | 80 kWh LFP Split Pack | Hypothetical demo baseline: 76.8 kWh usable, 1,040 lb, $12,400 across a 3-zone split layout (Front Bay Cradle, Center Tunnel Spine, Rear Fuel/Cargo Well); not an exact released catalog product |
| Motor | Phoenix HyperDrive 180 (180 kW) | Hypothetical demo baseline: $3,800; exact SKU and datasheet remain unverified |
| Estimated range | 240 miles expected | Hypothetical planning result from 76.8 kWh usable energy and 0.32 kWh/mile assumptions (209 mi conservative / 267 mi optimistic; within 200–300 mi target window) |
| Cost scenario | $17,500 low / $22,400 expected / $27,100 high | Hypothetical planning scenario totals, not supplier quotes or engineering bids |
| System voltage | Unknown | No voltage is recorded for any catalog battery; an earlier "400V" figure had no source and was removed |
| 0-60 mph | Not available | An earlier "5.6 seconds" figure had no source or simulation behind it and was removed |

Legacy battery prices and weights are described in [battery data sources](docs/battery-data-sources.md).

The [vehicle verification matrix](docs/vehicle-verification-matrix.md) remains at **5/21 fields (23.8%)**, based on model-level evidence rather than verification of a specific donor. The [reference verification package](docs/qx60-reference-verification-package.md) identifies conflicts and the evidence needed to improve coverage. The dashboard's project-documentation coverage uses different requirements and is not equivalent to this matrix or engineering approval.

### Engineering Guidance Limitations

CEVOS compatibility guidance prioritizes vehicles for further investigation; it is not engineering validation or approval. The screening can compare entered battery dimensions to a measured rectangular envelope, check entered battery mass budgets, and flag static axle-load estimates against entered ratings. It also tracks missing vehicle/component specifications and user-entered structural, high-voltage, and network review status. These checks do not establish clearances, vehicle safety, crashworthiness, roadworthiness, or regulatory compliance. Qualified engineers must review structural mounting and high-voltage integration before purchase or fabrication.

---

## Future Roadmap

Planned capabilities include physical fitment and weight-distribution analysis, interactive 3D packaging, deeper simulation, AI-supported recommendations, wiring diagrams, and organization-wide sharing. See [ROADMAP.md](ROADMAP.md) for milestones and scope.

## Run Locally

### Containerized demo

Requirements: Docker with Compose v2.

```bash
docker compose up --build
```

Open `http://localhost:8080`. The stack starts the React frontend, .NET 9 API, and PostgreSQL 16 with the ordered project/Identity/MFA migrations. Stop and remove the containers with:

```bash
docker compose down
```

The container stack is for local/private demonstration only. Its PostgreSQL volume persists project data; use `docker compose down -v` only when you intentionally want to erase that local demo data. The repository does not include production credentials or an external deployment provider. See [the recovery plan](docs/security-operational-readiness.md) before using the stack for anything beyond synthetic or approved local data.

### Source development

Requirements: Node.js 22+, npm, and (for the API) .NET 9 SDK plus JWT and MFA-key configuration. PostgreSQL is required for project storage and Identity; without it, the API can serve the canonical JSON vehicle catalog.

```bash
cd frontend
npm ci
npm run dev -- --host 0.0.0.0
```

Run frontend tests and a production build from `frontend/`:

```bash
npm test
npm run build
```

Configure JWT and MFA-key settings as described in [backend database setup](backend/Cevos.Api/README.md), then start the API in another terminal:

```bash
cd backend/Cevos.Api
dotnet run
```

The frontend requests the vehicle catalog from `http://localhost:5000/api` by default. Override this with `VITE_API_URL`; if the API is unavailable, the app uses its local vehicle catalog.

For optional PostgreSQL setup, ordered migrations, and catalog import instructions, see [backend database setup](backend/Cevos.Api/README.md).

## Data and Storage

- The shared canonical vehicle catalog is [data/vehicles.json](data/vehicles.json). It retains planner aliases and legacy API IDs, supports year/trim variants and nullable specifications, and records field-level provenance. Legacy values without recoverable citations remain explicitly unverified. See [the catalog migration guide](docs/canonical-vehicle-catalog.md).
- By default, saved projects are stored in browser local storage and are not shared across browsers or devices.
- The optional PostgreSQL frontend mode uses the authenticated project API for durable storage and supports explicit import of browser-local projects.
- Range, cost, and compatibility results are planning estimates, not engineering validation. See the limitations below before relying on them.
- Compatibility classifications are investigation priorities: preliminary candidate, requires additional engineering, or not currently recommended. Missing axle ratings, packaging measurements, component masses/locations, and structural/electrical/network information are flagged rather than assumed. Even a preliminary candidate is not an approval to build or operate. C-EVOS does not generate live ECU or CAN commands. See [vehicle compatibility screening](docs/vehicle-compatibility-screening.md).
- The Compatibility Review stage includes a manually maintained Engineering Completion assistant. It starts with unknown statuses and shows read-only Suggested Evidence from matching catalogs and calculator inputs, including provenance/source type and detected curb-weight conflicts. Suggested values never update checklist statuses, scoring, or readiness. The tracker stores user-attested statuses and notes per vehicle/battery/motor selection in saved project revisions; it does not update automatically when specifications change and is not included in reports. Completion is an item-weighted average: unknown 0%, legacy-unverified 25%, user-provided 50%, verified 100%. RED means a Tier A planning item is unknown or legacy-unverified; PLANNING means all Tier A planning items are user-provided or verified but other planning items are incomplete; YELLOW means all planning items are user-provided or verified but review items are incomplete; GREEN means all items are user-provided or verified. The top three missing actions are ordered by Tier A (high impact), B (engineering detail), then C (documentation), then by estimated score gain to user-provided, with checklist order breaking ties. Each item counts separately. Supported workflows may require additional inputs, which must be entered separately. “Verified” and review statuses are user claims, not independently checked; these levels and scores measure evidence completeness only, not engineering validity, fitment, or safety approval.
- Weight-balance planning requires user-entered scale measurements, wheelbase, and component masses/locations. Additional added/removed parts and occupants/cargo can be entered individually. Optional axle-rating and GVWR comparisons use user-entered, unverified values; the static two-axle estimate excludes unlisted parts, suspension, and dynamic loading and is not a compliance or safe-load determination.
- Battery and motor mass metadata uses `weightLb` and `weightSourceUrl` as defined in [data/component.schema.json](data/component.schema.json). Unknown catalog weights remain `null`; a mass is only prefilled when a positive value has an HTTPS source. Users can record optional weight-source URLs with manual inputs; those links are not independently verified.
- The original 75, 95, and 120 kWh battery records remain supported with unchanged IDs. The frontend catalog is the authoritative source for planner, cost, range, and report workflows; the API `/api/batteries` catalog is a separate legacy list whose prices and weights are unverified and which the frontend does not call. See [battery data sources](docs/battery-data-sources.md).
- Workhorse 50, 60, and 80 kWh reference packages are additive, preserve their existing IDs and nominal capacities. Their side-by-side comparison accepts chemistry, usable capacity, pack mass/dimensions, supplier pricing, and measured vehicle constraints without inventing unknown specifications. Fitment or weight-budget exceedances block package selection; unknowns remain unknown.
- Battery configurations retain the existing record format while allowing editable chemistry, usable capacity, pack dimensions/electrical limits, charging, supplier, BMS/thermal requirements, warranty assumptions, and separate cell/pack/installed pricing. The optional documented engineer weight override records user-claimed attribution and evidence but does not independently verify credentials; see [battery configuration](docs/battery-configuration.md).
- The improved range calculator estimates conservative, expected, and optimistic range from usable capacity and explicitly classified energy consumption. Weight, drivetrain, aerodynamic, HVAC/accessory, and temperature adjustments are optional and editable; see [range calculator assumptions](docs/range-calculator.md).
- The conversion-cost calculator itemizes editable low/expected/high component, labor, integration, and other costs; unknown costs stay blank, supplier quotes are clearly user-entered, and the $15,000 affordability objective is only compared against a complete expected estimate. See [conversion cost calculator assumptions](docs/conversion-cost-calculator.md).
- Saved builds now use a shared, revisioned configuration contract for module consumers, with vehicle/component references, assumptions, saved calculations, immutable history, change tracking, report revision metadata, and configuration export. The CAD module includes a donor-agnostic preparation workspace and planning-only export; it does not create donor geometry or claim fitment. The Performance Simulator still receives a shared-data projection rather than a dedicated workspace. See [shared project configuration data flow](docs/shared-project-configuration.md).

## Known Limitations and Release Readiness

- **v0.4.0 is prepared for local internal demonstration only**, not a tagged, published, or approved release. Installer Beta and Fleet Pilot remain no-go.
- Vehicle, range, battery, cost, compatibility, and weight outputs are planning estimates and screening only. They do not establish fitment, safety, crashworthiness, roadworthiness, or regulatory compliance. Qualified engineering review remains required for structural and high-voltage integration.
- Vehicle data includes legacy values without recoverable source citations. Such values are labeled unverified; unknown specifications remain null.
- Browser-local storage remains the default; PostgreSQL project persistence must be configured and enabled explicitly.
- The CAD preparation workspace is available for revision-pinned references, assumptions, evidence gaps, and planning-only export. Donor-specific geometry, mounting, and fitment validation require an actual donor vehicle. The Performance Simulator still has no dedicated workspace.
- Project API access uses Identity, JWT and owner-based roles. Administrators and engineers require TOTP MFA. Organization sharing, password recovery, MFA key rotation, and an independent deployment security review are not implemented.
- Recovery testing has used isolated local infrastructure only; production-like RPO/RTO have not been measured.
- The API's PostgreSQL catalog is optional. Its migration/import path is separate from project persistence.
- C-EVOS does not generate live ECU or CAN commands.

---

## Security Notice

- **Project access requires authentication.** Identity-issued JWTs, owner checks, and role-based permissions protect project endpoints; catalog and health endpoints remain public.
- **CORS requires explicit origins.** No cross-origin browser access is allowed unless configured.
- **The API is for trusted local or private environments only.** Do not expose it to the public internet or use it for sensitive project data.
- **Public deployment still requires** TLS, validated MFA operations and recovery, operational rate limiting, and an independent security review.

---

## Project Architecture

```text
cevos-platform/
├── backend/
├── data/
├── database/            (empty placeholder files; not used)
├── docs/
├── engineering-engine/  (empty placeholder files; not used)
└── frontend/
```

### Frontend

- React 18 and Vite
- JSX and CSS, with TypeScript service and type modules
- jsPDF for report exports

### Backend

- .NET 9 Web API
- Catalog API with a shared canonical JSON fallback and optional PostgreSQL canonical catalog
- PostgreSQL project repository with owner-based access and revision snapshots

---

## Development Roadmap

- Latest stable release: v0.3.0
- Local demo: v0.4.0 (not tagged or published)
- Detailed milestones: [ROADMAP.md](ROADMAP.md)

---

## Contributing

Contributions are welcome.

Areas of interest include:

- Vehicle data
- CAD models
- Wiring diagrams
- Battery designs
- Software development
- Testing and validation
- Documentation

Please submit issues, feature requests, and pull requests through GitHub.

---

## Mission Statement

Our mission is to accelerate EV adoption by making vehicle electrification practical, understandable, and accessible to builders everywhere.

Together we can create an open platform that enables anyone to design, simulate, and share reliable EV conversions.

---

## Status

**Project Status:** Prototype

**Last Stable Release:** v0.3.0

**Local Demo:** v0.4.0 (not tagged or published)

**Next Target:** Evidence acquisition and release-gate review before any wider deployment

**Project Type:** Open Source

**License:** MIT

---

*"Build the future. Together."* ⚡🚗
