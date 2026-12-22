const FIELD_LABELS = {
  vehicleWeightLb: "Vehicle curb weight",
  frontAxleWeightLb: "Front axle scale weight",
  wheelbaseIn: "Wheelbase",
  removedDrivetrainWeightLb: "Removed drivetrain weight",
  removedDrivetrainPositionIn: "Removed drivetrain position",
  batteryWeightLb: "Battery weight",
  batteryPositionIn: "Battery position",
  motorWeightLb: "Motor weight",
  motorPositionIn: "Motor position",
};

const AXLE_RATING_FIELDS = {
  frontAxleRatingLb: "Front axle rating",
  rearAxleRatingLb: "Rear axle rating",
  grossVehicleWeightRatingLb: "Gross vehicle weight rating",
};

const OPTIONAL_PAYLOAD_FIELDS = {
  occupantsCargoWeightLb: "Occupants and cargo weight",
  occupantsCargoPositionIn: "Occupants and cargo position",
};

const parseNumber = (value) => {
  if (value === "" || value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

export const getCadPlacementOffsets = (inputs) => Object.fromEntries(
  ["battery", "motor"].map((part) => [part, Object.fromEntries(
    ["xMm", "yMm", "zMm"].map((axis) => [axis, parseNumber(inputs?.cadPlacementOffsets?.[part]?.[axis]) ?? 0])
  )])
);

export const updateCadPlacementOffset = (inputs, part, axis, value) => {
  if (!["battery", "motor"].includes(part) || !["x", "y", "z"].includes(axis)) return inputs;
  const nextValue = parseNumber(value);
  if (nextValue === null) return inputs;
  const offsets = getCadPlacementOffsets(inputs);
  const axisKey = `${axis}Mm`;
  const previousValue = offsets[part][axisKey];
  const positionKey = `${part}PositionIn`;
  const position = parseNumber(inputs?.[positionKey]);
  offsets[part][axisKey] = nextValue;
  return {
    ...inputs,
    cadPlacementOffsets: offsets,
    ...(axis === "x" && position !== null
      ? { [positionKey]: position - (nextValue - previousValue) / 25.4 }
      : {}),
  };
};

export const getWeightBalanceEstimate = (inputs) => {
  const values = Object.fromEntries(
    Object.keys(FIELD_LABELS).map((field) => [field, parseNumber(inputs?.[field])])
  );
  const axleRatings = Object.fromEntries(
    Object.keys(AXLE_RATING_FIELDS).map((field) => [field, parseNumber(inputs?.[field])])
  );
  const optionalPayload = Object.fromEntries(
    Object.keys(OPTIONAL_PAYLOAD_FIELDS).map((field) => [field, parseNumber(inputs?.[field])])
  );
  const missing = Object.entries(FIELD_LABELS)
    .filter(([field]) => values[field] === null
      && !(field === "removedDrivetrainPositionIn" && values.removedDrivetrainWeightLb === 0))
    .map(([, label]) => label);

  const errors = [];
  const hasPayloadWeight = inputs?.occupantsCargoWeightLb !== ""
    && inputs?.occupantsCargoWeightLb !== null
    && inputs?.occupantsCargoWeightLb !== undefined;
  const hasPayloadPosition = inputs?.occupantsCargoPositionIn !== ""
    && inputs?.occupantsCargoPositionIn !== null
    && inputs?.occupantsCargoPositionIn !== undefined;
  if (hasPayloadWeight && optionalPayload.occupantsCargoWeightLb === null) {
    errors.push("Occupants and cargo weight must be a non-negative number when provided.");
  } else if (optionalPayload.occupantsCargoWeightLb < 0) {
    errors.push("Occupants and cargo weight cannot be negative.");
  }
  if (hasPayloadPosition && optionalPayload.occupantsCargoPositionIn === null) {
    errors.push("Occupants and cargo position must be a number when provided.");
  }
  if (optionalPayload.occupantsCargoWeightLb > 0 && !hasPayloadPosition) {
    missing.push(OPTIONAL_PAYLOAD_FIELDS.occupantsCargoPositionIn);
  }
  if (optionalPayload.occupantsCargoWeightLb === null && hasPayloadPosition) {
    errors.push("Enter occupants and cargo weight when a position is provided.");
  }
  if (optionalPayload.occupantsCargoWeightLb > 0
      && optionalPayload.occupantsCargoPositionIn !== null
      && (optionalPayload.occupantsCargoPositionIn < 0
        || optionalPayload.occupantsCargoPositionIn > values.wheelbaseIn)) {
    errors.push("Occupants and cargo position must be between 0 and the wheelbase.");
  }
  for (const [field, label] of Object.entries(AXLE_RATING_FIELDS)) {
    if (inputs?.[field] !== "" && inputs?.[field] !== null && inputs?.[field] !== undefined
        && (axleRatings[field] === null || axleRatings[field] <= 0)) {
      errors.push(`${label} must be a positive number when provided.`);
    }
  }
  if (values.vehicleWeightLb <= 0) errors.push("Vehicle curb weight must be greater than zero.");
  if (values.frontAxleWeightLb <= 0 || values.frontAxleWeightLb >= values.vehicleWeightLb) {
    errors.push("Front axle scale weight must be greater than zero and less than vehicle curb weight.");
  }
  if (values.wheelbaseIn <= 0) errors.push("Wheelbase must be greater than zero.");
  if (values.removedDrivetrainWeightLb < 0) errors.push("Removed drivetrain weight cannot be negative.");
  if (values.batteryWeightLb <= 0) errors.push("Battery weight must be greater than zero.");
  if (values.motorWeightLb <= 0) errors.push("Motor weight must be greater than zero.");

  for (const [field, label] of [
    ["batteryPositionIn", "Battery position"],
    ["motorPositionIn", "Motor position"],
  ]) {
    if (values[field] < 0 || values[field] > values.wheelbaseIn) {
      errors.push(`${label} must be between 0 and the wheelbase.`);
    }
  }
  if (values.removedDrivetrainWeightLb > 0
      && (values.removedDrivetrainPositionIn < 0 || values.removedDrivetrainPositionIn > values.wheelbaseIn)) {
    errors.push("Removed drivetrain position must be between 0 and the wheelbase.");
  }
  const additionalComponents = Array.isArray(inputs?.additionalComponents) ? inputs.additionalComponents : [];
  additionalComponents.forEach((component, index) => {
    const componentLabel = `Additional component ${index + 1}`;
    const name = String(component?.name || "").trim();
    const weightLb = parseNumber(component?.weightLb);
    const positionIn = parseNumber(component?.positionIn);

    if (!name) missing.push(`${componentLabel} name`);
    if (weightLb === null) missing.push(`${componentLabel} weight`);
    else if (weightLb <= 0) errors.push(`${componentLabel} weight must be greater than zero.`);
    if (positionIn === null) missing.push(`${componentLabel} position`);
    else if (positionIn < 0 || positionIn > values.wheelbaseIn) {
      errors.push(`${componentLabel} position must be between 0 and the wheelbase.`);
    }
    if (component?.direction !== "added" && component?.direction !== "removed") {
      errors.push(`${componentLabel} direction must be added or removed.`);
    }
  });
  if (missing.length) return { status: "incomplete", missing };
  if (errors.length) return { status: "invalid", errors };

  let frontAxleLoadLb = values.frontAxleWeightLb;
  let rearAxleLoadLb = values.vehicleWeightLb - values.frontAxleWeightLb;
  const applyLoad = (weightLb, positionIn) => {
    frontAxleLoadLb += weightLb * (values.wheelbaseIn - positionIn) / values.wheelbaseIn;
    rearAxleLoadLb += weightLb * positionIn / values.wheelbaseIn;
  };

  applyLoad(-values.removedDrivetrainWeightLb, values.removedDrivetrainPositionIn ?? 0);
  applyLoad(values.batteryWeightLb, values.batteryPositionIn);
  applyLoad(values.motorWeightLb, values.motorPositionIn);
  if (optionalPayload.occupantsCargoWeightLb > 0) {
    applyLoad(optionalPayload.occupantsCargoWeightLb, optionalPayload.occupantsCargoPositionIn);
  }
  additionalComponents.forEach((component) => {
    const sign = component.direction === "removed" ? -1 : 1;
    applyLoad(sign * Number(component.weightLb), Number(component.positionIn));
  });

  if (frontAxleLoadLb < 0 || rearAxleLoadLb < 0) {
    return { status: "invalid", errors: ["The inputs produce a negative estimated axle load; review the measurements."] };
  }

  const estimatedVehicleWeightLb = frontAxleLoadLb + rearAxleLoadLb;
  const assessRating = (loadLb, ratingLb) => ratingLb === null ? null : {
    ratingLb,
    loadPercent: loadLb / ratingLb * 100,
    differenceLb: ratingLb - loadLb,
    exceedsRating: loadLb > ratingLb,
  };
  return {
    status: "calculated",
    frontAxleLoadLb,
    rearAxleLoadLb,
    estimatedVehicleWeightLb,
    frontAxlePercent: frontAxleLoadLb / estimatedVehicleWeightLb * 100,
    rearAxlePercent: rearAxleLoadLb / estimatedVehicleWeightLb * 100,
    axleRatings: {
      front: assessRating(frontAxleLoadLb, axleRatings.frontAxleRatingLb),
      rear: assessRating(rearAxleLoadLb, axleRatings.rearAxleRatingLb),
    },
    grossVehicleWeightRating: assessRating(
      estimatedVehicleWeightLb,
      axleRatings.grossVehicleWeightRatingLb
    ),
  };
};

export const BATTERY_INSTALLATION_PRESETS = Object.freeze({
  "1-zone-underfloor": {
    id: "1-zone-underfloor",
    label: "1-Zone Underfloor Single Pack",
    enclosureLayout: "single-box",
    zones: [{ name: "Underfloor Pack", share: 1.0, wheelbaseRatio: 0.52 }],
  },
  "2-zone-tunnel-rear": {
    id: "2-zone-tunnel-rear",
    label: "2-Zone Tunnel + Rear Cargo Well",
    enclosureLayout: "split-multi-zone",
    zones: [
      { name: "Tunnel Spine Pack", share: 0.45, wheelbaseRatio: 0.50 },
      { name: "Rear Cargo Well Pack", share: 0.55, wheelbaseRatio: 0.88 },
    ],
  },
  "3-zone-front-tunnel-rear": {
    id: "3-zone-front-tunnel-rear",
    label: "3-Zone Front Cradle + Tunnel + Rear Well",
    enclosureLayout: "split-multi-zone",
    zones: [
      { name: "Front Bay Cradle Pack", share: 0.25, wheelbaseRatio: 0.14 },
      { name: "Center Tunnel Pack", share: 0.40, wheelbaseRatio: 0.52 },
      { name: "Rear Cargo Well Pack", share: 0.35, wheelbaseRatio: 0.88 },
    ],
  },
});

export const applyBatteryInstallationLayout = (inputs, presetId, totalBatteryWeightLb, wheelbaseIn) => {
  const preset = BATTERY_INSTALLATION_PRESETS[presetId];
  const weight = parseNumber(totalBatteryWeightLb);
  const wbIn = parseNumber(wheelbaseIn);
  if (!preset || weight === null || weight <= 0 || wbIn === null || wbIn <= 0) return inputs;
  const [primaryZone, ...secondaryZones] = preset.zones;
  const preservedComponents = (Array.isArray(inputs?.additionalComponents) ? inputs.additionalComponents : [])
    .filter((c) => !String(c?.name || "").toLowerCase().includes("pack"));
  const splitComponents = secondaryZones.map((zone) => ({
    name: zone.name,
    weightLb: Number((weight * zone.share).toFixed(1)),
    positionIn: Number((wbIn * zone.wheelbaseRatio).toFixed(1)),
    direction: "added",
  }));
  return {
    ...inputs,
    batteryInstallationPreset: preset.id,
    batteryWeightLb: Number((weight * primaryZone.share).toFixed(1)),
    batteryPositionIn: Number((wbIn * primaryZone.wheelbaseRatio).toFixed(1)),
    additionalComponents: [...preservedComponents, ...splitComponents],
  };
};

export const EMPTY_WEIGHT_BALANCE_INPUTS = Object.freeze({
  vehicleWeightLb: "",
  frontAxleWeightLb: "",
  frontAxleRatingLb: "",
  rearAxleRatingLb: "",
  grossVehicleWeightRatingLb: "",
  wheelbaseIn: "",
  removedDrivetrainWeightLb: "",
  removedDrivetrainPositionIn: "",
  batteryWeightLb: "",
  batteryWeightSourceUrl: "",
  batteryPositionIn: "",
  motorWeightLb: "",
  motorWeightSourceUrl: "",
  motorPositionIn: "",
  cadPlacementOffsets: Object.freeze({
    battery: Object.freeze({ xMm: 0, yMm: 0, zMm: 0 }),
    motor: Object.freeze({ xMm: 0, yMm: 0, zMm: 0 }),
  }),
  occupantsCargoWeightLb: "",
  occupantsCargoPositionIn: "",
  additionalComponents: [],
});
