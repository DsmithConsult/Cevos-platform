import React, { useState } from "react";
import { DONOR_SURVEY_TASKS } from "../services/conversionPackagePlanning";
import {
  analyzeEvidenceGaps,
  getRequirementTemplate,
  isQx60Vehicle,
} from "../services/engineeringTraceability";
import {
  ACCEPTANCE_ITEMS,
  BOM_CLASSIFICATIONS,
  CONVERSION_TASK_CATEGORIES,
  CONVERSION_TASK_STATUSES,
  TASK_PRIORITIES,
  createProjectBom,
  getConversionEvidenceActions,
  getConversionTaskSummary,
  getTraceabilitySummary,
  normalizeConversionTasks,
  QX60_CRITICAL_CONFLICTS,
} from "../services/conversionPackagePlanning.js";
import ProjectOverview from "./ProjectOverview";

const packageProfiles = {
  compact: { label: "Compact / efficient vehicle template", battery: "Workhorse 50 kWh reference", motor: "Select a motor in the planner" },
  sedan: { label: "Passenger sedan template", battery: "Workhorse 60 kWh reference", motor: "Select a motor in the planner" },
  crossover: { label: "Larger vehicle template", battery: "Workhorse 80 kWh reference", motor: "Select a motor in the planner" },
};

const getTemplateKey = (vehicle) => {
  const type = String(vehicle?.bodyStyle || vehicle?.vehicleType || "").toLowerCase();
  if (type.includes("truck") || type.includes("van") || type.includes("suv") || type.includes("crossover")) {
    return "crossover";
  }
  if (type.includes("compact") || type.includes("hatchback")) return "compact";
  return "sedan";
};

export default function ConversionPackageGenerator({
  selectedVehicle,
  selectedBattery,
  selectedMotor,
  assessment,
  estimatedRange,
  estimatedCost,
  rangeEstimate,
  conversionCostEstimate,
  onNavigate,
  engineeringTraceabilityRecords = [],
  conversionTasks,
  onConversionTaskChange = () => {},
  onAddConversionTask = () => {},
  onRemoveConversionTask = () => {},
  projectBom,
  onProjectBomUpdate = () => {},
  readiness,
  blockers = [],
  onAdvanceReadiness = () => {},
  conflictDispositions = {},
  onConflictDispositionChange = () => {},
  projectConflicts = [],
  acceptanceItems = {},
  onAcceptanceItemChange = () => {},
}) {
  const [newTaskCategory, setNewTaskCategory] = useState("build-preparation");
  const profile = packageProfiles[getTemplateKey(selectedVehicle)];
  const isQx60 = isQx60Vehicle(selectedVehicle);
  const traceability = isQx60
    ? analyzeEvidenceGaps(getRequirementTemplate(), engineeringTraceabilityRecords)
    : null;
  const verifiedFields = traceability
    ? traceability.presentEvidence.filter((item) => (
      item.evidenceRecords.every((record) => record.verificationStatus === "Verified")
    ))
    : [];
  const missingFields = traceability?.missingEvidence ?? [];
  const documentationCollected = traceability
    ? traceability.presentEvidence.length
    : 0;
  const collectedDocumentation = traceability?.presentEvidence ?? [];
  const missingDocumentation = traceability?.missingEvidence ?? [];
  const evidenceActions = getConversionEvidenceActions(traceability);
  const traceabilitySummary = getTraceabilitySummary(traceability);
  const taskValues = normalizeConversionTasks(conversionTasks);
  const taskCounts = getConversionTaskSummary(taskValues);
  const bom = projectBom || createProjectBom({
    vehicle: selectedVehicle,
    battery: selectedBattery,
    motor: selectedMotor,
  });
  const bomCounts = Object.fromEntries(BOM_CLASSIFICATIONS.map((classification) => [
    classification,
    bom.filter((item) => item.classification === classification).length,
  ]));
  const openRisks = [
    ...blockers.filter((blocker) => blocker.source === "Critical Conflicts").map((blocker) => `${blocker.title}: ${blocker.reason}`),
    ...(assessment?.hardConflicts ?? []).map((conflict) => `Compatibility conflict: ${conflict}`),
  ];
  return (
    <section className="conversion-package-generator">
      <div className="conversion-package-header">
        <div>
          <p className="vehicle-details-eyebrow">Installer Project Package</p>
          <h2>Conversion Package 4.0</h2>
        </div>
        <span className="package-target-status package-target-review">Planning package</span>
      </div>
      <p className="conversion-package-context">
        Project planning and installer handoff. This package is not engineering approval or a fitment recommendation.
      </p>
      {isQx60 && (
        <div className="conversion-package-reference-status" role="status">
          <strong>Model-Level Reference Vehicle</strong>
          <span>23.8% Verified</span>
          <span>Vehicle Access Required For Further Verification</span>
        </div>
      )}
      {readiness && (
        <ProjectOverview
          compact
          readiness={readiness}
          blockers={blockers}
          onAdvance={onAdvanceReadiness}
          onNavigate={onNavigate}
        />
      )}
      <section className="conversion-package-section" aria-labelledby="package-tasks-heading">
        <h3 id="package-tasks-heading">Task Summary</h3>
        <p>{taskCounts.Complete} complete, {taskCounts["In Progress"]} in progress, {taskCounts.Blocked} blocked, {taskCounts["Not Started"]} not started; {taskValues.filter((task) => task.required && task.status !== "Complete").length} required tasks remain.</p>
        <div className="conversion-package-task-list">
          {taskValues.map((task) => (
            <details className="conversion-task-record" key={task.id}>
              <summary>{task.title} · {task.status} · {CONVERSION_TASK_CATEGORIES.find(({ id }) => id === task.categoryId)?.label}</summary>
              <div className="conversion-task-fields">
                <label>
                  Title
                  <input aria-label={`${task.id} title`} value={task.title} onChange={(event) => onConversionTaskChange(task.id, "title", event.target.value)} />
                </label>
                <label>
                  Category
                  <select aria-label={`${task.id} category`} value={task.categoryId} onChange={(event) => onConversionTaskChange(task.id, "categoryId", event.target.value)}>
                    {CONVERSION_TASK_CATEGORIES.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
                  </select>
                </label>
                <label>
                  Status
                  <select aria-label={`${task.id} status`} value={task.status} onChange={(event) => onConversionTaskChange(task.id, "status", event.target.value)}>
                    {CONVERSION_TASK_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
                  </select>
                </label>
                <label>
                  Owner
                  <input aria-label={`${task.id} owner`} value={task.owner} onChange={(event) => onConversionTaskChange(task.id, "owner", event.target.value)} />
                </label>
                <label>
                  Due date
                  <input aria-label={`${task.id} due date`} type="date" value={task.dueDate} onChange={(event) => onConversionTaskChange(task.id, "dueDate", event.target.value)} />
                </label>
                <label>
                  Priority
                  <select aria-label={`${task.id} priority`} value={task.priority} onChange={(event) => onConversionTaskChange(task.id, "priority", event.target.value)}>
                    {TASK_PRIORITIES.map((priority) => <option key={priority} value={priority}>{priority}</option>)}
                  </select>
                </label>
                <label>
                  Depends on
                  <select aria-label={`${task.id} dependency`} value={task.dependency} onChange={(event) => onConversionTaskChange(task.id, "dependency", event.target.value)}>
                    <option value="">No dependency</option>
                    {taskValues.filter((candidate) => candidate.id !== task.id).map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.title}</option>)}
                  </select>
                </label>
                <label>
                  Linked evidence
                  <select aria-label={`${task.id} linked evidence`} value={task.linkedEvidenceId} onChange={(event) => onConversionTaskChange(task.id, "linkedEvidenceId", event.target.value)}>
                    <option value="">No evidence linked</option>
                    {engineeringTraceabilityRecords.map((record) => <option key={record.evidenceId} value={record.evidenceId}>{record.requirementId} · {record.source.locator || "No locator"}</option>)}
                  </select>
                </label>
                <label>
                  Linked BOM item
                  <select aria-label={`${task.id} linked BOM item`} value={task.linkedBomItemId} onChange={(event) => onConversionTaskChange(task.id, "linkedBomItemId", event.target.value)}>
                    <option value="">No BOM item linked</option>
                    {bom.map((item) => <option key={item.id} value={item.id}>{item.category}: {item.item}</option>)}
                  </select>
                </label>
                <label className="conversion-task-required">
                  <input type="checkbox" checked={task.required} onChange={(event) => onConversionTaskChange(task.id, "required", event.target.checked)} />
                  Required for readiness
                </label>
                {task.id !== `task-${task.categoryId}`
                  && !DONOR_SURVEY_TASKS.some((surveyTask) => surveyTask.id === task.id) && (
                  <button type="button" onClick={() => onRemoveConversionTask(task.id)}>Remove task</button>
                )}
              </div>
            </details>
          ))}
        </div>
        <div className="conversion-package-add-task">
          <label htmlFor="new-task-category">New task category</label>
          <select id="new-task-category" value={newTaskCategory} onChange={(event) => setNewTaskCategory(event.target.value)}>
            {CONVERSION_TASK_CATEGORIES.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
          <button type="button" onClick={() => onAddConversionTask(newTaskCategory)}>Add task</button>
        </div>
      </section>
      <section className="conversion-package-section" aria-labelledby="execution-summary-heading">
        <h3 id="execution-summary-heading">Execution Summary</h3>
        <p>Tasks: {taskCounts.Complete} complete, {taskValues.filter((task) => task.required && task.status !== "Complete").length} remaining, {taskCounts.Blocked} blocked.</p>
        <p>BOM: {bomCounts.Selected} selected, {bomCounts.Estimated} estimated, {bomCounts.Pending} pending, {bomCounts.Missing} missing.</p>
      </section>
      <div className="conversion-package-card">
        <div className="conversion-package-title">
          <h3>{profile.label}</h3>
          <strong>Requires vehicle-specific engineering and sourced component data</strong>
        </div>
        <div className="conversion-package-grid">
          <div><span>Reference battery tier</span><strong>{profile.battery}</strong></div>
          <div><span>Current battery selection</span><strong>{selectedBattery?.name || "None"}</strong></div>
          <div><span>Motor selection</span><strong>{selectedMotor?.name || profile.motor}</strong></div>
          <div><span>Compatibility screening</span><strong>Screening: {selectedBattery && selectedMotor ? assessment.label : "Select components to begin"}</strong></div>
          <div><span>Primary range estimate</span><strong>{Number.isFinite(estimatedRange) ? `${estimatedRange} miles` : rangeEstimate?.status === "invalid" ? "Inputs need correction" : "Additional inputs required"}</strong></div>
          <div><span>Itemized cost estimate</span><strong>{Number.isFinite(estimatedCost) ? `$${estimatedCost.toLocaleString()}` : conversionCostEstimate?.status === "invalid" ? "Inputs need correction" : "Additional inputs required"}</strong></div>
        </div>
      </div>
      <p className="conversion-package-note">
        The template does not calculate fitment, range, or price. Shown results come from the current
        build's existing screening and calculators; they are planning estimates, not engineering approval.
      </p>
      <section className="conversion-package-section" aria-labelledby="package-bom-heading">
        <h3 id="package-bom-heading">BOM Summary</h3>
        <div className="conversion-package-bom">
          {bom.map((item) => (
            <div className="conversion-package-bom-row" key={item.id}>
              <strong>{item.category}</strong>
              <label>
                Item
                <input aria-label={`BOM ${item.id} item`} value={item.item} onChange={(event) => onProjectBomUpdate(item.id, "item", event.target.value)} />
              </label>
              <label>
                Classification
                <select aria-label={`BOM ${item.id} classification`} value={item.classification} onChange={(event) => onProjectBomUpdate(item.id, "classification", event.target.value)}>
                  {BOM_CLASSIFICATIONS.map((classification) => <option key={classification} value={classification}>{classification}</option>)}
                </select>
              </label>
              <div className="conversion-package-bom-linked-tasks">
                <strong>Associated Tasks</strong>
                {taskValues.filter((task) => task.linkedBomItemId === item.id).length
                  ? <ul>{taskValues.filter((task) => task.linkedBomItemId === item.id).map((task) => <li key={task.id}>{task.title} · {task.status}</li>)}</ul>
                  : <p>No tasks linked.</p>}
              </div>
            </div>
          ))}
        </div>
      </section>
      {projectConflicts.length > 0 && (
        <section className="conversion-package-section" aria-labelledby="conflict-dispositions-heading">
          <h3 id="conflict-dispositions-heading">Critical Conflict Dispositions</h3>
          <p>Resolved conflicts require a supporting evidence reference. Open critical conflicts block advancement to Engineering Review.</p>
          {projectConflicts.map((conflict) => {
            const disposition = conflictDispositions[conflict.id] || { status: "Open", evidenceReference: "" };
            return (
              <article className="project-conflict-record" key={conflict.id}>
                <div><strong>{conflict.label}</strong><span>{conflict.priority} · {conflict.impact}</span></div>
                <label>
                  Disposition
                  <select aria-label={`${conflict.label} disposition`} value={disposition.status} onChange={(event) => onConflictDispositionChange(conflict.id, "status", event.target.value)}>
                    <option value="Open">Open</option>
                    <option value="Resolved">Resolved</option>
                    <option value="Not Applicable">Not Applicable</option>
                  </select>
                </label>
                <label>
                  Evidence reference
                  <input aria-label={`${conflict.label} disposition evidence`} value={disposition.evidenceReference} onChange={(event) => onConflictDispositionChange(conflict.id, "evidenceReference", event.target.value)} />
                </label>
              </article>
            );
          })}
        </section>
      )}
      <section className="conversion-package-section" aria-labelledby="acceptance-items-heading">
        <h3 id="acceptance-items-heading">Acceptance Items</h3>
        {ACCEPTANCE_ITEMS.map((item) => (
          <label className="conversion-acceptance-item" key={item.id}>
            <input type="checkbox" checked={Boolean(acceptanceItems[item.id])} onChange={(event) => onAcceptanceItemChange(item.id, event.target.checked)} />
            {item.label}
          </label>
        ))}
      </section>
      {isQx60 && traceability && (
        <div className="conversion-package-verification">
          <h3>Verification Summary</h3>
          <p>21-field vehicle matrix: 23.8% verified at model level; no vehicle-instance fields are verified.</p>
          <div className="conversion-package-grid">
            <div><span>Verified fields</span><strong>{verifiedFields.length} of {traceability.requirements.length} traceability requirements</strong></div>
            <div><span>Missing fields</span><strong>{missingFields.length}</strong></div>
            <div><span>Conflicting fields</span><strong>{projectConflicts.length}</strong></div>
            <div><span>Documentation collected</span><strong>{documentationCollected} of {traceability.requirements.length} requirements</strong></div>
            <div><span>Documentation missing</span><strong>{traceability.requirements.length - documentationCollected}</strong></div>
          </div>
          <h4>Traceability Summary</h4>
          <p>{traceabilitySummary.verified} verified, {traceabilitySummary.documented} documented, {traceabilitySummary.missing} missing, {traceabilitySummary.verificationNeeded} needing verification, {traceabilitySummary.superseded} superseded of {traceabilitySummary.total} requirements.</p>
        </div>
      )}
      {!isQx60 && (
        <section className="conversion-package-section" aria-labelledby="package-verification-heading">
          <h3 id="package-verification-heading">Verification Summary</h3>
          <p>No QX60-specific vehicle matrix is applied to this project.</p>
          <h4>Traceability Summary</h4>
          <p>No evidence template is available for this vehicle.</p>
        </section>
      )}
      <section className="conversion-package-section" aria-labelledby="package-evidence-actions-heading">
        <h3 id="package-evidence-actions-heading">Open Evidence Actions</h3>
        <h4>Critical Missing Evidence</h4>
        <ul>{evidenceActions.criticalMissingEvidence.length
          ? evidenceActions.criticalMissingEvidence.map((item) => <li key={item.requirementId}>{item.label}</li>)
          : <li>None recorded</li>}
        </ul>
        <h4>Recommended Next Actions</h4>
        <ul>{evidenceActions.recommendedNextEvidence.length
          ? evidenceActions.recommendedNextEvidence.map((item) => <li key={item.requirementId}>{item.action}</li>)
          : <li>No outstanding traceability actions.</li>}
        </ul>
        <h4>Verification Blockers</h4>
        <ul>{evidenceActions.verificationBlockers.length
          ? evidenceActions.verificationBlockers.map((item) => <li key={item.requirementId}>{item.label}: {item.status}</li>)
          : <li>None recorded</li>}
        </ul>
        <h4>Open Risks</h4>
        <ul>{openRisks.length
          ? openRisks.map((risk) => <li key={risk}>{risk}</li>)
          : <li>No traceability blockers recorded.</li>}
        </ul>
      </section>
      <div className="build-readiness-actions">
        <button type="button" onClick={() => onNavigate("compatibility")}>Review package evidence</button>
        <button type="button" onClick={() => onNavigate("analysis")}>Open package cost and range</button>
      </div>
    </section>
  );
}
