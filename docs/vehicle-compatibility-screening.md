# Vehicle Compatibility Screening

Compatibility screening is an investigation-priority aid. It does not automatically approve a conversion, establish vehicle safety, crashworthiness, roadworthiness, or regulatory compliance, or replace vehicle-specific engineering.

## Classifications

- **Preliminary candidate**: the entered evidence reveals no conflict in the limited checks, required data is present, and the structural, high-voltage, and network review statuses are recorded as reviewed by a qualified engineer. This classification is not approval to build or operate; user-entered review statements are not independently verified.
- **Requires additional engineering**: evidence is missing, a review is pending or flagged, or a coarse project rule-of-thumb needs investigation. Missing data is never interpreted as a pass.
- **Not currently recommended**: entered measurable constraints conflict, such as battery dimensions exceeding the measured rectangular envelope in every orientation, pack mass exceeding the entered budget, or estimated axle/GVWR load exceeding a supplied rating. Resolve the conflict and obtain engineering review before advancing.

## Evidence used

Screening uses the selected vehicle's available curb weight, exterior dimensions, wheelbase, and axle/GVWR ratings; selected pack dimensions and weight; a user-entered measured pack envelope and allowable battery mass; and weight-balance inputs for original drivetrain mass, battery/motor mass and positions, inverter/additional component mass and positions, and estimated front/rear axle loads. It flags missing vehicle specifications and unknown axle ratings.

Exterior vehicle dimensions and cargo volume are not treated as usable battery packaging space. The rectangular pack-envelope check allows reorientation but does not calculate clearances, structure, fasteners, service access, crash behavior, or installation feasibility. Weight-balance is a static estimate based on entered values; it does not assess suspension, braking, tire capacity, or dynamic loading.

Electrical architecture, high-voltage integration, structural/suspension suitability, and network/ECU complexity require documented qualified-engineer review. Statuses, reviewer identity, and notes are user-entered and not verified by C-EVOS. Engineering review is required even for a preliminary candidate. C-EVOS does not generate or transmit live ECU or CAN commands.

## Project workflow and reports

The measured packaging envelope and battery mass budget are entered in the Workhorse comparison inputs and reused for the selected battery's screening. Enter component masses and mounting locations in Weight-Balance Planning, including the inverter as an additional component. Record engineering review statuses and notes in Compatibility Screening. These inputs are saved with the browser-local project and included in the conversion report.

Rules-of-thumb for battery capacity and motor power are only prompts for further investigation, not fitment, powertrain, or safety limits. A qualified engineer must review vehicle-specific dimensions, load data, structural mounting, and high-voltage integration before parts are purchased or fabrication begins.
