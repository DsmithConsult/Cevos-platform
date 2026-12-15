export type RequirementImpact = "Critical" | "High" | "Medium" | "Low";
export type EvidenceVerificationStatus = "Unverified" | "Under Review" | "Verified" | "Superseded";

export interface ScoredEvidenceRecord {
  requirementId: string;
  verificationStatus: EvidenceVerificationStatus;
  confidenceLevel: 0 | 1 | 2 | 3 | 4 | null;
  source?: {
    classification?: string | null;
    locator?: string | null;
  };
}

export interface ScoredRequirement {
  requirementId: string;
  label: string;
  system: string;
  impact?: RequirementImpact;
  status?: string;
  evidenceRecords?: ScoredEvidenceRecord[];
}

export interface ReadinessBlocker {
  id: string;
  title: string;
  reason?: string;
  requiredAction?: string;
  priority?: string;
  source?: string;
}

export interface ReadinessTask {
  id: string;
  title: string;
  status: string;
  required: boolean;
  dependency?: string;
  priority?: string;
}

export interface ReadinessConfidenceInput {
  requirements: ScoredRequirement[] | null;
  checklistCompletion: number | null;
  tasks: ReadinessTask[];
  blockers: ReadinessBlocker[];
}

export type RecommendationKind = "Evidence" | "Verification" | "Blocker";

export interface ReadinessRecommendation {
  id: string;
  kind: RecommendationKind;
  title: string;
  action: string;
  reason: string;
  source: string;
  requirementId: string | null;
  priority: RequirementImpact;
  readinessGain: number;
  confidenceGain: number;
  blockerRemovalImpact: number;
  missingEvidenceImpact: number;
  valueScore: number;
}

export interface RequirementGap extends ScoredRequirement {
  blockerCount: number;
}

export interface ReadinessConfidenceAssessment {
  readinessScore: number | null;
  engineeringConfidence: number | null;
  coverage: {
    totalRequirements: number;
    supportedRequirements: number;
    unsupportedRequirements: number;
    percentage: number | null;
  };
  evidenceQuality: number | null;
  verifiedRequirements: number | null;
  checklistCompletion: number | null;
  dependencyCompletion: number | null;
  openBlockerCount: number;
  blockerPenalty: number;
  gapAnalysis: {
    highestImpactMissingEvidence: RequirementGap | null;
    highestImpactBlockedRequirement: RequirementGap | null;
    readinessImprovementOpportunities: ReadinessRecommendation[];
  };
  recommendations: ReadinessRecommendation[];
}

export const READINESS_SCORE_WEIGHTS = Object.freeze({
  completion: 40,
  evidenceCoverage: 30,
  evidenceQuality: 20,
  dependencyCompletion: 10,
});

export const CONFIDENCE_SCORE_WEIGHTS = Object.freeze({
  evidenceCoverage: 40,
  evidenceQuality: 35,
  verification: 15,
  completion: 10,
});

export const BLOCKER_PENALTY_BY_PRIORITY: Readonly<Record<string, number>> = Object.freeze({
  Critical: 3,
  High: 2,
  Medium: 1,
  Low: 0.5,
});

const MAX_BLOCKER_PENALTY = 20;
const BLOCKER_PENALTY_SCALE = 1.5;
const IMPACT_WEIGHT: Readonly<Record<RequirementImpact, number>> = Object.freeze({
  Critical: 3,
  High: 2,
  Medium: 1,
  Low: 0.5,
});

const SOURCE_RELIABILITY: Readonly<Record<string, number>> = Object.freeze({
  "Legacy Estimate": 0.25,
  "OEM Specification": 1,
  "OEM Owner's Manual": 0.95,
  "OEM Service Manual": 0.98,
  "Supplier Datasheet": 0.85,
  "Product Documentation": 0.8,
  "Physical Measurement": 0.95,
  "Shop Record": 0.85,
  "Engineering Review": 0.9,
});

const VERIFICATION_FACTOR: Readonly<Record<EvidenceVerificationStatus, number>> = Object.freeze({
  Verified: 1,
  "Under Review": 0.65,
  Unverified: 0.25,
  Superseded: 0,
});

const roundScore = (value: number): number => Math.round(value * 10) / 10;
const clampPercent = (value: number): number => Math.max(0, Math.min(100, value));
const impactFor = (requirement: ScoredRequirement): RequirementImpact => requirement.impact ?? "Medium";
const impactWeightFor = (requirement: ScoredRequirement): number => IMPACT_WEIGHT[impactFor(requirement)];

const recordIsSupported = (record: ScoredEvidenceRecord): boolean => (
  record.verificationStatus !== "Superseded"
  && Boolean(record.source?.locator?.trim())
);

const getRecordQuality = (record: ScoredEvidenceRecord): number => {
  const confidence = record.confidenceLevel == null ? 0.25 : record.confidenceLevel / 4;
  const sourceReliability = record.source?.classification
    ? SOURCE_RELIABILITY[record.source.classification] ?? 0.5
    : 0.25;
  const verification = VERIFICATION_FACTOR[record.verificationStatus] ?? 0;
  return (confidence * 0.55 + sourceReliability * 0.45) * verification;
};

const getRequirementQuality = (requirement: ScoredRequirement): number => {
  const records = (requirement.evidenceRecords ?? []).filter(recordIsSupported);
  if (!records.length) return 0;
  return records.reduce((sum, record) => sum + getRecordQuality(record), 0) / records.length;
};

const weightedMean = (values: Array<{ value: number | null; weight: number }>): number | null => {
  const available = values.filter((item): item is { value: number; weight: number } => item.value != null);
  const totalWeight = available.reduce((sum, item) => sum + item.weight, 0);
  if (!totalWeight) return null;
  return available.reduce((sum, item) => sum + item.value * item.weight, 0) / totalWeight;
};

const requiredTaskCompletion = (tasks: ReadinessTask[]): number | null => {
  const requiredTasks = tasks.filter((task) => task.required);
  if (!requiredTasks.length) return null;

  const taskById = new Map(tasks.map((task) => [task.id, task]));
  const completionCache = new Map<string, boolean>();
  const isComplete = (task: ReadinessTask, visiting = new Set<string>()): boolean => {
    const cached = completionCache.get(task.id);
    if (cached != null) return cached;
    if (task.status !== "Complete" || visiting.has(task.id)) return false;
    if (!task.dependency) {
      completionCache.set(task.id, true);
      return true;
    }
    const dependency = taskById.get(task.dependency);
    if (!dependency) return false;
    const nextVisiting = new Set(visiting).add(task.id);
    const complete = isComplete(dependency, nextVisiting);
    completionCache.set(task.id, complete);
    return complete;
  };

  const totalWeight = requiredTasks.reduce((sum, task) => (
    sum + (BLOCKER_PENALTY_BY_PRIORITY[task.priority ?? ""] ?? 1)
  ), 0);
  const completeWeight = requiredTasks.reduce((sum, task) => (
    sum + (isComplete(task)
      ? BLOCKER_PENALTY_BY_PRIORITY[task.priority ?? ""] ?? 1
      : 0)
  ), 0);
  return totalWeight ? completeWeight / totalWeight * 100 : null;
};

const uniqueBlockers = (blockers: ReadinessBlocker[]): ReadinessBlocker[] => (
  [...new Map(blockers.map((blocker) => [blocker.id, blocker])).values()]
);

const blockerPenaltyFor = (blockers: ReadinessBlocker[]): number => {
  const severity = uniqueBlockers(blockers).reduce((sum, blocker) => (
    sum + (BLOCKER_PENALTY_BY_PRIORITY[blocker.priority ?? ""] ?? 1)
  ), 0);
  return Math.min(MAX_BLOCKER_PENALTY, severity * BLOCKER_PENALTY_SCALE);
};

const calculateMetrics = (input: ReadinessConfidenceInput) => {
  const requirements = input.requirements ?? [];
  const hasTemplate = input.requirements != null && requirements.length > 0;
  const totalImpact = requirements.reduce((sum, requirement) => sum + impactWeightFor(requirement), 0);
  const requirementSummaries = requirements.map((requirement) => {
    const records = (requirement.evidenceRecords ?? []).filter(recordIsSupported);
    const supported = records.length > 0;
    const fullyVerified = supported && records.every((record) => (
      record.verificationStatus === "Verified"
      && !record.source?.locator?.startsWith("demo://")
    ));
    return {
      requirement,
      weight: impactWeightFor(requirement),
      supported,
      quality: getRequirementQuality(requirement),
      fullyVerified,
    };
  });
  const supportedRequirements = requirementSummaries.filter((item) => item.supported).length;
  const totalRequirements = requirementSummaries.length;
  const weightedCoverage = totalImpact
    ? requirementSummaries.reduce((sum, item) => sum + (item.supported ? item.weight : 0), 0) / totalImpact * 100
    : null;
  const evidenceQuality = totalImpact
    ? requirementSummaries.reduce((sum, item) => sum + item.quality * item.weight, 0) / totalImpact * 100
    : null;
  const verifiedRequirements = totalImpact
    ? requirementSummaries.reduce((sum, item) => sum + (item.fullyVerified ? item.weight : 0), 0) / totalImpact * 100
    : null;
  const coveragePercentage = totalRequirements
    ? Math.round(supportedRequirements / totalRequirements * 100)
    : null;
  const checklistCompletion = input.checklistCompletion == null
    ? null
    : clampPercent(input.checklistCompletion);
  const dependencyCompletion = requiredTaskCompletion(input.tasks);
  const readinessBeforePenalty = weightedMean([
    { value: checklistCompletion, weight: READINESS_SCORE_WEIGHTS.completion },
    { value: hasTemplate ? weightedCoverage : null, weight: READINESS_SCORE_WEIGHTS.evidenceCoverage },
    { value: hasTemplate ? evidenceQuality : null, weight: READINESS_SCORE_WEIGHTS.evidenceQuality },
    { value: dependencyCompletion, weight: READINESS_SCORE_WEIGHTS.dependencyCompletion },
  ]);
  const confidenceBeforePenalty = hasTemplate
    ? weightedMean([
      { value: weightedCoverage, weight: CONFIDENCE_SCORE_WEIGHTS.evidenceCoverage },
      { value: evidenceQuality, weight: CONFIDENCE_SCORE_WEIGHTS.evidenceQuality },
      { value: verifiedRequirements, weight: CONFIDENCE_SCORE_WEIGHTS.verification },
      { value: checklistCompletion, weight: CONFIDENCE_SCORE_WEIGHTS.completion },
    ])
    : null;
  const blockerPenalty = blockerPenaltyFor(input.blockers);

  return {
    readinessScore: readinessBeforePenalty == null
      ? null
      : roundScore(clampPercent(readinessBeforePenalty * (1 - blockerPenalty / 100))),
    engineeringConfidence: confidenceBeforePenalty == null
      ? null
      : roundScore(clampPercent(confidenceBeforePenalty * (1 - blockerPenalty / 100))),
    coverage: {
      totalRequirements,
      supportedRequirements,
      unsupportedRequirements: totalRequirements - supportedRequirements,
      percentage: coveragePercentage,
    },
    evidenceQuality: hasTemplate && evidenceQuality != null ? roundScore(evidenceQuality) : null,
    verifiedRequirements: hasTemplate && verifiedRequirements != null
      ? roundScore(verifiedRequirements)
      : null,
    checklistCompletion: checklistCompletion == null ? null : roundScore(checklistCompletion),
    dependencyCompletion: dependencyCompletion == null ? null : roundScore(dependencyCompletion),
    openBlockerCount: uniqueBlockers(input.blockers).length,
    blockerPenalty: roundScore(blockerPenalty),
    weightedCoverage,
    requirementSummaries,
  };
};

const sortByImpact = <T extends ScoredRequirement>(left: T, right: T): number => (
  impactWeightFor(right) - impactWeightFor(left)
  || left.label.localeCompare(right.label)
);

const blockerMatchesRequirement = (blocker: ReadinessBlocker, requirement: ScoredRequirement): boolean => (
  blocker.id.includes(requirement.requirementId)
  || blocker.title === requirement.label
);

const expectedEvidenceProfile = (requirement: ScoredRequirement) => {
  if (requirement.requirementId === "vehicle-certification-label"
      || requirement.requirementId.includes("measurement")) {
    return { classification: "Physical Measurement", confidenceLevel: 3 as const };
  }
  if (requirement.system === "Vehicle") {
    return { classification: "OEM Service Manual", confidenceLevel: 1 as const };
  }
  if (requirement.system === "Battery") {
    return { classification: "Supplier Datasheet", confidenceLevel: 2 as const };
  }
  return { classification: "Product Documentation", confidenceLevel: 2 as const };
};

const getValueScore = ({
  readinessGain,
  confidenceGain,
  blockerRemovalImpact,
  missingEvidenceImpact,
}: Pick<ReadinessRecommendation, "readinessGain" | "confidenceGain" | "blockerRemovalImpact" | "missingEvidenceImpact">): number => (
  roundScore(Math.min(100,
    readinessGain * 0.4
    + confidenceGain * 0.35
    + Math.min(100, blockerRemovalImpact / 3 * 100) * 0.15
    + Math.min(100, missingEvidenceImpact / 3 * 100) * 0.1,
  ))
);

const getEvidenceRecommendations = (
  input: ReadinessConfidenceInput,
  current: ReturnType<typeof calculateMetrics>,
): ReadinessRecommendation[] => {
  if (!input.requirements?.length) return [];

  return input.requirements.flatMap((requirement) => {
    const records = (requirement.evidenceRecords ?? []).filter(recordIsSupported);
    const fullyVerified = records.length > 0
      && records.every((record) => record.verificationStatus === "Verified");
    const missing = records.length === 0;
    if (!missing && fullyVerified) return [];

    const kind: RecommendationKind = missing ? "Evidence" : "Verification";
    const evidenceProfile = expectedEvidenceProfile(requirement);
    const targetRecord: ScoredEvidenceRecord = {
      requirementId: requirement.requirementId,
      verificationStatus: "Verified",
      confidenceLevel: evidenceProfile.confidenceLevel,
      source: { classification: evidenceProfile.classification, locator: "assumed-for-estimate" },
    };
    const nextRequirements = input.requirements?.map((item) => item.requirementId !== requirement.requirementId
      ? item
      : {
        ...item,
        status: "Present Evidence",
        evidenceRecords: missing
          ? [...(item.evidenceRecords ?? []), targetRecord]
          : (item.evidenceRecords ?? []).map((record) => recordIsSupported(record)
            ? { ...record, verificationStatus: "Verified" as const }
            : record),
      }) ?? null;
    const nextBlockers = input.blockers.filter((blocker) => !blockerMatchesRequirement(blocker, requirement));
    const next = calculateMetrics({ ...input, requirements: nextRequirements, blockers: nextBlockers });
    const readinessGain = Math.max(0, (next.readinessScore ?? 0) - (current.readinessScore ?? 0));
    const confidenceGain = Math.max(0, (next.engineeringConfidence ?? 0) - (current.engineeringConfidence ?? 0));
    const blockerRemovalImpact = input.blockers
      .filter((blocker) => blockerMatchesRequirement(blocker, requirement))
      .reduce((sum, blocker) => sum + (BLOCKER_PENALTY_BY_PRIORITY[blocker.priority ?? ""] ?? 1), 0);
    const missingEvidenceImpact = missing ? impactWeightFor(requirement) : 0;
    const title = missing
      ? `Collect evidence: ${requirement.label}`
      : `Verify evidence: ${requirement.label}`;
    const action = missing
      ? `Record a current, applicable source for ${requirement.label.toLowerCase()} and verify it.`
      : `Review the recorded source and mark ${requirement.label.toLowerCase()} verified when supported.`;
    const reason = missing
      ? `${impactFor(requirement)}-impact requirement is unsupported; estimate assumes verified ${evidenceProfile.classification.toLowerCase()} evidence.`
      : `${impactFor(requirement)}-impact requirement has evidence that is not fully verified.`;

    const gains = {
      readinessGain: roundScore(readinessGain),
      confidenceGain: roundScore(confidenceGain),
      blockerRemovalImpact,
      missingEvidenceImpact,
    };
    return [{
      id: `${kind.toLowerCase()}:${requirement.requirementId}`,
      kind,
      title,
      action,
      reason,
      source: "Traceability",
      requirementId: requirement.requirementId,
      priority: impactFor(requirement),
      ...gains,
      valueScore: getValueScore(gains),
    }];
  });
};

const getBlockerRecommendations = (
  input: ReadinessConfidenceInput,
  current: ReturnType<typeof calculateMetrics>,
): ReadinessRecommendation[] => input.blockers.map((blocker) => {
  const taskId = blocker.id.startsWith("task:") ? blocker.id.slice("task:".length) : null;
  const nextTasks = taskId
    ? input.tasks.map((task) => task.id === taskId ? { ...task, status: "Complete" } : task)
    : input.tasks;
  const next = calculateMetrics({
    ...input,
    tasks: nextTasks,
    blockers: input.blockers.filter((item) => item.id !== blocker.id),
  });
  const priorityWeight = BLOCKER_PENALTY_BY_PRIORITY[blocker.priority ?? ""] ?? 1;
  const gains = {
    readinessGain: roundScore(Math.max(0, (next.readinessScore ?? 0) - (current.readinessScore ?? 0))),
    confidenceGain: roundScore(Math.max(0, (next.engineeringConfidence ?? 0) - (current.engineeringConfidence ?? 0))),
    blockerRemovalImpact: priorityWeight,
    missingEvidenceImpact: 0,
  };
  return {
    id: `blocker:${blocker.id}`,
    kind: "Blocker",
    title: blocker.title,
    action: blocker.requiredAction || `Resolve ${blocker.title.toLowerCase()}.`,
    reason: blocker.reason || `${blocker.priority || "Open"}-priority blocker is reducing project readiness.`,
    source: blocker.source || "Project Blocker",
    requirementId: null,
    priority: priorityWeight >= 3 ? "Critical" : priorityWeight >= 2 ? "High" : "Medium",
    ...gains,
    valueScore: getValueScore(gains),
  };
});

export const calculateReadinessConfidence = (
  input: ReadinessConfidenceInput,
): ReadinessConfidenceAssessment => {
  const current = calculateMetrics(input);
  const requirements = input.requirements ?? [];
  const blockedRequirements = requirements
    .map((requirement) => ({
      ...requirement,
      blockerCount: input.blockers.filter((blocker) => blockerMatchesRequirement(blocker, requirement)).length,
    }))
    .filter((requirement) => requirement.blockerCount > 0)
    .sort(sortByImpact);
  const highestImpactMissingEvidence = requirements
    .filter((requirement) => !(requirement.evidenceRecords ?? []).some(recordIsSupported))
    .map((requirement) => ({
      ...requirement,
      blockerCount: input.blockers.filter((blocker) => blockerMatchesRequirement(blocker, requirement)).length,
    }))
    .sort(sortByImpact)[0] ?? null;
  const recommendations = [
    ...getEvidenceRecommendations(input, current),
    ...getBlockerRecommendations(input, current),
  ].sort((left, right) => (
    right.valueScore - left.valueScore
    || IMPACT_WEIGHT[right.priority] - IMPACT_WEIGHT[left.priority]
    || left.title.localeCompare(right.title)
  ));

  return {
    readinessScore: current.readinessScore,
    engineeringConfidence: current.engineeringConfidence,
    coverage: current.coverage,
    evidenceQuality: current.evidenceQuality,
    verifiedRequirements: current.verifiedRequirements,
    checklistCompletion: current.checklistCompletion,
    dependencyCompletion: current.dependencyCompletion,
    openBlockerCount: current.openBlockerCount,
    blockerPenalty: current.blockerPenalty,
    gapAnalysis: {
      highestImpactMissingEvidence,
      highestImpactBlockedRequirement: blockedRequirements[0] ?? null,
      readinessImprovementOpportunities: recommendations.slice(0, 3),
    },
    recommendations,
  };
};