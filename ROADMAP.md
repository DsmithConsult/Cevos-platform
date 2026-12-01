# CEVOS Roadmap

## Community EV Operating System

**Affordable • Modular • Open Source**

This roadmap outlines the planned evolution of CEVOS from a vehicle conversion planning tool into a comprehensive platform for EV design, simulation, collaboration, and deployment.

---

# Project Status

**Current Phase:** Core Platform

**Last Stable Version:** v0.3.0

**Local Demo:** v0.4.0 (not tagged or published)

**Primary Prototype Vehicle:** Infiniti QX60 (2017)

---

# Project Vision

CEVOS aims to become the leading open-source platform for:

- EV conversion planning
- Vehicle electrification simulation
- Engineering collaboration
- Component selection
- Community knowledge sharing
- AI-assisted conversion design

---

# Development Principles

Every feature must support at least one of the following goals:

✅ Improve engineering accuracy

✅ Reduce conversion complexity

✅ Increase affordability

✅ Improve accessibility for builders and educators

✅ Encourage open collaboration and transparency

---

# Roadmap Phases

## Phase 1: Foundation

Focus on establishing the platform structure, community infrastructure, and core data model.

### Planned Work
- Establish the repository structure and documentation
- Define the vehicle library format and data model
- Create the initial project README and contribution workflow
- Document the prototype vehicle and early component concepts

---

## Phase 2: Core Platform

Expand the platform into a usable planning environment.

### Planned Work
- Build the frontend experience for browsing vehicles and components
- Implement backend services for project data and configuration
- Add initial simulation and estimation tools
- Support simple project and conversion configuration workflows

---

## Phase 3: Advanced Engineering Tools

Introduce more sophisticated engineering and analysis capabilities.

### Planned Work
- Expand the AI engineering advisor capabilities
- Improve 3D visualization and packaging tools
- Support richer reporting and export workflows
- Introduce deeper performance and weight distribution calculations

---

## Phase 4: Community and Ecosystem Growth

Grow the platform into a collaborative open-source ecosystem.

### Planned Work
- Add more vehicle and component datasets
- Encourage community contributions and validation
- Improve documentation, onboarding, and collaboration workflows
- Support shared project templates and community best practices

---

# Milestones

## v0.1
- Initial repository setup
- Prototype vehicle documentation
- Foundation for vehicle and component libraries

## v0.2
- Early web-based planning experience
- Basic simulation calculators and configuration tools

## v0.3
- Input-based static weight-balance planning with explicit measurement and safety limitations
- User-entered added/removed conversion component weights and locations in weight-balance estimates
- Sourced component mass metadata for weight-balance estimates
- Reports that disclose estimates, assumptions, weight-balance inputs/results, and screening limitations
- Actionable engineering-advisor screening with visible rule basis and next steps
- Expanded engineering analysis
- Improved AI-supported design guidance

## v0.4
- Optional comparison of estimated axle loads and total weight against user-entered axle ratings and GVWR, with explicit unverified-data and non-compliance limitations
- Optional occupants/cargo weight and location included in estimated axle loads and GVWR comparisons
- Canonical year/trim-aware vehicle catalog with field-level provenance, validated PostgreSQL import, and compatible frontend/API identifiers
- Modular battery configuration for LFP, NMC, and sodium-ion, with editable pack specifications, costs, and provenance-aware unknowns
- Workhorse 50/60/80 reference packages, configurable range estimates, and itemized low/expected/high conversion-cost scenarios
- Vehicle-specific preliminary compatibility screening and revisioned project configuration projections for all planned modules
- Build Readiness Dashboard and conversion-package summary reuse existing checklist, traceability, screening, range, and cost results without adding a readiness score
- QX60 reference verification matrix and evidence-acquisition plan; current coverage is 5/21 fields (23.8%) at model level
- Release candidate validation, installation/migration instructions, automated tests, PDF coverage, and explicit known limitations

The local v0.4.0 demo does not include dedicated CAD or Performance Simulator workspaces or organization-wide sharing. PostgreSQL project persistence and authenticated owner-based access are available when configured. Installer Beta and Fleet Pilot remain no-go; production-like recovery targets are unverified and an independent security assessment is outstanding.

## v1.0
- Mature open-source platform for EV conversion planning and collaboration
