# Battery Configuration

The frontend retains the original battery fields (`id`, `name`, `capacity`, `cost`, `weightLb`, and `weightSourceUrl`) and extends each record with configuration data. `capacity` remains the legacy gross-capacity value in kWh. Additional fields support chemistry (`LFP`, `NMC`, or `Sodium-ion`), usable capacity, dimensions in millimetres, pack voltage and power, AC/DC charging, BMS and thermal requirements, supplier details, warranty assumptions, and field-level provenance.

Blank numeric fields and unavailable chemistry remain `null`. Workhorse tiers have no pre-assigned chemistry or usable capacity. The existing NMC pack names are retained as templates; their chemistry and catalog price are explicitly marked `legacy-unverified`, not supplier-verified. The editor lets users classify new entries as `user-provided` or `estimated`; neither status is independently verified. Do not copy generic chemistry properties or supplier claims into individual pack records without a source for that pack.

The data structure is documented in [battery.schema.json](../data/battery.schema.json). Validation and range/cost helpers live in `frontend/src/services/batteryConfiguration.js`; the editor is available after selecting a pack.

## Pricing boundaries

- **Cell-only price** is informational and is never substituted for a complete-pack price.
- **Complete battery-pack price** is the battery amount counted in the pack-based component/conversion estimate.
- **Installed conversion-system price** is shown separately and is never added to the pack-based estimate, avoiding double counting.
- Labor rate/hours, engineering-review fee, and miscellaneous-components allowance are editable cost assumptions.

The older `cost` field remains as a compatibility alias for complete-pack price. If a pack price is unknown, it stays null and the total estimate is incomplete.

## Workhorse reference package comparison

The existing IDs `workhorse-50kwh`, `workhorse-60kwh`, and `workhorse-80kwh` remain unchanged with nominal capacities of 50, 60, and 80 kWh. Their intended segments are compact vehicles / selected sedans, mainstream sedans, and selected larger sedans / crossovers, respectively. These labels describe reference use only; they are not fitment guarantees.

The package comparison lets each tier independently select a chemistry and enter usable capacity, pack weight, pack dimensions, pack-level specific-energy assumption, supplier, and complete-pack price. All values remain blank/unknown by default except the existing nominal capacities. No chemistry-specific performance, usable-capacity fraction, weight, dimension, or price is inferred. Estimated range is `entered usable kWh × entered vehicle miles per usable kWh`; it stays unavailable until both inputs are supplied. Estimated weight is derived only from an explicitly entered pack-specific-energy assumption (`nominal kWh × 1,000 / Wh/kg`, converted to pounds), unless an entered or documented measured pack weight is available.

For preliminary screening, users enter a vehicle-specific measured packaging envelope and allowable battery mass budget. Dimension comparison allows the pack's three rectangular dimensions to be reoriented; a reported pass does not account for clearances, shape, mountings, structural loads, or service access. A known envelope or mass-budget exceedance disables selection of that reference package. Unknown inputs remain visibly unknown and never count as a pass. Selecting a package only transfers its configured battery data into the existing planner; it does not assert vehicle compatibility.

The optional engineer measurement override records a claimed name/qualification, date, HTTPS evidence link, and notes. The weight override is used only while all attribution/documentation fields are complete. C-EVOS does not verify credentials or supporting evidence. Package profiles and comparison inputs are saved with the project. These preliminary calculations do not establish safety, crashworthiness, roadworthiness, or regulatory compliance.

## Range assumptions

The original 3 miles/kWh calculation remains visible as a legacy reference only. The primary [improved range calculator](./range-calculator.md) requires usable capacity and explicitly classified expected energy consumption; it does not substitute gross capacity or treat its output as a performance simulation.

Battery specifications, charging limits, pack fitment, BMS/thermal requirements, and warranty entries are planning data only. They do not establish compatibility, safety, roadworthiness, or regulatory compliance; verify requirements against pack- and vehicle-specific supplier documentation and engineering review.
