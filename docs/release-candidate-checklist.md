# v0.4.0 Release Candidate Checklist

This checklist defines the current release boundary for C-EVOS. A passing software check does not establish engineering approval, physical fitment, safety, or production operational readiness.

## Software Validation

- [x] Frontend service and catalog tests pass: 145 passed in the current local Node test phase.
- [x] Frontend UI tests pass in the serialized release run (`npm test -- --runInBand`).
- [x] Readiness TypeScript typecheck passes.
- [x] Frontend production build passes.
- [x] Backend API tests pass: 39 passed, 0 skipped with the disposable PostgreSQL CI database.
- [x] Backend API build passes.
- [x] Diff whitespace validation passes.
- [x] CI runs frontend tests/build, PostgreSQL-backed backend tests/build, and diff whitespace validation.
- [x] Local container stack builds and serves frontend, API health, and vehicle catalog over HTTP.
- [ ] Independent review of release changes is complete.

## Evidence Reconciliation

- The PostgreSQL-backed backend result is **39 passed, 0 skipped, 0 failed**;
  CI provides PostgreSQL 16 on an isolated test database and sets
  `CEVOS_TEST_DATABASE` for the backend test step.
- The current serialized frontend release run (`npm test -- --runInBand`)
	completed successfully: Node tests, UI Vitest tests, and readiness typecheck
	all passed. The Node phase reports **145 passed, 0 failed**.
- Generated Vitest output is excluded from the candidate and is not release
	evidence. The test command no longer runs `procurement.test.js` twice.

## Product Scope

- [x] Vehicle, battery, motor, BOM, task, evidence, report, and revision workflows are available.
- [x] Donor survey tasks are revisioned and can link existing evidence records.
- [x] CAD preparation is donor-agnostic and revision-pinned.
- [x] CAD export is explicitly planning-only and sets `fitmentClaim` to `false`.
- [x] Missing donor geometry, component identity, and evidence are visible.
- [ ] Donor-specific geometry, mounting, and fitment validation remain intentionally out of scope until a donor exists.

## Security and Operations

- [x] Local transport/authentication/security tests exist and pass where configured.
- [ ] Production TLS edge and trusted-proxy behavior are tested in the intended environment.
- [ ] Managed secrets, key rotation, and MFA recovery are verified operationally.
- [ ] Runtime, migration, backup, recovery, and audit identities are separated.
- [ ] Encrypted backup schedule and retention are approved.
- [ ] Isolated timed restore/PITR exercise is completed against the intended deployment.
- [ ] RPO/RTO are measured and recorded.
- [ ] Monitoring, alerting, incident response, and rollback runbooks are approved.
- [ ] Independent security assessment is complete and release-blocking findings are closed.
- [ ] Deployment workflow is configured for an approved provider-neutral target; the current manual workflow intentionally fails closed.

## Release Decision

The current evidence supports a **local internal v0.4.0 release candidate**, not a public release, installer beta, fleet pilot, or engineering-approved conversion package. The highest-value operational gate is an owned, isolated, timed backup/PITR restore in the intended deployment environment.

## Operational Gate Inputs

- Intended restore target: **Provider-neutral production-like environment** (selected for the next exercise).
- Operational owner: **Platform Operations**.
- Restore execution: **Blocked until Platform Operations confirms access, backup retention, and recovery evidence responsibilities**.

## Access Readiness

| Access need | Account/team | Required scope | Status |
|---|---|---|---|
| Operational recovery | Platform Operations | Backup, isolated restore, recovery validation, and runbook evidence | Owner assigned; target access pending |
| Release oversight | Requester account | Deployment status, backup evidence, restore results, logs, and release artifacts | Account identifier and grant pending |

Access must use the approved identity and deployment systems. Do not place passwords,
tokens, database connection strings, or recovery secrets in this repository or chat.
