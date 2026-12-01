export const EVIDENCE_STATUSES = [
  { id: "unknown", label: "Unknown", credit: 0 },
  { id: "legacy-unverified", label: "Legacy-Unverified", credit: 0.25 },
  { id: "user-provided", label: "User-Provided", credit: 0.5 },
  { id: "verified", label: "Verified", credit: 1 },
];

export const COMPLETION_CATEGORIES = [
  { id: "vehicle-documentation", label: "Vehicle Documentation", items: [
    ["vin-build", "VIN/build identification"], ["year-trim", "Year/trim confirmation"],
    ["vehicle-documents", "Vehicle documentation"],
  ] },
  { id: "vehicle-ratings", label: "Vehicle Ratings", items: [
    ["gvwr", "GVWR"], ["front-gawr", "Front GAWR"], ["rear-gawr", "Rear GAWR"],
  ] },
  { id: "vehicle-measurements", label: "Vehicle Measurements", items: [
    ["curb-weight", "Curb weight"], ["wheelbase", "Wheelbase"], ["axle-measurements", "Axle measurements"],
  ] },
  { id: "packaging", label: "Packaging Data", items: [
    ["battery-envelope", "Battery envelope dimensions"], ["clearances", "Clearances"],
    ["mounting-geometry", "Mounting geometry"],
  ] },
  { id: "battery", label: "Battery Specifications", items: [
    ["battery-capacity", "Capacity"], ["battery-usable-capacity", "Usable capacity"],
    ["battery-dimensions", "Dimensions"], ["battery-weight", "Weight"],
    ["battery-voltage", "Voltage"], ["battery-supplier", "Supplier"],
    ["battery-thermal", "Thermal requirements"],
  ] },
  { id: "motor", label: "Motor Specifications", items: [
    ["motor-power", "Power"], ["motor-torque", "Torque"], ["motor-weight", "Weight"],
    ["motor-dimensions", "Dimensions"], ["motor-cooling", "Cooling requirements"],
  ] },
  { id: "inverter", label: "Inverter Specifications", items: [
    ["inverter-ratings", "Ratings"], ["inverter-weight", "Weight"],
    ["inverter-interfaces", "Interfaces"], ["inverter-cooling", "Cooling requirements"],
  ] },
  { id: "weight-balance", label: "Weight Balance Inputs", items: [
    ["removed-drivetrain", "Removed drivetrain"], ["battery-location", "Battery location"],
    ["motor-location", "Motor location"], ["component-weights", "Component weights"],
  ] },
  { id: "range", label: "Range Inputs", items: [
    ["range-usable-capacity", "Usable capacity"], ["energy-consumption", "Energy consumption"],
    ["range-source", "Range evidence source"],
  ] },
  { id: "cost", label: "Cost Inputs", items: [
    ["supplier-quotes", "Supplier quotes"], ["labor-assumptions", "Labor assumptions"],
    ["component-costs", "Component costs"],
  ] },
  { id: "reviews", label: "Engineering Reviews", review: true, items: [
    ["structural-review", "Structural"], ["electrical-review", "Electrical"],
    ["thermal-review", "Thermal"], ["network-review", "Network integration"],
  ] },
];

const statusCredits = Object.fromEntries(EVIDENCE_STATUSES.map(({ id, credit }) => [id, credit]));
const isQualifying = (status) => status === "user-provided" || status === "verified";

export const getCompletionContextKey = (vehicle, battery, motor) => {
  const vehicleId = vehicle?.canonicalId ?? vehicle?.id;
  if (vehicleId == null || battery?.id == null || motor?.id == null) return null;
  return JSON.stringify([String(vehicleId), String(battery.id), String(motor.id)]);
};

export const calculateEngineeringCompletion = (entries = {}) => {
  const categories = COMPLETION_CATEGORIES.map((category) => {
    const counts = Object.fromEntries(EVIDENCE_STATUSES.map(({ id }) => [id, 0]));
    const invalidItems = [];
    const items = category.items.map(([id, label]) => {
      const entry = entries?.[id];
      const valid = !entry || Object.hasOwn(statusCredits, entry.status);
      if (!valid) invalidItems.push(label);
      const status = valid && entry ? entry.status : "unknown";
      counts[status] += 1;
      const guidance = COMPLETION_GUIDANCE[id];
      if (!guidance) throw new Error(`Missing engineering completion guidance for ${id}`);
      return { id, label, status, notes: typeof entry?.notes === "string" ? entry.notes : "", ...guidance };
    });
    const score = EVIDENCE_STATUSES.reduce((sum, { id, credit }) => sum + counts[id] * credit, 0);
    return {
      ...category, items, counts, invalidItems, score,
      total: items.length,
      percentage: Math.round(score / items.length * 100),
      complete: items.every(({ status }) => isQualifying(status)),
    };
  });
  const total = categories.reduce((sum, category) => sum + category.total, 0);
  const score = categories.reduce((sum, category) => sum + category.score, 0);
  const missingPlanning = categories.filter((category) => !category.review && !category.complete);
  const missingReviews = categories.filter((category) => category.review && !category.complete);
  const missingTierA = categories.filter((category) => !category.review)
    .flatMap((category) => category.items.filter((item) => item.tier === "A" && !isQualifying(item.status)));
  const readiness = missingTierA.length ? "RED" : missingPlanning.length ? "PLANNING"
    : missingReviews.length ? "YELLOW" : "GREEN";
  const rationale = readiness === "RED"
    ? `${missingTierA.length} Tier A planning item(s) are Unknown or Legacy-Unverified.`
    : readiness === "PLANNING"
      ? `Tier A planning items are User-Provided or Verified; other planning evidence is missing or unverified in: ${missingPlanning.map((category) => category.label).join(", ")}.`
    : readiness === "YELLOW"
      ? "All planning items are user-provided or verified; one or more engineering review items are not."
      : "All planning and engineering review items are user-provided or verified.";
  const tierOrder = { A: 0, B: 1, C: 2 };
  const missingItems = categories.flatMap((category) => category.items
    .filter((item) => !isQualifying(item.status))
    .map((item) => ({
      ...item,
      categoryId: category.id,
      categoryLabel: category.label,
      gain: (statusCredits["user-provided"] - statusCredits[item.status]) / total * 100,
    })));
  missingItems.sort((a, b) => tierOrder[a.tier] - tierOrder[b.tier] || b.gain - a.gain);
  return {
    categories, total, percentage: Math.round(score / total * 100), readiness, rationale,
    missingItems, topActions: missingItems.slice(0, 3),
  };
};
import { COMPLETION_GUIDANCE } from "./engineeringCompletionGuidance.js";
