# Improved Range Calculator

The planner's primary range estimate uses:

`usable battery energy (kWh) / adjusted energy consumption (kWh/mile)`

Gross capacity is never substituted for unknown usable capacity. Enter an expected baseline consumption and classify it as **estimated** or **measured**. Source notes and an optional HTTPS URL are saved with the project and included in conversion reports; user-entered sources are not independently verified.

The calculator shows expected, conservative, and optimistic estimates. The default scenario sensitivities are editable planning assumptions: conservative consumption is 15% above adjusted expected consumption and optimistic consumption is 10% below it. They are not validated confidence bounds or promises about real-world performance.

Optional adjustments are left unapplied unless the required inputs are present:

- Vehicle mass and rolling resistance: reference vehicle mass, configured vehicle mass excluding the battery, battery mass, baseline rolling-resistance share, and rolling-resistance energy change.
- Aerodynamics: aerodynamic share of baseline energy and aerodynamic energy change.
- Drivetrain losses: traction-energy share plus reference and configured motor and inverter efficiencies.
- HVAC and accessories: explicitly entered additive kWh/mile.
- Temperature: explicitly entered percentage change in energy consumption.

These are simplified, editable planning relationships. A baseline consumption figure may already include some or all of these effects; avoid double-counting by choosing a suitable baseline and only entering adjustments that describe changes relative to it. Missing optional assumptions are reported as not applied, not silently estimated. The legacy 3 miles/kWh calculation remains visible as a separate reference only and is not used by the improved calculator.

All range outputs are preliminary estimates, not guaranteed real-world range or engineering validation.
