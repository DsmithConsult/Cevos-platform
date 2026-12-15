import React from "react";
import { BUILD_READINESS_STAGES } from "../services/conversionPackagePlanning.js";

const blockerIdForAction = (action) => action.blockerId
  ? `project-blocker-${action.blockerId.replace(/[^a-zA-Z0-9_-]/g, "-")}`
  : null;

function BlockerItem({ blocker }) {
  return (
    <li className="project-blocker" id={`project-blocker-${blocker.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`}>
      <div className="project-blocker-heading">
        <strong>{blocker.title}</strong>
        <span className={`project-blocker-priority project-blocker-priority-${blocker.priority.toLowerCase()}`}>
          {blocker.priority}
        </span>
      </div>
      <p><strong>Reason:</strong> {blocker.reason}</p>
      <p><strong>Impact:</strong> {blocker.impact}</p>
      <p><strong>Required action:</strong> {blocker.requiredAction}</p>
      <small>{blocker.source}{blocker.stage ? ` · ${blocker.stage}` : ""}</small>
    </li>
  );
}

/**
 * @typedef {object} ProjectStatusBlocker
 * @property {string} id
 * @property {string} title
 * @property {string} reason
 * @property {string} impact
 * @property {string} requiredAction
 * @property {string} priority
 * @property {string} source
 * @property {string} [stage]
 *
 * @typedef {object} ProjectStatusReadiness
 * @property {string} currentStage
 * @property {string|null} nextStage
 * @property {string[]} requirementsToAdvance
 * @property {ProjectStatusBlocker[]} advancementBlockers
 * @property {ProjectStatusBlocker[]} blockingItems
 * @property {boolean} canAdvance
 * @property {string[]} missingRequirements
 * @property {{title: string, action: string, reason: string, blockerId: string|null}[]} recommendedActions
 *
 * @param {{readiness: ProjectStatusReadiness, blockers?: ProjectStatusBlocker[], onAdvance?: () => void}} props
 */
export default function ProjectStatusCard({ readiness, blockers = [], onAdvance }) {
  const stageIndex = Math.max(0, BUILD_READINESS_STAGES.indexOf(readiness.currentStage));
  const visibleBlockers = blockers.slice(0, 3);
  const remainingBlockers = blockers.slice(3);
  return (
    <section className="project-status-card" aria-labelledby="project-status-heading">
      <div className="project-status-heading">
        <div>
          <p className="vehicle-details-eyebrow">Readiness Workflow</p>
          <h2 id="project-status-heading">Project Status</h2>
        </div>
        <span className="project-stage-count">Stage {stageIndex + 1} of {BUILD_READINESS_STAGES.length}</span>
      </div>
      <dl className="project-status-summary">
        <div><dt>Current Stage</dt><dd>{readiness.currentStage}</dd></div>
        <div><dt>Next Stage</dt><dd>{readiness.nextStage || "Complete"}</dd></div>
        <div><dt>Blocking Next Stage</dt><dd>{readiness.advancementBlockers.length}</dd></div>
        <div><dt>Project-Wide Open Items</dt><dd>{blockers.length}</dd></div>
      </dl>
      {readiness.nextStage && (
        <section className="project-readiness-requirements" aria-labelledby="readiness-requirements-heading">
          <h3 id="readiness-requirements-heading">Requirements To Advance</h3>
          {readiness.requirementsToAdvance.length
            ? <ul>{readiness.requirementsToAdvance.map((requirement) => <li key={requirement}>{requirement}</li>)}</ul>
            : <p>No additional requirements are defined for this transition.</p>}
          {readiness.missingRequirements.length > 0 && (
            <p className="project-requirements-open">
              Still open: {readiness.missingRequirements.join("; ")}.
            </p>
          )}
        </section>
      )}
      <section className="project-recommended-actions" aria-labelledby="project-next-action-heading">
        <h3 id="project-next-action-heading">What Should I Do Next?</h3>
        {readiness.recommendedActions.length ? (
          <ol>{readiness.recommendedActions.map((action) => (
            <li key={action.blockerId || action.title}>
              {action.blockerId && blockerIdForAction(action) ? (
                <a href={`#${blockerIdForAction(action)}`}>{action.action}</a>
              ) : <span>{action.action}</span>}
              <p>{action.reason}</p>
            </li>
          ))}</ol>
        ) : <p>No actions are recommended.</p>}
      </section>
      {blockers.length > 0 ? (
        <section className="project-blocker-center" aria-labelledby="active-blockers-heading">
          <h3 id="active-blockers-heading">Active Blockers</h3>
          <p>Project Blocker Center · showing highest-priority items first.</p>
          <ul>{visibleBlockers.map((blocker) => <BlockerItem blocker={blocker} key={blocker.id} />)}</ul>
          {remainingBlockers.length > 0 && (
            <details>
              <summary>Show {remainingBlockers.length} more blockers</summary>
              <ul>{remainingBlockers.map((blocker) => <BlockerItem blocker={blocker} key={blocker.id} />)}</ul>
            </details>
          )}
        </section>
      ) : <p className="project-blockers-clear">No active blockers for this project.</p>}
      {readiness.nextStage && (
        <button type="button" disabled={!readiness.canAdvance} onClick={onAdvance}>
          Advance to {readiness.nextStage}
        </button>
      )}
    </section>
  );
}