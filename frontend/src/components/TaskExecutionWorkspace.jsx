import React, { useMemo, useState } from "react";
import {
  CONVERSION_TASK_CATEGORIES,
  CONVERSION_TASK_STATUSES,
  TASK_PRIORITIES,
  getConversionTaskSummary,
  DONOR_SURVEY_TASKS,
  normalizeConversionTasks,
} from "../services/conversionPackagePlanning.js";

export default function TaskExecutionWorkspace({
  tasks = [],
  evidenceRecords = [],
  bom = [],
  readiness,
  blockers = [],
  onUpdateTask,
  onAddTask,
  onRemoveTask,
  onNavigate,
}) {
  const [statusFilter, setStatusFilter] = useState("All");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [newTaskCategory, setNewTaskCategory] = useState("build-preparation");

  const normalizedTasks = normalizeConversionTasks(tasks);
  const summary = getConversionTaskSummary(normalizedTasks);
  const remainingRequired = normalizedTasks.filter(
    (task) => task.required && task.status !== "Complete",
  ).length;

  const visibleTasks = useMemo(() => normalizedTasks.filter((task) => {
    if (statusFilter !== "All" && task.status !== statusFilter) return false;
    if (categoryFilter !== "All" && task.categoryId !== categoryFilter) return false;
    if (priorityFilter !== "All" && task.priority !== priorityFilter) return false;
    return true;
  }), [normalizedTasks, statusFilter, categoryFilter, priorityFilter]);

  const groupedTasks = CONVERSION_TASK_CATEGORIES.map((category) => ({
    ...category,
    tasks: visibleTasks.filter((task) => task.categoryId === category.id),
  })).filter((group) => group.tasks.length > 0);

  const activeBlockers = blockers.filter((blocker) => blocker.source === "Tasks").slice(0, 5);

  return (
    <section className="task-execution-workspace" aria-labelledby="task-execution-heading">
      <header className="task-execution-header">
        <div>
          <p className="vehicle-details-eyebrow">Project Execution</p>
          <h2 id="task-execution-heading">Task Execution Workspace</h2>
          {readiness?.currentStage && (
            <p className="task-execution-stage">
              Readiness gate: <strong>{readiness.currentStage}</strong>
              {readiness.nextStage ? ` → Next: ${readiness.nextStage}` : ""}
            </p>
          )}
        </div>
        {visibleTasks.some((t) => t.status !== "Complete" && t.status !== "Blocked") && (
          <button
            type="button"
            onClick={() => {
              visibleTasks
                .filter((t) => t.status !== "Complete" && t.status !== "Blocked")
                .forEach((t) => onUpdateTask(t.id, "status", "Complete"));
            }}
          >
            Mark visible non-blocked complete
          </button>
        )}
      </header>

      <div className="task-execution-summary" aria-label="Task summary">
        <article><span>Complete</span><strong>{summary.Complete}</strong></article>
        <article><span>In progress</span><strong>{summary["In Progress"]}</strong></article>
        <article><span>Blocked</span><strong>{summary.Blocked}</strong></article>
        <article><span>Remaining required</span><strong>{remainingRequired}</strong></article>
      </div>

      {activeBlockers.length > 0 && (
        <section className="task-execution-blockers" aria-labelledby="task-execution-blockers-heading">
          <h3 id="task-execution-blockers-heading">Task blockers</h3>
          <ul>
            {activeBlockers.map((blocker) => (
              <li key={blocker.id}>
                <strong>{blocker.title}</strong>
                <span>{blocker.reason}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="task-execution-controls">
        <label>
          Status
          <select aria-label="Filter tasks by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option value="All">All statuses</option>
            {CONVERSION_TASK_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
        <label>
          Category
          <select aria-label="Filter tasks by category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
            <option value="All">All categories</option>
            {CONVERSION_TASK_CATEGORIES.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
          </select>
        </label>
        <label>
          Priority
          <select aria-label="Filter tasks by priority" value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)}>
            <option value="All">All priorities</option>
            {TASK_PRIORITIES.map((priority) => <option key={priority} value={priority}>{priority}</option>)}
          </select>
        </label>
      </div>

      <div className="task-execution-add">
        <label htmlFor="task-execution-new-category">Add task to</label>
        <select
          id="task-execution-new-category"
          value={newTaskCategory}
          onChange={(event) => setNewTaskCategory(event.target.value)}
        >
          {CONVERSION_TASK_CATEGORIES.map((category) => (
            <option key={category.id} value={category.id}>{category.label}</option>
          ))}
        </select>
        <button type="button" onClick={() => onAddTask(newTaskCategory)}>Add task</button>
      </div>

      {groupedTasks.length === 0 ? (
        <p className="task-execution-empty">No tasks match the selected filters.</p>
      ) : groupedTasks.map((group) => (
        <section className="task-execution-group" key={group.id} aria-labelledby={`task-group-${group.id}`}>
          <h3 id={`task-group-${group.id}`}>{group.label}</h3>
          <div className="task-execution-list">
            {group.tasks.map((task) => (
              <article className={`task-execution-record task-execution-${task.status.toLowerCase().replaceAll(" ", "-")}`} key={task.id}>
                <header>
                  <div>
                    <strong>{task.title}</strong>
                    {task.required && <span className="task-required-label">Required</span>}
                  </div>
                  <span className={`task-priority task-priority-${task.priority.toLowerCase()}`}>{task.priority}</span>
                </header>

                <div className="task-execution-fields">
                  <label>
                    Status
                    <select aria-label={`${task.id} execution status`} value={task.status} onChange={(event) => onUpdateTask(task.id, "status", event.target.value)}>
                      {CONVERSION_TASK_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
                    </select>
                  </label>
                  <label>
                    Owner
                    <input aria-label={`${task.id} owner`} value={task.owner} onChange={(event) => onUpdateTask(task.id, "owner", event.target.value)} placeholder="Name or team" />
                  </label>
                  <label>
                    Due date
                    <input aria-label={`${task.id} due date`} type="date" value={task.dueDate} onChange={(event) => onUpdateTask(task.id, "dueDate", event.target.value)} />
                  </label>
                  <label>
                    Dependency
                    <select aria-label={`${task.id} dependency`} value={task.dependency} onChange={(event) => onUpdateTask(task.id, "dependency", event.target.value)}>
                      <option value="">No dependency</option>
                      {normalizedTasks.filter((candidate) => candidate.id !== task.id).map((candidate) => (
                        <option key={candidate.id} value={candidate.id}>{candidate.title}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Evidence
                    <select aria-label={`${task.id} linked evidence`} value={task.linkedEvidenceId} onChange={(event) => onUpdateTask(task.id, "linkedEvidenceId", event.target.value)}>
                      <option value="">No evidence linked</option>
                      {evidenceRecords.map((record) => (
                        <option key={record.evidenceId} value={record.evidenceId}>{record.requirementId} · {record.source.locator || "No locator"}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    BOM item
                    <select aria-label={`${task.id} linked BOM item`} value={task.linkedBomItemId} onChange={(event) => onUpdateTask(task.id, "linkedBomItemId", event.target.value)}>
                      <option value="">No BOM item linked</option>
                      {bom.map((item) => (
                        <option key={item.id} value={item.id}>{item.category}: {item.item}</option>
                      ))}
                    </select>
                  </label>
                </div>

                {task.dependency && (
                  <p className="task-execution-dependency">
                    Dependency: {normalizedTasks.find((candidate) => candidate.id === task.dependency)?.title || "Unknown task"}
                  </p>
                )}

                {task.id !== `task-${task.categoryId}`
                  && !DONOR_SURVEY_TASKS.some((surveyTask) => surveyTask.id === task.id) && (
                  <button type="button" className="task-execution-remove" onClick={() => onRemoveTask(task.id)}>Remove task</button>
                )}
              </article>
            ))}
          </div>
        </section>
      ))}

      {onNavigate && (
        <footer className="task-execution-actions">
          <button type="button" onClick={() => onNavigate("evidence")}>Review evidence</button>
          <button type="button" onClick={() => onNavigate("bom")}>Review BOM</button>
          <button type="button" onClick={() => onNavigate("report")}>Open package report</button>
        </footer>
      )}
    </section>
  );
}
