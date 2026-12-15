import {
  COMPLETION_CATEGORIES,
  calculateEngineeringCompletion,
  getCompletionContextKey,
} from "./engineeringCompletion.js";
import {
  analyzeEvidenceGaps,
  getProjectEvidenceRecords,
  getRequirementTemplate,
  isQx60Vehicle,
} from "./engineeringTraceability.js";
import {
  evaluateReadiness,
  getProjectBlockers,
  QX60_CRITICAL_CONFLICTS,
} from "./conversionPackagePlanning.js";
import {
  calculateReadinessConfidence,
  type EvidenceVerificationStatus,
  type ReadinessBlocker,
  type ReadinessConfidenceAssessment,
  type ReadinessTask,
  type ScoredEvidenceRecord,
  type ScoredRequirement,
} from "./readinessConfidence.js";
import {
  PROJECT_HEALTH_CALIBRATION_STATUS,
  PROJECT_HEALTH_METHODOLOGY_VERSION,
} from "./projectHealthPolicy.js";

export type SystemHealthStatus = "healthy" | "warning" | "critical";
export type ProjectRiskLevel = "Low" | "Medium" | "High" | "Critical";
export { PROJECT_HEALTH_CALIBRATION_STATUS, PROJECT_HEALTH_METHODOLOGY_VERSION };

export const PROJECT_HEALTH_RISK_WEIGHTS = Object.freeze({
  blockerSeverity: 0.35,
  missingEvidence: 0.25,
  unsupportedRequirements: 0.2,
  incompleteDependencies: 0.2,
});

export const PROJECT_HEALTH_RISK_THRESHOLDS = Object.freeze({
  low: 25,
  medium: 50,
  high: 75,
});

export const SYSTEM_HEALTH_THRESHOLDS = Object.freeze({
  healthy: 80,
  warning: 50,
});

export const SYSTEM_HEALTH_WEIGHTS = Object.freeze({
  Battery: Object.freeze({ evidence: 5, checklist: 2, task: 2, bom: 1 }),
  Powertrain: Object.freeze({ evidence: 5, checklist: 2, task: 2, bom: 1 }),
  Cooling: Object.freeze({ checklist: 4, task: 3, bom: 3 }),
  "HV Safety": Object.freeze({ evidence: 5, checklist: 2, task: 1, bom: 2 }),
  Procurement: Object.freeze({ quotes: 5, suppliers: 3, approvedQuotes: 2 }),
  Installation: Object.freeze({ tasks: 6, bom: 4 }),
});

export const PROJECT_HEALTH_IMPACT_WEIGHTS: Readonly<Record<string, number>> = Object.freeze({
  Critical: 3,
  High: 2,
  Medium: 1,
  Low: 0.5,
});

export interface SystemHealth {
  name: "Battery" | "Powertrain" | "Cooling" | "HV Safety" | "Procurement" | "Installation";
  score: number;
  status: SystemHealthStatus;
  basis: string;
  drivers: SystemHealthDriver[];
}

export type ProjectHealthDestination = "evidence" | "tasks" | "bom" | "procurement" | "report";

export interface ProjectHealthReviewItem {
  id: string;
  kind: "Evidence" | "Requirement" | "Blocker" | "Task" | "Checklist" | "BOM" | "Supplier" | "Quote";
  title: string;
  status: string;
  detail: string;
  priority?: string;
  destination: ProjectHealthDestination;
  relatedId?: string;
}

export interface SystemHealthDriver {
  id: string;
  label: string;
  score: number;
  weightShare: number;
  contribution: number;
  records: ProjectHealthReviewItem[];
}

export interface ProjectHealthRiskExplanation {
  id: keyof ProjectHealth["riskFactors"];
  label: string;
  score: number;
  weight: number;
  records: ProjectHealthReviewItem[];
}

export interface ProjectHealth {
  methodologyVersion: string;
  calibrationStatus: string;
  readiness: number;
  confidence: number;
  coverage: number;
  risk: number;
  blockers: number;
  nextBestAction: string;
  systems: SystemHealth[];
  riskLevel: ProjectRiskLevel;
  confidenceAvailable: boolean;
  coverageAvailable: boolean;
  riskFactors: {
    blockerSeverity: number;
    missingEvidence: number;
    unsupportedRequirements: number;
    incompleteDependencies: number;
  };
  explainability: {
    riskFactors: ProjectHealthRiskExplanation[];
  };
}

export interface ProjectHealthTask extends ReadinessTask {
  categoryId?: string;
}

export interface ProjectHealthBomItem {
  id?: string;
  category?: string;
  item?: string;
  description?: string;
  partNumber?: string;
  supplier?: string;
  classification?: string;
  lineStatus?: string;
  sourcingStatus?: string;
  priority?: string;
  required?: boolean;
  evidenceId?: string;
  linkedTaskId?: string;
  quantity?: number;
  unit?: string;
  unitCost?: number | null;
}

export interface ProjectHealthSupplier {
  id: string;
  name?: string;
  onboardingStatus?: string;
}

export interface ProjectHealthQuote {
  id?: string;
  supplierId?: string;
  bomLineId?: string;
  linkedTaskId?: string;
  evidenceId?: string;
  quoteNumber?: string;
  revision?: string;
  status?: string;
  amount?: number | null;
  currency?: string;
  validUntil?: string;
}

export interface ProjectHealthEvidenceRecord {
  evidenceId?: string;
  requirementId: string;
  verificationStatus: EvidenceVerificationStatus;
  confidenceLevel: ScoredEvidenceRecord["confidenceLevel"];
  source?: {
    classification?: string | null;
    locator?: string | null;
    title?: string | null;
    issuer?: string | null;
    revision?: string | null;
  };
}

export interface ProjectHealthRequirement extends Omit<ScoredRequirement, "evidenceRecords"> {
  evidenceRecords?: ProjectHealthEvidenceRecord[];
  verificationNeededRecords?: ProjectHealthEvidenceRecord[];
  supersededRecords?: ProjectHealthEvidenceRecord[];
}

export interface ProjectHealthInput {
  assessment: ReadinessConfidenceAssessment;
  requirements: ProjectHealthRequirement[] | null;
  blockers: ReadinessBlocker[];
  tasks: ProjectHealthTask[];
  completionEntries: Record<string, { status?: string }>;
  bom: ProjectHealthBomItem[];
  bomLines: ProjectHealthBomItem[];
  suppliers: ProjectHealthSupplier[];
  quotes: ProjectHealthQuote[];
}

export interface ProjectHealthRevisionPoint {
  methodologyVersion: string;
  calibrationStatus: string;
  revision: number;
  revisionId: string | null;
  savedAt: string;
  readiness: number | null;
  confidence: number | null;
  coverage: number | null;
}

interface SnapshotComponent {
  id?: string | number;
  canonicalId?: string;
  name?: string;
  power?: number;
  torque?: number;
}

interface ProjectHealthSnapshot {
  name?: string;
  vehicleId?: string;
  vehicleConfiguration?: SnapshotComponent & { make?: string; model?: string; year?: number };
  batteryId?: string | number;
  batteryConfiguration?: SnapshotComponent;
  motorId?: string | number;
  motorConfiguration?: SnapshotComponent;
  buildReadinessStatus?: string;
  status?: string;
  engineeringCompletionRecords?: Record<string, Record<string, { status?: string }>>;
  engineeringTraceability?: { schemaVersion: number; records: unknown[] };
  conversionTasks?: ProjectHealthTask[];
  projectBom?: ProjectHealthBomItem[];
  projectBomLines?: ProjectHealthBomItem[];
  suppliers?: ProjectHealthSupplier[];
  quotes?: ProjectHealthQuote[];
  conflictDispositions?: Record<string, { status?: string; evidenceReference?: string }>;
  acceptanceItems?: Record<string, boolean>;
  compatibilityCalculation?: { hardConflicts?: string[] };
}

interface ProjectHealthConflict {
  id: string;
  label: string;
  priority?: string;
  impact?: string;
  reason?: string;
  requiredAction?: string;
}

interface ProjectHealthTraceability {
  requirements: ProjectHealthRequirement[];
  presentEvidence: ProjectHealthRequirement[];
}

interface ProjectHealthCompletion {
  percentage: number;
  missingItems: Array<{
    id: string;
    label: string;
    status: string;
    tier?: string;
    supports?: string;
    why?: string;
  }>;
}

interface ProjectHealthReadinessGate {
  currentStage: string;
  nextStage: string | null;
  blockingItems: ReadinessBlocker[];
}

const analyzeEvidenceGapsForHealth = analyzeEvidenceGaps as unknown as (
  template: unknown,
  records: unknown[],
) => ProjectHealthTraceability;
const getProjectEvidenceRecordsForHealth = getProjectEvidenceRecords as unknown as (
  project: unknown,
) => import("./readinessConfidence.js").ScoredEvidenceRecord[];
const evaluateReadinessForHealth = evaluateReadiness as unknown as (input: {
  currentStage?: string;
  vehicle: SnapshotComponent | null;
  battery: SnapshotComponent | null;
  motor: SnapshotComponent | null;
  tasks: ProjectHealthTask[];
  bom: ProjectHealthBomItem[];
  traceability: ProjectHealthTraceability | null;
  conflictDispositions: NonNullable<ProjectHealthSnapshot["conflictDispositions"]>;
  criticalConflicts: ProjectHealthConflict[];
  acceptanceItems?: Record<string, boolean>;
}) => ProjectHealthReadinessGate;
const getProjectBlockersForHealth = getProjectBlockers as unknown as (input: {
  readiness: ProjectHealthReadinessGate;
  tasks: ProjectHealthTask[];
  bom: ProjectHealthBomItem[];
  traceability: ProjectHealthTraceability | null;
  engineeringCompletion: ProjectHealthCompletion;
  conflicts: ProjectHealthConflict[];
}) => ReadinessBlocker[];

export interface ProjectHealthRevision {
  revision: number;
  revisionId?: string | null;
  savedAt?: string;
  snapshot?: ProjectHealthSnapshot;
}

const SYSTEMS: ProjectHealth["systems"][number]["name"][] = [
  "Battery",
  "Powertrain",
  "Cooling",
  "HV Safety",
  "Procurement",
  "Installation",
];

const CHECKLIST_CREDIT: Readonly<Record<string, number>> = Object.freeze({
  unknown: 0,
  "legacy-unverified": 25,
  "user-provided": 50,
  verified: 100,
});

const TASK_CREDIT: Readonly<Record<string, number>> = Object.freeze({
  "Complete": 100,
  "In Progress": 50,
  "Not Started": 0,
  "Blocked": 0,
});

const BOM_CREDIT: Readonly<Record<string, number>> = Object.freeze({
  Selected: 100,
  Received: 100,
  Ordered: 80,
  Estimated: 65,
  Quoted: 55,
  Pending: 25,
  "Not Started": 0,
  Missing: 0,
  Rejected: 0,
});

const roundScore = (value: number): number => Math.round(value * 10) / 10;
const clampPercent = (value: number): number => Math.max(0, Math.min(100, value));

const weightedMean = (values: Array<{ value: number; weight: number }>): number | null => {
  if (!values.length) return null;
  const totalWeight = values.reduce((sum, item) => sum + item.weight, 0);
  return totalWeight
    ? values.reduce((sum, item) => sum + item.value * item.weight, 0) / totalWeight
    : null;
};

const requirementScore = (requirements: ProjectHealthRequirement[]): number | null => {
  if (!requirements.length) return null;
  const values = requirements.map((requirement) => {
    const records = requirement.evidenceRecords ?? [];
    const activeRecords = records.filter((record) => (
      record.verificationStatus !== "Superseded" && Boolean(record.source?.locator?.trim())
    ));
    const score = activeRecords.length === 0
      ? 0
      : activeRecords.every((record) => record.verificationStatus === "Verified")
        ? 100
        : 60;
    return { value: score, weight: PROJECT_HEALTH_IMPACT_WEIGHTS[requirement.impact ?? "Medium"] };
  });
  return weightedMean(values);
};

const checklistScore = (
  entries: ProjectHealthInput["completionEntries"],
  ids: string[],
): number | null => {
  if (!ids.length) return null;
  return ids.reduce((sum, id) => sum + (CHECKLIST_CREDIT[entries[id]?.status ?? "unknown"] ?? 0), 0)
    / ids.length;
};

const checklistReviewItems = (
  entries: ProjectHealthInput["completionEntries"],
  ids: string[],
): ProjectHealthReviewItem[] => {
  const labels = new Map<string, string>(COMPLETION_CATEGORIES.flatMap((category) => (
    category.items.map(([id, label]) => [String(id), String(label)] as [string, string])
  )));
  return ids.map((id) => ({
    id: `checklist:${id}`,
    kind: "Checklist",
    title: labels.get(id) ?? id,
    status: entries[id]?.status ?? "Unknown",
    detail: `Engineering checklist item ${id}.`,
    destination: "evidence",
    relatedId: id,
  }));
};

const evidenceReviewItems = (requirements: ProjectHealthRequirement[]): ProjectHealthReviewItem[] => (
  requirements.flatMap((requirement): ProjectHealthReviewItem[] => {
    const records = [...(requirement.evidenceRecords ?? []), ...(requirement.verificationNeededRecords ?? []), ...(requirement.supersededRecords ?? [])];
    const uniqueRecords = [...new Map(records.map((record, index) => [
      record.evidenceId || `${requirement.requirementId}:${record.verificationStatus}:${index}`,
      record,
    ])).values()];
    if (!uniqueRecords.length) {
      return [{
        id: `requirement:${requirement.requirementId}`,
        kind: "Requirement" as const,
        title: requirement.label,
        status: requirement.status || "Missing Evidence",
        detail: `${requirement.impact ?? "Medium"}-impact ${requirement.system.toLowerCase()} requirement has no linked evidence record.`,
        priority: requirement.impact,
        destination: "evidence" as const,
        relatedId: requirement.requirementId,
      }];
    }
    return uniqueRecords.map((record, index) => ({
      id: `evidence:${record.evidenceId || `${requirement.requirementId}-${index}`}`,
      kind: "Evidence" as const,
      title: record.source?.title || requirement.label,
      status: record.verificationStatus,
      detail: [record.source?.classification, record.source?.locator, record.source?.revision]
        .filter(Boolean)
        .join(" · ") || "Source details not recorded",
      priority: requirement.impact,
      destination: "evidence" as const,
      relatedId: record.evidenceId || requirement.requirementId,
    }));
  })
);

const taskReviewItems = (
  tasks: ProjectHealthTask[],
  predicate: (task: ProjectHealthTask) => boolean,
): ProjectHealthReviewItem[] => {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  return tasks.filter((task) => task.required && predicate(task)).map((task) => {
    const dependency = task.dependency ? byId.get(task.dependency) : undefined;
    const dependencyText = task.dependency
      ? dependency ? `Depends on ${dependency.title} (${dependency.status}).` : "Dependency record is missing."
      : "No dependency recorded.";
    return {
      id: `task:${task.id}`,
      kind: "Task",
      title: task.title,
      status: task.status,
      detail: `${task.categoryId ?? "Project task"} · ${dependencyText}`,
      priority: task.priority,
      destination: "tasks",
      relatedId: task.id,
    };
  });
};

const supplierReviewItems = (suppliers: ProjectHealthSupplier[]): ProjectHealthReviewItem[] => suppliers.map((supplier) => ({
  id: `supplier:${supplier.id}`,
  kind: "Supplier",
  title: supplier.name || "Unnamed supplier",
  status: supplier.onboardingStatus || "Prospect",
  detail: "Supplier onboarding record",
  destination: "procurement",
  relatedId: supplier.id,
}));

const quoteReviewItems = (
  quotes: ProjectHealthQuote[],
  suppliers: ProjectHealthSupplier[],
  bomLines: ProjectHealthBomItem[],
): ProjectHealthReviewItem[] => quotes.map((quote, index) => {
  const supplier = suppliers.find((item) => item.id === quote.supplierId);
  const bomLine = bomLines.find((item) => item.id === quote.bomLineId);
  const amount = quote.amount == null ? "Amount not recorded" : `${quote.currency || "USD"} ${quote.amount.toLocaleString("en-US")}`;
  return {
    id: `quote:${quote.id || index}`,
    kind: "Quote",
    title: quote.quoteNumber || "Unnumbered quote",
    status: quote.status || "Draft",
    detail: [supplier?.name, bomLine?.description || bomLine?.category, amount, quote.validUntil && `Valid until ${quote.validUntil}`]
      .filter(Boolean)
      .join(" · "),
    destination: "procurement",
    relatedId: quote.id,
  };
});

const bomReviewItems = (
  items: ProjectHealthBomItem[],
  predicate: (item: ProjectHealthBomItem) => boolean,
  source: "Summary" | "Line item",
): ProjectHealthReviewItem[] => items
  .filter((item) => item.required !== false && predicate(item))
  .map((item, index) => ({
    id: `bom:${source.toLowerCase()}:${item.id ?? index}`,
    kind: "BOM",
    title: item.description || item.item || item.category || "Unnamed BOM item",
    status: item.lineStatus || item.classification || item.sourcingStatus || "Unknown",
    detail: [item.category, item.partNumber, item.supplier, item.evidenceId && `Evidence ${item.evidenceId}`, item.linkedTaskId && `Task ${item.linkedTaskId}`]
      .filter(Boolean)
      .join(" · ") || "BOM details not recorded",
    priority: item.priority,
    destination: "bom",
    relatedId: item.id,
  }));

const evidenceSystemItems = (requirements: ProjectHealthRequirement[], system: string) => (
  evidenceReviewItems(requirements.filter((requirement) => requirement.system === system))
);

const taskScore = (
  tasks: ProjectHealthTask[],
  predicate: (task: ProjectHealthTask) => boolean,
): number | null => {
  const matchingTasks = tasks.filter((task) => task.required && predicate(task));
  if (!matchingTasks.length) return null;
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const taskValue = (task: ProjectHealthTask, visiting = new Set<string>()): number => {
    if (task.status !== "Complete") return TASK_CREDIT[task.status] ?? 0;
    if (!task.dependency) return 100;
    if (visiting.has(task.id)) return 0;
    const dependency = byId.get(task.dependency);
    if (!dependency) return 0;
    return taskValue(dependency, new Set(visiting).add(task.id));
  };
  return matchingTasks.reduce((sum, task) => sum + taskValue(task), 0) / matchingTasks.length;
};

const bomScore = (
  items: ProjectHealthBomItem[],
  predicate: (item: ProjectHealthBomItem) => boolean,
  statusField: "classification" | "lineStatus" = "classification",
): number | null => {
  const matchingItems = items.filter((item) => item.required !== false && predicate(item));
  if (!matchingItems.length) return null;
  return matchingItems.reduce((sum, item) => sum + (BOM_CREDIT[item[statusField] ?? ""] ?? 0), 0)
    / matchingItems.length;
};

const isNameLike = (item: ProjectHealthBomItem, terms: string[]): boolean => {
  const text = `${item.id ?? ""} ${item.category ?? ""} ${item.item ?? ""}`.toLowerCase();
  return terms.some((term) => text.includes(term));
};

const systemStatus = (score: number, hasBasis: boolean): SystemHealth["status"] => {
  if (!hasBasis) return "warning";
  if (score >= SYSTEM_HEALTH_THRESHOLDS.healthy) return "healthy";
  if (score >= SYSTEM_HEALTH_THRESHOLDS.warning) return "warning";
  return "critical";
};

const makeSystemHealth = (
  name: SystemHealth["name"],
  parts: Array<{ label: string; score: number | null; weight: number; records?: ProjectHealthReviewItem[] }>,
): SystemHealth => {
  const available = parts.filter((part): part is { label: string; score: number; weight: number; records?: ProjectHealthReviewItem[] } => part.score != null);
  const score = weightedMean(available.map((part) => ({ value: part.score, weight: part.weight })));
  const hasBasis = score != null;
  const totalWeight = available.reduce((sum, part) => sum + part.weight, 0);
  return {
    name,
    score: roundScore(score ?? 0),
    status: systemStatus(score ?? 0, hasBasis),
    basis: hasBasis ? available.map((part) => part.label).join(" · ") : "No mapped project data yet",
    drivers: available.map((part) => ({
      id: `${name}:${part.label}`,
      label: part.label,
      score: roundScore(part.score),
      weightShare: roundScore(part.weight / totalWeight * 100),
      contribution: roundScore(part.score * part.weight / totalWeight),
      records: part.records ?? [],
    })),
  };
};

const calculateSystemHealth = (input: ProjectHealthInput): SystemHealth[] => {
  const requirements = input.requirements ?? [];
  const batteryRequirements = requirements.filter((item) => item.system === "Battery");
  const powertrainRequirements = requirements.filter((item) => ["Motor", "Inverter"].includes(item.system));
  const safetyRequirements = requirements.filter((item) => (
    item.requirementId === "vehicle-certification-label"
    || item.requirementId.includes("voltage")
    || item.requirementId.includes("current")
  ));
  const batteryChecklistIds = ["battery-capacity", "battery-usable-capacity", "battery-dimensions", "battery-weight", "battery-voltage", "battery-supplier", "battery-thermal"];
  const powertrainChecklistIds = ["motor-power", "motor-torque", "motor-weight", "motor-dimensions", "motor-cooling", "inverter-ratings", "inverter-weight", "inverter-interfaces", "inverter-cooling"];
  const coolingChecklistIds = ["battery-thermal", "motor-cooling", "inverter-cooling"];
  const safetyChecklistIds = ["electrical-review", "inverter-ratings", "battery-voltage"];
  const batteryBom = (item: ProjectHealthBomItem) => isNameLike(item, ["battery"]);
  const powertrainBom = (item: ProjectHealthBomItem) => isNameLike(item, ["motor", "inverter", "powertrain"]);
  const coolingBom = (item: ProjectHealthBomItem) => isNameLike(item, ["cooling", "thermal"]);
  const safetyBom = (item: ProjectHealthBomItem) => isNameLike(item, ["safety", "hv component", "fusing", "disconnect"]);
  const bomItems = [...input.bom, ...input.bomLines];
  const supplierItems = supplierReviewItems(input.suppliers);
  const quoteItems = quoteReviewItems(input.quotes, input.suppliers, input.bomLines);

  const suppliers = input.suppliers;
  const supplierScore = suppliers.length
    ? suppliers.filter((supplier) => supplier.onboardingStatus === "Approved").length / suppliers.length * 100
    : null;
  const requiredQuoteLines = input.bomLines.filter((line) => line.required !== false);
  const quotedLineIds = new Set(input.quotes.map((quote) => quote.bomLineId).filter(Boolean));
  const quoteCoverage = requiredQuoteLines.length
    ? requiredQuoteLines.filter((line) => line.id && quotedLineIds.has(line.id)).length / requiredQuoteLines.length * 100
    : null;
  const approvedQuotes = input.quotes.length
    ? input.quotes.filter((quote) => quote.status === "Approved").length / input.quotes.length * 100
    : null;

  const health: SystemHealth[] = [
    makeSystemHealth("Battery", [
      { label: "Battery evidence", score: requirementScore(batteryRequirements), weight: SYSTEM_HEALTH_WEIGHTS.Battery.evidence, records: evidenceSystemItems(requirements, "Battery") },
      { label: "Battery checklist", score: checklistScore(input.completionEntries, batteryChecklistIds), weight: SYSTEM_HEALTH_WEIGHTS.Battery.checklist, records: checklistReviewItems(input.completionEntries, batteryChecklistIds) },
      { label: "Battery task", score: taskScore(input.tasks, (task) => task.categoryId === "battery-selection"), weight: SYSTEM_HEALTH_WEIGHTS.Battery.task, records: taskReviewItems(input.tasks, (task) => task.categoryId === "battery-selection") },
      { label: "Battery BOM", score: bomScore(bomItems, batteryBom), weight: SYSTEM_HEALTH_WEIGHTS.Battery.bom, records: [...bomReviewItems(input.bom, batteryBom, "Summary"), ...bomReviewItems(input.bomLines, batteryBom, "Line item")] },
    ]),
    makeSystemHealth("Powertrain", [
      { label: "Motor/inverter evidence", score: requirementScore(powertrainRequirements), weight: SYSTEM_HEALTH_WEIGHTS.Powertrain.evidence, records: [...evidenceSystemItems(requirements, "Motor"), ...evidenceSystemItems(requirements, "Inverter")] },
      { label: "Powertrain checklist", score: checklistScore(input.completionEntries, powertrainChecklistIds), weight: SYSTEM_HEALTH_WEIGHTS.Powertrain.checklist, records: checklistReviewItems(input.completionEntries, powertrainChecklistIds) },
      { label: "Powertrain task", score: taskScore(input.tasks, (task) => task.categoryId === "powertrain-selection"), weight: SYSTEM_HEALTH_WEIGHTS.Powertrain.task, records: taskReviewItems(input.tasks, (task) => task.categoryId === "powertrain-selection") },
      { label: "Powertrain BOM", score: bomScore(bomItems, powertrainBom), weight: SYSTEM_HEALTH_WEIGHTS.Powertrain.bom, records: [...bomReviewItems(input.bom, powertrainBom, "Summary"), ...bomReviewItems(input.bomLines, powertrainBom, "Line item")] },
    ]),
    makeSystemHealth("Cooling", [
      { label: "Thermal checklist", score: checklistScore(input.completionEntries, coolingChecklistIds), weight: SYSTEM_HEALTH_WEIGHTS.Cooling.checklist, records: checklistReviewItems(input.completionEntries, coolingChecklistIds) },
      { label: "Cooling task", score: taskScore(input.tasks, (task) => /cooling|thermal/i.test(task.title)), weight: SYSTEM_HEALTH_WEIGHTS.Cooling.task, records: taskReviewItems(input.tasks, (task) => /cooling|thermal/i.test(task.title)) },
      { label: "Cooling BOM", score: bomScore(bomItems, coolingBom), weight: SYSTEM_HEALTH_WEIGHTS.Cooling.bom, records: [...bomReviewItems(input.bom, coolingBom, "Summary"), ...bomReviewItems(input.bomLines, coolingBom, "Line item")] },
    ]),
    makeSystemHealth("HV Safety", [
      { label: "Safety-related evidence", score: requirementScore(safetyRequirements), weight: SYSTEM_HEALTH_WEIGHTS["HV Safety"].evidence, records: evidenceReviewItems(safetyRequirements) },
      { label: "Electrical checklist", score: checklistScore(input.completionEntries, safetyChecklistIds), weight: SYSTEM_HEALTH_WEIGHTS["HV Safety"].checklist, records: checklistReviewItems(input.completionEntries, safetyChecklistIds) },
      { label: "Review/measurement tasks", score: taskScore(input.tasks, (task) => ["engineering-review", "measurements"].includes(task.categoryId ?? "")), weight: SYSTEM_HEALTH_WEIGHTS["HV Safety"].task, records: taskReviewItems(input.tasks, (task) => ["engineering-review", "measurements"].includes(task.categoryId ?? "")) },
      { label: "Safety BOM", score: bomScore(bomItems, safetyBom), weight: SYSTEM_HEALTH_WEIGHTS["HV Safety"].bom, records: [...bomReviewItems(input.bom, safetyBom, "Summary"), ...bomReviewItems(input.bomLines, safetyBom, "Line item")] },
    ]),
    makeSystemHealth("Procurement", [
      { label: "Required-line quote coverage", score: quoteCoverage, weight: SYSTEM_HEALTH_WEIGHTS.Procurement.quotes, records: quoteItems },
      { label: "Approved suppliers", score: supplierScore, weight: SYSTEM_HEALTH_WEIGHTS.Procurement.suppliers, records: supplierItems },
      { label: "Approved quotes", score: approvedQuotes, weight: SYSTEM_HEALTH_WEIGHTS.Procurement.approvedQuotes, records: quoteItems },
    ]),
    makeSystemHealth("Installation", [
      { label: "Build preparation tasks", score: taskScore(input.tasks, (task) => task.categoryId === "build-preparation"), weight: SYSTEM_HEALTH_WEIGHTS.Installation.tasks, records: taskReviewItems(input.tasks, (task) => task.categoryId === "build-preparation") },
      { label: "Installation BOM", score: bomScore(bomItems, (item) => !isNameLike(item, ["vehicle", "battery", "motor"]), "classification"), weight: SYSTEM_HEALTH_WEIGHTS.Installation.bom, records: [...bomReviewItems(input.bom, (item) => !isNameLike(item, ["vehicle", "battery", "motor"]), "Summary"), ...bomReviewItems(input.bomLines, (item) => !isNameLike(item, ["vehicle", "battery", "motor"]), "Line item")] },
    ]),
  ];
  return SYSTEMS.map((name) => health.find((system) => system.name === name)!);
};

const calculateRisk = (
  assessment: ReadinessConfidenceAssessment,
  requirements: ProjectHealthRequirement[] | null,
) => {
  const requirementCount = requirements?.length ?? 0;
  const missingRequirements = requirements?.filter((requirement) => (
    (requirement.evidenceRecords?.length ?? 0) === 0
    && (requirement.verificationNeededRecords?.length ?? 0) === 0
    && (requirement.supersededRecords?.length ?? 0) === 0
  )) ?? [];
  const unsupportedRequirements = requirements?.filter((requirement) => {
    const active = (requirement.evidenceRecords ?? []).filter((record) => (
      record.verificationStatus !== "Superseded" && Boolean(record.source?.locator?.trim())
    ));
    return active.length === 0
      ? (requirement.verificationNeededRecords?.length ?? 0) > 0
        || (requirement.supersededRecords?.length ?? 0) > 0
      : active.some((record) => record.verificationStatus !== "Verified");
  }) ?? [];

  const riskFactors = {
    blockerSeverity: clampPercent(assessment.blockerPenalty / 20 * 100),
    missingEvidence: requirementCount
      ? missingRequirements.length / requirementCount * 100
      : 0,
    unsupportedRequirements: requirementCount
      ? unsupportedRequirements.length / requirementCount * 100
      : 0,
    incompleteDependencies: assessment.dependencyCompletion == null
      ? 0
      : 100 - assessment.dependencyCompletion,
  };
  const risk = roundScore(
    riskFactors.blockerSeverity * PROJECT_HEALTH_RISK_WEIGHTS.blockerSeverity
    + riskFactors.missingEvidence * PROJECT_HEALTH_RISK_WEIGHTS.missingEvidence
    + riskFactors.unsupportedRequirements * PROJECT_HEALTH_RISK_WEIGHTS.unsupportedRequirements
    + riskFactors.incompleteDependencies * PROJECT_HEALTH_RISK_WEIGHTS.incompleteDependencies,
  );
  const riskLevel: ProjectRiskLevel = risk < PROJECT_HEALTH_RISK_THRESHOLDS.low
    ? "Low"
    : risk < PROJECT_HEALTH_RISK_THRESHOLDS.medium
      ? "Medium"
      : risk < PROJECT_HEALTH_RISK_THRESHOLDS.high
        ? "High"
        : "Critical";
  return { risk, riskLevel, riskFactors };
};

const createRiskExplanations = (
  input: ProjectHealthInput,
  riskFactors: ProjectHealth["riskFactors"],
): ProjectHealthRiskExplanation[] => {
  const requirements = input.requirements ?? [];
  const evidenceItems = evidenceReviewItems(requirements);
  const missingIds = new Set(requirements.filter((requirement) => (
    (requirement.evidenceRecords?.length ?? 0) === 0
    && (requirement.verificationNeededRecords?.length ?? 0) === 0
    && (requirement.supersededRecords?.length ?? 0) === 0
  )).map((requirement) => requirement.requirementId));
  const unsupportedIds = new Set(requirements.filter((requirement) => {
    const active = (requirement.evidenceRecords ?? []).filter((record) => (
      record.verificationStatus !== "Superseded" && Boolean(record.source?.locator?.trim())
    ));
    return active.length === 0
      ? (requirement.verificationNeededRecords?.length ?? 0) > 0
        || (requirement.supersededRecords?.length ?? 0) > 0
      : active.some((record) => record.verificationStatus !== "Verified");
  }).map((requirement) => requirement.requirementId));
  const taskById = new Map(input.tasks.map((task) => [task.id, task]));
  const incompleteDependencyItems = taskReviewItems(input.tasks, (task) => (
    task.status !== "Complete"
    || Boolean(task.dependency && taskById.get(task.dependency)?.status !== "Complete")
  ));
  const blockerItems = input.blockers.map((blocker) => ({
    id: `blocker:${blocker.id}`,
    kind: "Blocker" as const,
    title: blocker.title,
    status: blocker.priority || "Open",
    detail: [blocker.reason, blocker.requiredAction].filter(Boolean).join(" Required action: "),
    priority: blocker.priority,
    destination: blocker.source === "Tasks"
      ? "tasks" as const
      : blocker.source === "BOM"
        ? "bom" as const
        : blocker.source === "Traceability"
          ? "evidence" as const
          : blocker.source === "Procurement"
            ? "procurement" as const
            : "report" as const,
    relatedId: blocker.id,
  }));

  return [
    {
      id: "blockerSeverity",
      label: "Open blocker severity",
      score: riskFactors.blockerSeverity,
      weight: PROJECT_HEALTH_RISK_WEIGHTS.blockerSeverity * 100,
      records: blockerItems,
    },
    {
      id: "missingEvidence",
      label: "Missing evidence",
      score: riskFactors.missingEvidence,
      weight: PROJECT_HEALTH_RISK_WEIGHTS.missingEvidence * 100,
      records: evidenceItems.filter((item) => item.kind === "Requirement" && missingIds.has(item.relatedId ?? "")),
    },
    {
      id: "unsupportedRequirements",
      label: "Unsupported requirements",
      score: riskFactors.unsupportedRequirements,
      weight: PROJECT_HEALTH_RISK_WEIGHTS.unsupportedRequirements * 100,
      records: evidenceItems.filter((item) => unsupportedIds.has(item.relatedId ?? "")
        || (item.kind === "Evidence" && item.status !== "Verified")),
    },
    {
      id: "incompleteDependencies",
      label: "Incomplete tasks or dependencies",
      score: riskFactors.incompleteDependencies,
      weight: PROJECT_HEALTH_RISK_WEIGHTS.incompleteDependencies * 100,
      records: incompleteDependencyItems,
    },
  ];
};

export const calculateProjectHealth = (input: ProjectHealthInput): ProjectHealth => {
  const risk = calculateRisk(input.assessment, input.requirements);
  return {
    methodologyVersion: PROJECT_HEALTH_METHODOLOGY_VERSION,
    calibrationStatus: PROJECT_HEALTH_CALIBRATION_STATUS,
    readiness: roundScore(input.assessment.readinessScore ?? 0),
    confidence: roundScore(input.assessment.engineeringConfidence ?? 0),
    coverage: roundScore(input.assessment.coverage.percentage ?? 0),
    risk: risk.risk,
    blockers: input.assessment.openBlockerCount,
    nextBestAction: input.assessment.recommendations[0]?.title ?? "No prioritized action available",
    systems: calculateSystemHealth(input),
    riskLevel: risk.riskLevel,
    confidenceAvailable: input.assessment.engineeringConfidence != null,
    coverageAvailable: input.assessment.coverage.percentage != null,
    riskFactors: risk.riskFactors,
    explainability: { riskFactors: createRiskExplanations(input, risk.riskFactors) },
  };
};

const getSnapshotAssessment = (snapshot: ProjectHealthSnapshot): ReadinessConfidenceAssessment => {
  const vehicle = snapshot.vehicleConfiguration ?? null;
  const battery = snapshot.batteryConfiguration ?? null;
  const motor = snapshot.motorConfiguration ?? null;
  const evidenceRecords = getProjectEvidenceRecordsForHealth(snapshot);
  const traceability = isQx60Vehicle(vehicle)
    ? analyzeEvidenceGapsForHealth(getRequirementTemplate(), evidenceRecords)
    : null;
  const completionKey = getCompletionContextKey(vehicle, battery, motor);
  const completionEntries = completionKey
    ? snapshot.engineeringCompletionRecords?.[completionKey] ?? {}
    : {};
  const completion = calculateEngineeringCompletion(completionEntries) as ProjectHealthCompletion;
  const hasSelection = Boolean(vehicle && battery && motor);
  const conflictDispositions = snapshot.conflictDispositions ?? {};
  const conflicts: ProjectHealthConflict[] = isQx60Vehicle(vehicle)
    ? QX60_CRITICAL_CONFLICTS as unknown as ProjectHealthConflict[]
    : (snapshot.compatibilityCalculation?.hardConflicts ?? []).map((label) => ({
      id: `compatibility-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      label,
      priority: "Critical",
      impact: "The saved compatibility screening reported an unresolved conflict.",
    }));
  const openConflicts = conflicts.filter((conflict) => {
    const disposition = conflictDispositions[conflict.id];
    return !(disposition && ["Resolved", "Not Applicable"].includes(disposition.status ?? "")
      && Boolean(disposition.evidenceReference?.trim()));
  }).map((conflict) => ({
    ...conflict,
    reason: `${conflict.label} has no evidence-backed disposition.`,
    requiredAction: `Review ${conflict.label} and record a supported disposition and evidence reference.`,
  }));
  const tasks = snapshot.conversionTasks ?? [];
  const bom = snapshot.projectBom ?? [];
  const readiness = evaluateReadinessForHealth({
    currentStage: snapshot.buildReadinessStatus || snapshot.status,
    vehicle,
    battery,
    motor,
    tasks,
    bom,
    traceability,
    conflictDispositions,
    criticalConflicts: conflicts.filter((conflict) => conflict.priority === "Critical"),
    acceptanceItems: snapshot.acceptanceItems,
  });
  const blockers = getProjectBlockersForHealth({
    readiness,
    tasks,
    bom,
    traceability,
    engineeringCompletion: completion,
    conflicts: openConflicts,
  });
  return calculateReadinessConfidence({
    requirements: traceability?.requirements ?? null,
    checklistCompletion: hasSelection ? completion.percentage : null,
    tasks,
    blockers,
  });
};

export const calculateProjectHealthTimeline = (
  revisions: ProjectHealthRevision[],
): ProjectHealthRevisionPoint[] => revisions
  .filter((entry) => Boolean(entry.snapshot))
  .sort((left, right) => left.revision - right.revision)
  .map((entry) => {
    const snapshot = entry.snapshot!;
    const assessment = getSnapshotAssessment(snapshot);
    return {
      methodologyVersion: PROJECT_HEALTH_METHODOLOGY_VERSION,
      calibrationStatus: PROJECT_HEALTH_CALIBRATION_STATUS,
      revision: entry.revision,
      revisionId: entry.revisionId ?? null,
      savedAt: entry.savedAt ?? "",
      readiness: assessment.readinessScore,
      confidence: assessment.engineeringConfidence,
      coverage: assessment.coverage.percentage,
    };
  });