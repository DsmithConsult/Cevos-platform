export const CONVERSION_COST_TARGET_USD = 15000;

export const VEHICLE_CLASSES = [
  { id: "compact", label: "Compact / small passenger car" },
  { id: "sedan", label: "Midsize / large passenger car" },
  { id: "crossover-suv", label: "Crossover / SUV" },
  { id: "truck-van", label: "Truck / van" },
  { id: "custom", label: "Custom / other" },
];

export const COST_CATEGORIES = [
  { id: "batteryPack", label: "Battery pack" },
  { id: "batteryManagementSystem", label: "Battery management system" },
  { id: "motor", label: "Motor" },
  { id: "inverter", label: "Inverter" },
  { id: "drivetrain", label: "Drivetrain components" },
  { id: "mountingEnclosure", label: "Mounting and enclosure" },
  { id: "thermalManagement", label: "Thermal management" },
  { id: "highVoltageWiring", label: "High-voltage wiring" },
  { id: "lowVoltageElectronics", label: "Low-voltage electronics" },
  { id: "vehicleControlIntegration", label: "Vehicle control integration", laborProfile: "controlIntegrationHours" },
  { id: "fabrication", label: "Fabrication" },
  { id: "installationLabor", label: "Installation labor", laborProfile: "installationHours" },
  { id: "testingValidation", label: "Testing and validation" },
  { id: "shipping", label: "Shipping" },
  { id: "warrantyReserve", label: "Warranty reserve" },
  { id: "otherConsumables", label: "Other parts and consumables" },
];

const SCENARIOS = ["low", "expected", "high"];
const LABOR_CATEGORIES = COST_CATEGORIES.filter((category) => category.laborProfile);

const emptyCostLine = () => ({
  low: null,
  expected: null,
  high: null,
  pricingStatus: "estimate",
  supplierName: "",
  quoteReference: "",
  quotedAt: "",
  sourceUrl: "",
  notes: "",
  origin: "unset",
});

const emptyHours = () => ({ low: null, expected: null, high: null });
const emptyClassProfile = () => ({
  installationHours: emptyHours(),
  controlIntegrationHours: emptyHours(),
});

export const createDefaultConversionCostInputs = (battery, motor) => {
  const lineItems = Object.fromEntries(COST_CATEGORIES.map(({ id }) => [id, emptyCostLine()]));
  const packPrice = battery?.costs && Object.hasOwn(battery.costs, "completePackPrice")
    ? battery.costs.completePackPrice
    : battery?.cost ?? null;
  const motorPrice = motor?.cost ?? null;
  if (Number.isFinite(packPrice)) {
    lineItems.batteryPack = { ...lineItems.batteryPack, expected: packPrice, origin: "catalog" };
  }
  if (Number.isFinite(motorPrice)) {
    lineItems.motor = { ...lineItems.motor, expected: motorPrice, origin: "catalog" };
  }
  return {
    vehicleClass: "custom",
    laborRates: emptyHours(),
    classProfiles: Object.fromEntries(VEHICLE_CLASSES.map(({ id }) => [id, emptyClassProfile()])),
    lineItems,
  };
};

export const mergeConversionCostInputs = (battery, motor, savedInputs) => {
  const defaults = createDefaultConversionCostInputs(battery, motor);
  if (!savedInputs || typeof savedInputs !== "object") return defaults;
  const classProfiles = Object.fromEntries(VEHICLE_CLASSES.map(({ id }) => {
    const savedProfile = savedInputs.classProfiles?.[id] || {};
    return [id, {
      installationHours: { ...defaults.classProfiles[id].installationHours, ...savedProfile.installationHours },
      controlIntegrationHours: { ...defaults.classProfiles[id].controlIntegrationHours, ...savedProfile.controlIntegrationHours },
    }];
  }));
  return {
    ...defaults,
    ...savedInputs,
    laborRates: { ...defaults.laborRates, ...savedInputs.laborRates },
    classProfiles,
    lineItems: {
      ...defaults.lineItems,
      ...savedInputs.lineItems,
    },
  };
};

export const inferVehicleClass = (vehicle) => {
  const type = String(vehicle?.bodyStyle || vehicle?.vehicleType || vehicle?.vehicleClass || "").toLowerCase();
  if (type.includes("truck") || type.includes("van")) return "truck-van";
  if (type.includes("suv") || type.includes("crossover")) return "crossover-suv";
  if (type.includes("compact") || type.includes("hatchback")) return "compact";
  if (type.includes("sedan") || type.includes("coupe") || type.includes("passenger")) return "sedan";
  return "custom";
};

const updatePath = (object, path, value) => {
  const keys = path.split(".");
  const result = structuredClone(object);
  let target = result;
  for (const key of keys.slice(0, -1)) target = target[key];
  target[keys.at(-1)] = value;
  return result;
};

export const updateConversionCostInput = (inputs, path, value) => {
  const updated = updatePath(inputs, path, value);
  const lineMatch = path.match(/^lineItems\.([^.]+)\.(.+)$/);
  if (lineMatch) {
    const [, categoryId, field] = lineMatch;
    if (["low", "expected", "high"].includes(field)) {
      updated.lineItems[categoryId].origin = "user";
    }
  }
  return updated;
};

export const updateCatalogCostLine = (inputs, categoryId, amount) => {
  const line = inputs.lineItems[categoryId];
  if (!line || line.origin !== "catalog") return inputs;
  const updated = structuredClone(inputs);
  updated.lineItems[categoryId].expected = Number.isFinite(amount) ? amount : null;
  updated.lineItems[categoryId].origin = Number.isFinite(amount) ? "catalog" : "unset";
  return updated;
};

export const resetSelectedComponentCostLine = (inputs, categoryId, battery, motor) => {
  const defaults = createDefaultConversionCostInputs(battery, motor);
  if (!inputs.lineItems?.[categoryId]) return inputs;
  return {
    ...structuredClone(inputs),
    lineItems: {
      ...inputs.lineItems,
      [categoryId]: defaults.lineItems[categoryId],
    },
  };
};

const validateScenarioValues = (line, label, errors) => {
  for (const scenario of SCENARIOS) {
    const value = line[scenario];
    if (value !== null && (!Number.isFinite(value) || value < 0)) {
      errors.push(`${label} ${scenario} cost must be a non-negative number or unknown.`);
    }
  }
  if (line.low !== null && line.expected !== null && line.low > line.expected) {
    errors.push(`${label} low cost cannot exceed expected cost.`);
  }
  if (line.expected !== null && line.high !== null && line.expected > line.high) {
    errors.push(`${label} expected cost cannot exceed high cost.`);
  }
};

const validateQuote = (line, label, errors) => {
  if (line.pricingStatus !== "supplier-quote") return;
  if (!line.supplierName?.trim()) errors.push(`${label} supplier quote requires a supplier name.`);
  if (!line.quoteReference?.trim()) errors.push(`${label} supplier quote requires a quote reference.`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(line.quotedAt || "")
      || Number.isNaN(Date.parse(`${line.quotedAt}T00:00:00Z`))
      || new Date(`${line.quotedAt}T00:00:00Z`).toISOString().slice(0, 10) !== line.quotedAt) {
    errors.push(`${label} supplier quote requires a valid quote date.`);
  }
  try {
    const url = new URL(line.sourceUrl);
    if (url.protocol !== "https:" || !url.hostname) {
      errors.push(`${label} supplier quote source URL must use HTTPS.`);
    }
  } catch {
    errors.push(`${label} supplier quote requires a valid HTTPS source URL.`);
  }
  if (!Number.isFinite(line.expected) || line.expected < 0) {
    errors.push(`${label} supplier quote requires a non-negative expected quoted amount.`);
  }
};

const getLaborRows = (inputs, scenario, errors) => {
  const classProfile = inputs.classProfiles?.[inputs.vehicleClass];
  const rate = inputs.laborRates?.[scenario];
  const rows = [];
  for (const category of LABOR_CATEGORIES) {
    const hoursPath = category.id === "installationLabor" ? "installationHours" : "controlIntegrationHours";
    const hours = classProfile?.[hoursPath]?.[scenario];
    if (hours !== null && hours !== undefined && (!Number.isFinite(hours) || hours < 0)) {
      errors.push(`${category.label} ${scenario} hours must be a non-negative number or unknown.`);
    }
    if (rate !== null && rate !== undefined && (!Number.isFinite(rate) || rate < 0)) {
      errors.push(`${scenario} labor rate must be a non-negative number or unknown.`);
    }
    rows.push({
      id: category.id,
      label: category.label,
      cost: Number.isFinite(hours) && hours >= 0 && Number.isFinite(rate) && rate >= 0
        ? hours * rate
        : null,
    });
  }
  return rows;
};

export const calculateConversionCostScenarios = (inputs, { usableCapacityKWh } = {}) => {
  const errors = [];
  const scenarioResults = {};
  const expectedRows = [];
  const missing = new Set();

  for (const category of COST_CATEGORIES) {
    if (category.laborProfile) continue;
    const line = inputs.lineItems?.[category.id];
    if (!line) {
      errors.push(`${category.label} cost line is missing.`);
      continue;
    }
    validateScenarioValues(line, category.label, errors);
    if (!["estimate", "supplier-quote"].includes(line.pricingStatus)) {
      errors.push(`${category.label} pricing basis must be an estimate or a supplier quote.`);
    }
    validateQuote(line, category.label, errors);
    if (Number.isFinite(line.expected) && line.expected >= 0) {
      expectedRows.push({
        id: category.id,
        label: category.label,
        cost: line.expected,
        pricingStatus: line.pricingStatus,
        supplierName: line.supplierName,
        origin: line.origin,
      });
    }
  }

  for (const scenario of SCENARIOS) {
    const lineItems = COST_CATEGORIES.filter((category) => !category.laborProfile).map((category) => {
      const line = inputs.lineItems?.[category.id];
      const cost = line?.[scenario];
      if (!Number.isFinite(cost)) missing.add(`${category.label} (${scenario})`);
      return {
        id: category.id,
        label: category.label,
        cost: Number.isFinite(cost) ? cost : null,
        pricingStatus: line?.pricingStatus ?? "estimate",
        supplierName: line?.supplierName ?? "",
      };
    });
    const laborErrors = [];
    lineItems.push(...getLaborRows(inputs, scenario, laborErrors));
    laborErrors.forEach((error) => errors.push(error));
    lineItems.forEach((line) => {
      if (line.cost === null) missing.add(`${line.label} (${scenario})`);
    });
    const knownSubtotal = lineItems.reduce((sum, line) => sum + (line.cost ?? 0), 0);
    const complete = lineItems.every((line) => Number.isFinite(line.cost));
    scenarioResults[scenario] = {
      complete,
      total: complete ? knownSubtotal : null,
      knownSubtotal,
      lineItems,
      costPerUsableKWh: complete && Number.isFinite(usableCapacityKWh) && usableCapacityKWh > 0
        ? knownSubtotal / usableCapacityKWh
        : null,
    };
  }

  const expected = scenarioResults.expected;
  const largestCostDrivers = [...expectedRows,
    ...expected.lineItems.filter((line) => LABOR_CATEGORIES.some((category) => category.id === line.id)
      && Number.isFinite(line.cost)),
  ].sort((a, b) => b.cost - a.cost).slice(0, 5);
  const targetComparison = expected.complete && errors.length === 0
    ? {
      complete: true,
      targetUsd: CONVERSION_COST_TARGET_USD,
      differenceUsd: expected.total - CONVERSION_COST_TARGET_USD,
      underTarget: expected.total <= CONVERSION_COST_TARGET_USD,
    }
    : {
      complete: false,
      targetUsd: CONVERSION_COST_TARGET_USD,
      differenceUsd: null,
      underTarget: null,
    };

  if (errors.length > 0) {
    for (const result of Object.values(scenarioResults)) {
      result.costPerUsableKWh = null;
    }
  }

  return {
    status: errors.length ? "invalid" : Object.values(scenarioResults).every((scenario) => scenario.complete)
      ? "complete"
      : "incomplete",
    errors: [...new Set(errors)],
    missing: [...missing],
    scenarios: scenarioResults,
    largestCostDrivers,
    targetComparison,
    quoteDisclaimer: "Supplier quote status and supporting information are user-entered and not independently verified.",
  };
};

export const mapBomLinesToCostCategories = (bomLines = []) => {
  const totals = {};
  for (const line of Array.isArray(bomLines) ? bomLines : []) {
    const qty = Number(line?.quantity);
    const unitCost = line?.unitCost == null || line?.unitCost === "" ? null : Number(line.unitCost);
    if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(unitCost) || unitCost < 0) continue;
    const ext = qty * unitCost;
    const label = `${line.category || ""} ${line.description || ""}`.toLowerCase();
    let target = "otherConsumables";
    if (/\bbattery\b|\bpack\b|\bmodule\b/.test(label) && !/bms|management/.test(label)) target = "batteryPack";
    else if (/\bbms\b|battery management/.test(label)) target = "batteryManagementSystem";
    else if (/\bmotor\b/.test(label)) target = "motor";
    else if (/\binverter\b/.test(label)) target = "inverter";
    else if (/\bdrivetrain\b|\btransmission\b|\bgearbox\b|\baxle\b|\badapter\b/.test(label)) target = "drivetrain";
    else if (/\bmount|\benclosure\b|\bcradle\b|\bbracket\b/.test(label)) target = "mountingEnclosure";
    else if (/\bcooling\b|\bthermal\b|\bradiator\b|\bpump\b/.test(label)) target = "thermalManagement";
    else if (/\bhv\b|high-voltage|charging|charger|safety|contactor|disconnect|fuse/.test(label)) target = "highVoltageWiring";
    else if (/\blv\b|low-voltage|dc\/dc|dcdc|instrument|gauge/.test(label)) target = "lowVoltageElectronics";
    else if (/\bcontrol\b|\bcan\b|\bvcu\b|integration/.test(label)) target = "vehicleControlIntegration";
    else if (/\bfabricat/.test(label)) target = "fabrication";
    else if (/\blabor\b|\binstall/.test(label)) target = "installationLabor";
    else if (/\btest|\bvalidat/.test(label)) target = "testingValidation";
    else if (/\bship|\bfreight\b/.test(label)) target = "shipping";
    totals[target] = Number(((totals[target] || 0) + ext).toFixed(2));
  }
  return totals;
};
