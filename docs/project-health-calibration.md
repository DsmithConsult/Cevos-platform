# Project Health Calibration Register

## Status

**Calibration status: Heuristic / Pending Future Validation.** No engineering outcome dataset currently supports calibration. Current values remain unchanged and are for workflow prioritization only; they must not be used as safety, release, investment, or regulatory gates.

**Data status:** QX60 is the only approved vehicle template; verification remains 5/21 (23.8%) at model level. No donor vehicle exists. No completed conversion program, reviewed project revision dataset, or validated delay/rework outcome dataset is available. Do not create synthetic calibration records.

The active policy is `PROJECT_HEALTH_METHODOLOGY_VERSION = 1.0.0` in `frontend/src/services/projectHealth.ts`. Weights and status thresholds are centralized there. Change the version whenever a formula, weight, mapping, source reliability, or threshold changes; do not overwrite the current version label for an already released policy.

## Risk Policy

| Factor | Current weight | Calibration evidence required | Approval |
| --- | ---: | --- | --- |
| Blocker severity | 35% | Reviewed blocker dispositions, severity rubric, and examples of program impact | Pending |
| Missing evidence | 25% | Historical evidence gaps linked to delayed, reopened, or changed engineering decisions | Pending |
| Unsupported requirements | 20% | Reviewed unverified/superseded requirements and resulting decision changes | Pending |
| Incomplete dependencies | 20% | Task dependency records compared with schedule slips and blocked work | Pending |

Risk bands are Low below 25, Medium from 25 to under 50, High from 50 to under 75, and Critical from 75 to 100. Validate these bands against an adjudicated set of historical project states before treating them as operational escalation thresholds.

## System Health Policy

System scores use the weights in `SYSTEM_HEALTH_WEIGHTS`. The table lists input weights; available inputs are normalized when an input is absent.

| System | Evidence | Checklist | Tasks | BOM | Procurement inputs | Approval |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| Battery | 5 | 2 | 2 | 1 | N/A | Pending |
| Powertrain | 5 | 2 | 2 | 1 | N/A | Pending |
| Cooling | N/A | 4 | 3 | 3 | N/A | Pending |
| HV Safety | 5 | 2 | 1 | 2 | N/A | Pending |
| Procurement | N/A | N/A | N/A | N/A | Quotes 5, approved suppliers 3, approved quotes 2 | Pending |
| Installation | N/A | N/A | 6 | 4 | N/A | Pending |

Status thresholds are Healthy at 80+, Warning at 50-79, and Critical below 50. A subsystem with no mapped inputs is shown as Warning with a zero progress indicator and an explicit missing-basis note. Confirm system boundaries, applicable records, and thresholds with the responsible engineering owners.

## Evidence Template Expansion

The registry currently contains only `qx60-engineering-evidence-v1` with 17 requirements. Do not copy it to another vehicle or mark a template supported until an engineering owner approves:

- Vehicle identity and applicability scope, including model year, trim, and configuration variants.
- Requirement IDs, system ownership, impact rating, and applicability rationale.
- Acceptable evidence classes, source confidence, verification criteria, and supersession rules.
- Expected evidence gaps and tests for coverage, confidence, readiness, risk, and subsystem mapping.

Add an approved immutable template ID to `REQUIREMENT_TEMPLATE_REGISTRY`; retain existing IDs and versions for saved evidence compatibility.

## Calibration Data Request

For each historical project revision, request a reviewer-adjudicated record containing project phase, requirement support and verification state, blocker severity and disposition, task dependency closure, subsystem outcome, and whether the project experienced a delay, rework, or material decision change. Include the reviewer, review date, and evidence reference. Exclude synthetic/demo projects from production calibration.

See [Project Health Calibration Prerequisites](project-health-calibration-prerequisites.md) for the readiness gate before calibration begins.