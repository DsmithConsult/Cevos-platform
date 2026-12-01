# QX60 Verification Roadmap

## Sprint 3 Decision: No Vehicle Access Confirmed

The available project records contain no actual 2017 QX60 access, VIN, owner
documents, label photographs, or scale tickets. Treat vehicle-instance
acquisition as **blocked pending access**, not as a software task or a
coverage target. Keep the QX60 explicitly identified as a model-level
reference at **5/21 = 23.8%**; do not project or claim an increase.

For v0.5, prioritize Conversion Package, BOM, and installer workflow
improvements. Keep their source status and missing evidence visible, and do
not change engineering calculations or compatibility behavior. Reopen the
vehicle-specific sequence below only when access to a specific target and its
records is confirmed; use the [instance verification checklist](vehicle-instance-verification.md).

## Conditional Vehicle-Instance Sequence

The acquisition sequence below is not a Sprint 3 commitment while access is
unavailable. It becomes actionable after an actual target vehicle and
traceable source artifacts are available.

## What prevents the QX60 from exceeding 50% verification coverage?

- No target VIN/build record
- No target certification label
- No documented front/rear/total physical measurements
- Open curb, GVWR, length and cargo conflicts
- No exact battery/motor/inverter supplier evidence

## What single piece of evidence provides the largest verification increase?

The **target build record** or exact VIN/build package. It should include grade, drivetrain, market, build date and options. The certification label may be the quickest three-field gain, but without build applicability it cannot establish the complete target configuration.

## What conflict creates the greatest engineering risk?

The **curb-weight conflict**, because it changes the baseline mass used for static load calculations and interacts with GVWR and axle ratings.

## Fastest path to 50%

1. Obtain the VIN/build record.
2. Photograph the certification label.
3. Record both documents against a single target identifier.
4. Disposition the GVWR/GAWR and identity rows.

The combined record can conservatively move the matrix beyond 50%, subject to direct evidence and no double counting.

## Fastest path to 75%

1. Complete the calibrated weight and physical measurement campaign.
2. Resolve curb, GVWR, length and cargo conflicts against complete OEM sources.
3. Verify wheelbase/tracks/dimensions applicable to the exact build.
4. Obtain exact component datasheets and mass/dimension evidence.
5. Add Level 3/4 evidence only after target applicability is established.

Do not assign 75% merely by collecting PDF or supplier documents; each 21-field row must map to the target and have a conflict disposition.
