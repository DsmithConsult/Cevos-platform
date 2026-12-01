import catalogBatteries from "../data/batteries.js";
import catalogMotors from "../data/motors.js";
import legacyQx60Reference from "../../../data/infiniti-qx60-2017.json" with { type: "json" };

const formatNumber = (value, unit, suffix = "") => {
  if (!Number.isFinite(value)) return null;
  const formatted = new Intl.NumberFormat("en-US").format(value);
  if (unit === "USD") return `$${formatted}`;
  return `${formatted} ${unit}${suffix ? ` ${suffix.trim()}` : ""}`;
};

const emptyEvidence = () => ({ catalog: [], userEntered: [], verified: [], discrepancies: [] });
const getVehicleStatus = (vehicle, key) => vehicle?.specifications?.[key]?.provenanceStatus ?? "unknown";
const getBatteryStatus = (battery, key) => battery?.specificationProvenance?.[key]?.status ?? "unknown";

const appendRecord = (evidence, group, value, status, sourceType, label, details = {}) => {
  if (value === null || value === undefined || value === "") return;
  const record = { label, value, status, sourceType, ...details };
  evidence[group].push(record);
};

const numericEvidence = (value, unit, suffix = "") => {
  const numeric = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numeric) && value !== "" && value !== null
    ? formatNumber(numeric, unit, suffix)
    : null;
};

const addVehicleField = (evidence, vehicle, key, unit, label, userValue, trackerEntry) => {
  const value = vehicle?.[key];
  const status = getVehicleStatus(vehicle, key);
  const sourceType = "Canonical vehicle catalog";
  appendRecord(evidence, "catalog", numericEvidence(value, unit), status, sourceType, label);
  const userValueText = numericEvidence(userValue, unit);
  if (userValueText !== null) {
    appendRecord(
      evidence, "userEntered", userValueText, "user-provided",
      "Weight-balance calculator input; user-entered and not independently verified.",
      "Weight-balance input",
    );
  }
  if (trackerEntry?.status === "verified") {
    const verifiedValue = userValueText ?? numericEvidence(value, unit);
    appendRecord(
      evidence, "verified", verifiedValue, "verified",
      "Checklist marked Verified by user; evidence not independently checked by C-EVOS.",
      "Checklist-marked value",
    );
  } else if (status === "verified") {
    appendRecord(evidence, "verified", numericEvidence(value, unit), status, sourceType, label);
  }
};

const addBatteryField = (
  evidence, battery, key, currentValue, unit, label, suffix = "", catalogKey = key, completionEntry,
) => {
  const catalogBattery = catalogBatteries.find(({ id }) => id === battery?.id);
  const catalogValue = catalogBattery?.[catalogKey];
  const catalogStatus = getBatteryStatus(catalogBattery, key);
  const currentStatus = getBatteryStatus(battery, key);
  const catalogText = numericEvidence(catalogValue, unit, suffix);
  const currentText = numericEvidence(currentValue, unit, suffix);
  appendRecord(evidence, "catalog", catalogText, catalogStatus, "Frontend battery catalog", label);
  if (currentText !== null && (currentText !== catalogText || currentStatus === "user-provided")) {
    appendRecord(evidence, "userEntered", currentText, currentStatus,
      "Current battery configuration; user-entered values are not independently verified.", "Current configuration");
  }
  if (currentStatus === "verified" && currentText !== null) {
    appendRecord(evidence, "verified", currentText, currentStatus,
      "Battery configuration provenance marked Verified.", "Current configuration");
  }
  addTrackerValue(evidence, completionEntry, currentValue, unit, suffix);
};

const addMotorField = (evidence, motor, key, unit, label, completionEntry, sourceDetails = "") => {
  const catalogMotor = catalogMotors.find(({ id }) => id === motor?.id);
  const catalogValue = catalogMotor?.[key];
  const currentValue = motor?.[key];
  const catalogText = numericEvidence(catalogValue, unit);
  const currentText = numericEvidence(currentValue, unit);
  appendRecord(
    evidence, "catalog", catalogText, "legacy-unverified",
    `Frontend motor catalog; field-level provenance/source is not recorded.${sourceDetails ? ` ${sourceDetails}` : ""}`, label,
  );
  if (currentText !== null && currentText !== catalogText) {
    appendRecord(evidence, "userEntered", currentText, "user-provided",
      "Current motor configuration; not independently verified.", "Current configuration");
  }
  addTrackerValue(evidence, completionEntry, currentValue, unit);
};

const addTrackerValue = (evidence, completionEntry, value, unit, suffix = "") => {
  if (completionEntry?.status !== "verified" || value === null) return;
  const formattedValue = typeof value === "string" && !Number.isFinite(Number(value))
    ? value
    : numericEvidence(value, unit, suffix);
  if (!formattedValue) return;
  appendRecord(
    evidence, "verified", formattedValue, "verified",
    "Checklist marked Verified by user; value and evidence are not independently checked by C-EVOS.",
    "Checklist-marked value",
  );
};

const getComponentCostEvidence = ({ battery, motor, conversionCostInputs, itemId, completionEntry }) => {
  const evidence = emptyEvidence();
  if (itemId === "component-costs") {
    for (const [component, id, catalogValue, status, sourceType] of [
      ["Battery pack", "batteryPack", battery?.costs?.completePackPrice ?? battery?.cost,
        getBatteryStatus(battery, "completePackPrice"), "Frontend battery catalog"],
      ["Motor", "motor", motor?.cost, "legacy-unverified",
        "Frontend motor catalog; field-level provenance/source is not recorded."],
    ]) {
      const costLine = conversionCostInputs.lineItems?.[id];
      appendRecord(evidence, "catalog", numericEvidence(catalogValue, "USD"), status,
        sourceType, `${component} catalog price`);
      if (costLine?.origin === "user" && Number.isFinite(costLine.expected)) {
        appendRecord(evidence, "userEntered", numericEvidence(costLine.expected, "USD"), "user-provided",
          "Conversion-cost calculator expected line; not independently verified.", `${component} expected cost`);
      }
      if (id === "batteryPack" && status === "verified") {
        appendRecord(evidence, "verified", numericEvidence(catalogValue, "USD"), "verified",
          "Battery configuration provenance marked Verified.", `${component} price`);
      }
    }
    const costLine = conversionCostInputs.lineItems?.batteryPack;
    addTrackerValue(evidence, completionEntry, costLine?.expected, "USD");
  }
  if (itemId === "supplier-quotes") {
    const quotes = Object.values(conversionCostInputs.lineItems || {})
      .filter((line) => line?.pricingStatus === "supplier-quote")
      .map((line) => ({
        supplier: line.supplierName || "Supplier not entered",
        reference: line.quoteReference || "Quote reference not entered",
        date: line.quotedAt || "Date not entered",
        source: line.sourceUrl || "Source not entered",
      }));
    for (const quote of quotes) {
      appendRecord(evidence, "userEntered", `${quote.supplier}; ${quote.reference}; ${quote.date}; ${quote.source}`,
        "user-provided", "User-entered supplier-quote metadata; quote not independently verified.", "Supplier quote");
    }
  }
  return evidence;
};

export const getEngineeringCompletionSuggestedEvidence = (
  itemId,
  {
    vehicle,
    battery,
    motor,
    weightBalanceInputs = {},
    conversionCostInputs = {},
    completionEntry = {},
  } = {},
) => {
  if (!vehicle && !battery && !motor) return null;

  if (itemId === "curb-weight") {
    const evidence = emptyEvidence();
    addVehicleField(evidence, vehicle, "curbWeightLbs", "lb", "Curb weight",
      weightBalanceInputs.vehicleWeightLb, completionEntry);
    if (vehicle?.canonicalId === legacyQx60Reference.id
        && Number.isFinite(legacyQx60Reference.curbWeightLbs)) {
      appendRecord(evidence, "catalog", formatNumber(legacyQx60Reference.curbWeightLbs, "lb"),
        "legacy-unverified", "Separate legacy QX60 reference file; source not recorded.",
        "Legacy reference curb weight", { discrepancy: legacyQx60Reference.curbWeightLbs !== vehicle.curbWeightLbs });
      if (legacyQx60Reference.curbWeightLbs !== vehicle.curbWeightLbs) {
        evidence.discrepancies.push("Canonical catalog and legacy reference list different curb weights.");
      }
    }
    if (completionEntry?.status === "verified") {
      addTrackerValue(evidence, completionEntry,
        weightBalanceInputs.vehicleWeightLb || vehicle?.curbWeightLbs, "lb");
    }
    return evidence;
  }

  if (itemId === "gvwr") {
    const evidence = emptyEvidence();
    addVehicleField(evidence, vehicle, "gvwrLbs", "lb", "GVWR",
      weightBalanceInputs.grossVehicleWeightRatingLb, completionEntry);
    return evidence;
  }

  if (itemId === "wheelbase") {
    const evidence = emptyEvidence();
    addVehicleField(evidence, vehicle, "wheelbaseIn", "in", "Wheelbase",
      weightBalanceInputs.wheelbaseIn, completionEntry);
    return evidence;
  }

  if (["battery-capacity", "battery-usable-capacity", "range-usable-capacity",
    "battery-weight", "battery-voltage", "battery-supplier", "battery-thermal",
    "battery-dimensions"].includes(itemId)) {
    if (!battery) return null;
    const evidence = emptyEvidence();
    const fields = {
      "battery-capacity": ["grossCapacityKWh", battery.capacity, "kWh", "Nominal capacity", "capacity", "nominal"],
      "battery-usable-capacity": ["usableCapacityKWh", battery.usableCapacityKWh, "kWh", "Usable capacity", "usableCapacityKWh", "usable"],
      "range-usable-capacity": ["usableCapacityKWh", battery.usableCapacityKWh, "kWh", "Usable capacity", "usableCapacityKWh", "usable"],
      "battery-weight": ["packWeightLb", battery.weightLb, "lb", "Pack weight", "weightLb", ""],
      "battery-voltage": ["voltageV", battery.voltageV, "V", "Nominal voltage", "voltageV", ""],
    };
    if (fields[itemId]) {
      const [key, value, unit, label, catalogKey, suffix] = fields[itemId];
      addBatteryField(evidence, battery, key, value, unit, label, suffix, catalogKey, completionEntry);
      if (itemId === "battery-weight" && Number.isFinite(Number(weightBalanceInputs.batteryWeightLb))
          && weightBalanceInputs.batteryWeightLb !== "") {
        appendRecord(evidence, "userEntered", numericEvidence(weightBalanceInputs.batteryWeightLb, "lb"),
          "user-provided", "Weight-balance calculator input; user-entered and not independently verified.",
          "Weight-balance battery mass");
      }
    } else if (itemId === "battery-supplier") {
      const value = battery.supplier?.name;
      appendRecord(evidence, "catalog",
        catalogBatteries.find(({ id }) => id === battery.id)?.supplier?.name,
        getBatteryStatus(catalogBatteries.find(({ id }) => id === battery.id), "supplier"),
        "Frontend battery catalog", "Supplier");
      if (value) appendRecord(evidence, "userEntered", value, getBatteryStatus(battery, "supplier"),
        "Current battery configuration; user-entered and not independently verified.", "Supplier");
    } else if (itemId === "battery-thermal") {
      const value = battery.requirements?.thermalManagement;
      if (value) appendRecord(evidence, "userEntered", value,
        battery.entryStatus || "user-provided",
        "Current battery configuration; user-entered and not independently verified.", "Thermal requirements");
      addTrackerValue(evidence, completionEntry, value, "");
    } else if (itemId === "battery-dimensions") {
      const catalogBattery = catalogBatteries.find(({ id }) => id === battery.id);
      for (const key of ["lengthMm", "widthMm", "heightMm"]) {
        const catalogValue = catalogBattery?.dimensions?.[key];
        const currentValue = battery.dimensions?.[key];
        const provenanceKey = key;
        const unit = "mm";
        const catalogText = numericEvidence(catalogValue, unit);
        const currentText = numericEvidence(currentValue, unit);
        appendRecord(evidence, "catalog", catalogText,
          getBatteryStatus(catalogBattery, provenanceKey), "Frontend battery catalog", key);
        if (currentText && (currentText !== catalogText || getBatteryStatus(battery, provenanceKey) === "user-provided")) {
          appendRecord(evidence, "userEntered", currentText, getBatteryStatus(battery, provenanceKey),
            "Current battery configuration; user-entered and not independently verified.", key);
        }
      }
    }
    return evidence;
  }

  if (itemId === "component-costs" || itemId === "supplier-quotes") {
    return getComponentCostEvidence({ battery, motor, conversionCostInputs, itemId, completionEntry });
  }

  if (["motor-power", "motor-torque", "motor-weight", "motor-dimensions", "motor-cooling"].includes(itemId)) {
    if (!motor) return null;
    const evidence = emptyEvidence();
    const fields = {
      "motor-power": ["power", "kW", "Power"],
      "motor-torque": ["torque", "Nm", "Torque (unit as displayed in the build UI)"],
      "motor-weight": ["weightLb", "lb", "Weight"],
    };
    if (fields[itemId]) {
      const [key, unit, label] = fields[itemId];
      addMotorField(
        evidence, motor, key, unit, label, completionEntry,
        itemId === "motor-torque" ? "Torque unit and rating conditions are not recorded." : "",
      );
      if (itemId === "motor-weight" && Number.isFinite(Number(weightBalanceInputs.motorWeightLb))
          && weightBalanceInputs.motorWeightLb !== "") {
        appendRecord(evidence, "userEntered", numericEvidence(weightBalanceInputs.motorWeightLb, "lb"),
          "user-provided", "Weight-balance calculator input; user-entered and not independently verified.",
          "Weight-balance motor mass");
      }
    } else if (itemId === "motor-dimensions" && motor.dimensions) {
      appendRecord(evidence, "catalog", JSON.stringify(motor.dimensions), "legacy-unverified",
        "Frontend motor catalog; field-level provenance/source is not recorded.", "Dimensions");
    } else if (itemId === "motor-cooling" && motor.coolingRequirements) {
      appendRecord(evidence, "catalog", motor.coolingRequirements, "legacy-unverified",
        "Frontend motor catalog; field-level provenance/source is not recorded.", "Cooling requirements");
    }
    return evidence;
  }

  if (itemId === "year-trim") {
    const evidence = emptyEvidence();
    if (vehicle) {
      const value = [vehicle.year, vehicle.make, vehicle.model, vehicle.trim].filter(Boolean).join(" ");
      appendRecord(evidence, "catalog", value,
        vehicle.identityProvenance?.provenanceStatus ?? "legacy-unverified",
        "Canonical vehicle catalog; identity provenance applies.", "Vehicle identity");
    }
    return evidence;
  }

  return null;
};
