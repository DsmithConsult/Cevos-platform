# QX60 Vehicle-Instance Verification

**Assessment date:** 2026-11-24  
**Current state:** No access to an actual 2017 QX60 is confirmed in the
available project records. No vehicle, VIN, owner documentation, label photo,
build record, or scale ticket was supplied. Treat access as **not available**
until a specific vehicle and its evidence source are made available.

The QX60 remains a **model-level reference vehicle**, not a verified vehicle
instance. Its vehicle matrix remains **5/21 = 23.8%**; target-instance
verification remains **0/21**. Do not infer identity, ratings, or measurements
from catalog or model-level specifications.

## Acquisition Checklist

The IDs below are tracking references, not acquired evidence. `Missing` means
no target-specific evidence is currently recorded in the project.

| Group | Field | Evidence needed | Acquisition status | Evidence reference |
|---|---|---|---|---|
| Identity | VIN | VIN-linked factory build record or owner documentation; redact VIN in shared reports when necessary | Missing | None |
| Identity | Trim / grade | VIN-matched factory build record or manufacturer documentation | Missing | None |
| Identity | Drivetrain | VIN-matched build record or manufacturer documentation | Missing | None |
| Identity | Factory options | VIN-matched build record listing applicable factory configuration/options | Missing | None |
| Label data | GVWR | Legible certification-label photograph or owner document linked to target | Missing | None |
| Label data | Front GAWR | Legible certification-label photograph or owner document linked to target | Missing | None |
| Label data | Rear GAWR | Legible certification-label photograph or owner document linked to target | Missing | None |
| Label data | Tire/loading information | Tire and loading label photograph or owner documentation, including all visible values/instructions | Missing | None |
| Measurement data | Total weight | Calibrated scale ticket/log with date, scale ID/calibration, and vehicle condition | Missing | None |
| Measurement data | Front axle weight | Calibrated scale ticket/log with date, scale ID/calibration, and vehicle condition | Missing | None |
| Measurement data | Rear axle weight | Calibrated scale ticket/log with date, scale ID/calibration, and vehicle condition | Missing | None |

Record values and units exactly as shown. For the weigh-in, document fuel/charge,
occupants, cargo, installed/removal state, tires, and equipment. Preserve the
original scale ticket or photograph and link all three readings to the same
vehicle condition. Do not derive a missing reading from the others.

## Field-to-Evidence Map

| Field | Evidence needed | Required source linkage |
|---|---|---|
| VIN | Factory build record or owner document | Protected target identifier; redact for shared/public copies if necessary |
| Trim / grade | Build record | Must match the target VIN |
| Drivetrain | Build record | Must match the target VIN |
| Factory options | Build record | VIN-specific option/configuration list |
| GVWR | Certification label | Label image or owner document linked to the target |
| Front GAWR | Certification label | Label image or owner document linked to the target |
| Rear GAWR | Certification label | Label image or owner document linked to the target |
| Tire/loading information | Tire/loading label | Label image or owner document linked to the target |
| Total weight | Calibrated scale ticket | Same date and vehicle condition as axle readings; recorded as its own evidence item |
| Front axle weight | Calibrated scale ticket | Scale ID/calibration and vehicle condition recorded |
| Rear axle weight | Calibrated scale ticket | Scale ID/calibration and vehicle condition recorded |

## Blocker Summary

| Verification blocker | Current status | Minimum evidence to clear |
|---|---|---|
| Build Record | Missing | VIN-linked record establishing trim, drivetrain, and factory options |
| Certification Label | Missing | Target label evidence establishing GVWR, both GAWR values, and tire/loading information |
| Calibrated Weigh-In | Missing | Total and front/rear scale readings with calibration and condition metadata |

An evidence record is not by itself proof that a field value is correct or
target-applicable. Review source identity, completeness, and applicability
before changing matrix status or resolving conflicts.

## Sprint 3 Direction

Until vehicle access is confirmed, stop pursuing a higher verification
percentage. Keep the reference at 23.8% and direct v0.5 effort toward
Conversion Package, BOM, and installer workflow improvements. Resume this
checklist only when a specific vehicle and traceable evidence can be obtained.