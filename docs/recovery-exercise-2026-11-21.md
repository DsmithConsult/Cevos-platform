# Local recovery exercise: 2026-11-21

## Executive summary

A synthetic, disposable PostgreSQL-to-PostgreSQL recovery exercise completed.
The recovered API authenticated an MFA-enrolled user and returned the expected
project, revisions, traceability, completion and compatibility data. Selected
project, provisioning and MFA audit events were present. The observed local
recovery-point age was **0.322 seconds** and the local validation time was
**8.175 seconds**.

These are measurements of one local rehearsal, **not production RPO or RTO**.
There is no designated staging or production deployment, backup schedule,
approved backup store or authorized recovery target. No live outage or
traffic cutover occurred. Installer Beta and Fleet Pilot remain **no-go**.

## Environment and backup

| Item | Exercise setup |
|---|---|
| Primary | Disposable PostgreSQL 16 container and a separate local API process using the current Debug build in Development mode. Identity, project data and audit tables were in the same PostgreSQL database. |
| Target | A second disposable PostgreSQL 16 container and a separate local API process. Each database had its own container storage and database administrator role. There was no production deployment or production access. |
| Isolation | Database and API ports were bound to localhost. Both containers used the local Docker host; this was not a test of production network isolation. |
| Source database size | 9,133,079 bytes, measured after creating the test data and marker. |
| Backup | `pg_dump` custom-format archive to a temporary local file; restored using `pg_restore --exit-on-error`. Owner and ACL restoration were omitted. The temporary archives were removed after the exercise. |
| Frequency | One baseline and one post-test-data backup during this exercise; no operational schedule exists. |
| Configuration | Both APIs received the same temporary MFA and JWT keys through local process configuration. Secret-manager access and separate key recovery were not exercised. |

The database accounts were privileged disposable test accounts, not
production-grade least-privilege runtime, backup or recovery roles. The backup
did not include PostgreSQL cluster-global roles or restore grants and
ownership. No deployment, network policy or secret management control is
approved by this test.

## Timeline and measurements

All timestamps are UTC on 2026-11-21.

| Event | Time or result |
|---|---|
| Baseline backup start | 03:40:10.761471 |
| Baseline backup completion | 03:40:11.116742; 0.355 s; 68,649 bytes |
| Latest recovered test marker | 03:40:16.328055 |
| Recovery backup start | 03:40:16.469593 |
| Recovery backup completion | 03:40:16.650057; 0.181 s; 72,070 bytes |
| Simulated loss declared | 03:40:16.650134 |
| Restore start, after starting target database | 03:40:20.366962 |
| Restore completion | 03:40:20.822709; 0.456 s |
| Authenticated recovery checks completed | 03:40:24.825285 |
| Observed local recovery-point age | 0.322 s: simulated loss minus the recovered marker timestamp |
| Observed local validation time | 8.175 s: simulated loss to completion of recovery checks, measured with a monotonic clock |

The marker was timestamped by PostgreSQL when inserted immediately before the
backup and was confirmed present in the restored database. No further source
application writes were deliberately made before the simulated loss. This
measures the age of a known recovered marker, not a backup schedule, worst-case
data loss, PITR capability or production RPO. The interval includes target
database startup, restore, target API startup and checks; it excludes incident
detection, infrastructure procurement, real traffic cutover and service
monitoring, so it is not production RTO.

## Recovery validation checklist

- [x] Created a baseline backup before adding the synthetic validation data.
  Baseline creation succeeded; only the later backup was restore-tested.
- [x] Provisioned synthetic users, enrolled MFA, and created an owned project
  with two revisions, one traceability record, one completion record and
  compatibility review data through the application.
- [x] Created a fresh backup after the test data and simulated loss without
  stopping or deleting any production system.
- [x] Restored into a separate PostgreSQL instance and started a separate API.
- [x] Authenticated the restored engineer with password and TOTP using the
  restored MFA state and matching temporary encryption key.
- [x] Verified the owner could load the project and a different viewer could
  not; checked both revision snapshots and the updated evidence.
- [x] Verified restored completion and compatibility payloads, and database
  counts for projects, versions, traceability, completion and reviews.
- [x] Verified expected project-save, revision and evidence audit event types,
  two provisioning events and two MFA enrollment events were present. This
  was not a complete audit-history reconciliation.
- [x] Stopped the disposable API processes and removed the test containers and
  temporary backup files.
- [ ] Restore and authenticate against an authorized production-like deployment
  with managed secrets, production-equivalent roles, grants and network rules.
- [ ] Test real backup retention, PITR, isolated key recovery, cutover and
  monitoring; reconcile complete audit history and record production-like RPO
  and RTO.

## Risks and remediation

| Risk | Remediation |
|---|---|
| No designated environment, schedule or operational recovery owner | Provision a staging or production-like primary and separate isolated recovery target; approve the recovery owner, runbook, backup frequency, retention and storage. |
| Local timing omits detection and cutover | Run a controlled full-service exercise, include detection and cutover, and measure against the proposed RPO of 24 hours and RTO of 4 hours. |
| Database owner, role and ACL recovery not validated | Define separate least-privilege runtime, migration, backup and recovery roles; test cluster-global role, grant and ownership recovery without weakening audit controls. |
| MFA key and configuration recovery not validated | Use approved secret management and independently test retrieval of the matching key and configuration without exposing secrets in the report. |
| No PITR or audit-stream reconciliation | Configure and test WAL retention/PITR and protected audit export; reconcile the complete restored audit history. |
| No external assessment | Obtain an independent assessment and triage its findings before Fleet Pilot. |

## Release impact and next action

This rehearsal improves confidence in basic backup and authenticated restore
mechanics only. Production recovery metrics remain **unverified**, and neither
Installer Beta nor Fleet Pilot exit criteria are met.

The highest-priority next action is to provision and authorize a
production-like primary and an isolated recovery target for a full exercise.
