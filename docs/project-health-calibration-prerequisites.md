# Project Health Calibration Prerequisites

## Current Decision

Calibration is **not authorized to proceed**. Keep methodology version `1.0.0` and status **Heuristic / Pending Future Validation**. Preserve all current weights and thresholds. Do not create synthetic, generated, or inferred outcome records.

## Known Data Limitations

- QX60 is the only approved vehicle evidence template.
- QX60 verification coverage is 5/21 (23.8%), at model level only.
- No donor vehicle exists; no vehicle-instance evidence is available.
- No completed conversion program exists.
- No reviewed project revision outcome dataset exists.
- No validated delay/rework outcome dataset exists.

These are real gaps, not zeros to impute or values to simulate. Do not treat demo, seed, or synthetic projects as calibration observations.

## Entry Criteria

Calibration may be proposed only after all of the following are available:

1. A completed conversion program with a traceable project and immutable revision history.
2. A reviewer-adjudicated dataset linking each evaluated revision to its evidence coverage, verification state, open blocker severity, dependency state, and system-level disposition.
3. Independently reviewed outcome labels for delay, rework, material design change, and completion, with provenance and definitions.
4. Named engineering owners for the risk model, system boundaries, severity rubric, and acceptance criteria.
5. A documented validation plan that separates tuning records from holdout evaluation records and reports sample size, uncertainty, and known selection bias.
6. Written approval from the responsible engineering governance group before changing scores, status thresholds, or interpretation.

## Change Control

- Keep version `1.0.0` and all weights unchanged until entry criteria are met and approval is recorded.
- Any approved formula, weight, source mapping, template, or threshold change requires a new methodology version and regression tests.
- Preserve existing requirement-template IDs. New vehicle templates require separately approved applicability and evidence requirements.
- Continue displaying the calibration status in the dashboard and conversion report.
- If prerequisites remain unavailable, prioritize explainability, evidence provenance, review workflows, and project traceability rather than score tuning.