# Shared Project Configuration

## Data flow

1. The Vehicle Planner selects a catalog vehicle. Battery and motor selection add stable catalog component IDs; editable battery specifications retain the existing battery format.
2. Range, cost, weight-balance, packaging, and engineering review inputs are collected once in the build configuration. Their calculation results are saved alongside the inputs.
3. Saving creates a unique project ID and immutable configuration revision. Saving changed data for an existing project appends a revision with its own revision ID, timestamp, snapshot, and field-level change list. Unchanged saves retain the existing revision.
4. `sharedConfiguration` is the canonical, revisioned module contract. It contains vehicle and component references/configuration, editable assumptions, and saved results.
5. Vehicle Planner, Battery Configuration, Conversion Cost Calculator, CAD Workspace, Performance Simulator, and Conversion Reporting obtain module-specific projections through the shared project configuration service. Each projection identifies the same project ID, revision, and revision ID.
6. Reports include the project ID and saved revision. Reports generated while editing warn that the live working configuration may have unsaved changes. JSON export downloads the selected saved shared configuration.

The project UI exposes a module configuration view and allows loading prior revisions. Historical data is not edited in place; saving a changed historical configuration creates another revision. Change records list paths that changed, and each revision retains its own full snapshot and calculation results.

## Module coverage

The Planner, battery and cost configuration, and conversion report already have working UI surfaces. This repository does not yet contain a dedicated CAD workspace or performance simulator UI. The shared configuration service includes their consumers now: CAD receives vehicle exterior dimensions, measured pack envelope, battery dimensions/mass, and component references; the simulator receives the vehicle/powertrain, range assumptions, and saved range results. The shared module panel previews these exact versioned payloads. Future CAD/simulator screens should consume the service rather than introducing their own project forms or storage.

## Storage and scope

Projects are currently persisted to browser `localStorage`; they are available to modules within that browser profile, not shared across users, devices, or browsers. The existing backend project repository is in-memory and does not yet store the full configuration or revision history. The `cevos_projects` database migration is not wired to project CRUD. Therefore this implementation provides a single-browser shared project source of truth, not a cloud collaboration or durable server-side project service.

Existing local projects are kept readable. When an older project is edited and saved, its previous state is retained as a baseline revision before the new revision is appended. Missing vehicle or component specifications remain `null`; module consumers must not infer them.
