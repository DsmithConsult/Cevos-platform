# Readiness & Confidence Engine 2.0

## Purpose

The engine produces derived planning indicators from current project state. It does not replace the existing stage-advancement gate, establish engineering approval, or change project persistence. Scores recalculate from the active checklist, requirement template, evidence, tasks, dependencies, and blockers.

## Metrics

Evidence coverage counts applicable requirements with at least one active evidence record containing a non-empty locator. Superseded evidence does not support a requirement. Coverage is a documentation measure; an unverified record can increase coverage without being treated as verified.

Evidence quality is calculated for each requirement from the evidence confidence level and source classification, multiplied by verification status:

`record quality = (0.55 × confidence level / 4 + 0.45 × source reliability) × verification factor`

Verification factors are 1.0 for Verified, 0.65 for Under Review, 0.25 for Unverified, and 0 for Superseded. Source reliability values are maintained in `frontend/src/services/readinessConfidence.ts`. A requirement with no active evidence contributes zero quality. Requirement impact weights are Critical 3, High 2, Medium 1, and Low 0.5; the published coverage percentage remains an unweighted count.

Readiness is the weighted mean of available inputs: engineering checklist completion 40%, impact-weighted evidence support 30%, impact-weighted evidence quality 20%, and required-task/dependency completion 10%. When an input is unavailable, the remaining weights are normalized. This keeps checklist-verified work without evidence below full readiness.

Engineering confidence uses impact-weighted evidence support 40%, evidence quality 35%, verified requirement ratio 15%, and checklist completion 10%. It is unavailable when no applicable evidence requirement template exists.

Open blocker severity is Critical 3, High 2, Medium 1, and Low 0.5. The blocker adjustment is `min(20, total severity × 1.5)` percent; both scores are multiplied by `1 - adjustment / 100`. This proportional penalty preserves visible score movement at early project stages.

## Recommendations

Evidence and verification actions simulate requirement-level score changes; blocker actions simulate removal of one blocker and completion of its linked task when applicable. New-evidence estimates assume a requirement-appropriate source class and confidence level. The value score combines estimated readiness gain (40%), confidence gain (35%), blocker impact (15%), and missing-evidence impact (10%). Estimates are directional and do not guarantee that collecting or reviewing evidence will achieve the assumed result.

## Project Health Dashboard

The active policy is methodology version `1.0.0` with calibration status **Heuristic / Pending Future Validation**. Current scores are operational prioritization aids only. No weights have been calibrated against real program outcomes.

Project Health composes the readiness/confidence assessment, current blockers, six system scores, and the highest-ranked existing recommendation. Project risk is a 0-100 derived indicator:

`risk = 0.35 × blocker severity + 0.25 × missing evidence + 0.20 × unsupported requirements + 0.20 × incomplete dependencies`

Blocker severity is normalized against the maximum readiness-confidence penalty. Evidence and dependency factors are percentages of the applicable requirement/task set. Risk bands are Low below 25, Medium from 25 to under 50, High from 50 to under 75, and Critical from 75 onward.

System progress is assembled from relevant requirement evidence, checklist items, tasks, BOM classifications, and procurement records. Scores of 80 or above are Healthy, 50-79 are Warning, and below 50 are Critical; a system with no mapped project data is Warning and explicitly labels the missing basis. These subsystem scores are operational indicators, not independent subsystem verification.

Readiness, confidence, and coverage trends are recalculated from each available saved revision snapshot. They are not written into the project or revision. Every current health result and revision point identifies scoring method `1.0.0`; a displayed trend is recalculated consistently under the active method. Because computed values are not persisted, opening the same history after a future method update will recalculate old revisions under the new method. Cross-version score comparisons are not preserved.

## Limits

The current evidence requirement template is specific to the 2017 Infiniti QX60. Other vehicles do not receive fabricated evidence coverage or confidence scores. QX60 model-level verification remains 5/21 (23.8%); no donor-vehicle evidence is inferred. Score weights and source reliabilities require engineering governance and calibration against reviewed project outcomes before use as a release, safety, or investment gate.