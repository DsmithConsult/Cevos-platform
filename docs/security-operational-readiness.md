# Security and Operational Readiness Review

Review date: 2026-11-21. Scope: the current, uncommitted worktree, not a released
artifact or a deployed environment. This is a code-level review and an isolated
recovery rehearsal, not an independent penetration test, compliance certification,
or approval for live customer data. No engineering calculations were changed.

## Executive decision

**No-go for installer beta, fleet pilot, and public release.** Identity, owner
checks, revisions, transactional audit events and TOTP MFA for administrators
and engineers exist, but production MFA operations, deployment controls,
protected audit retention, operational backups, and measured recovery have
not been demonstrated. A private internal demo with synthetic data may proceed
only under the controls in the release matrix. Design targets in this document
are not achieved service-level commitments.

## Current evidence

### Candidate reconciliation (2026-12-14)

- The current serialized frontend release run (`npm test -- --runInBand`)
  completed successfully: the Node phase passed 145 tests with no failures, UI
  Vitest tests passed, and the readiness TypeScript typecheck passed.
- The provider-neutral Docker Compose package builds successfully. A local smoke
  test returned HTTP 200 for `/`, `/health`, and `/api/vehicles`, and PostgreSQL 16
  passed its health check with project/Identity/MFA migrations applied.
- The current PostgreSQL-backed backend run reports 39 passed, 0 skipped, and
  0 failed against PostgreSQL 16. CI now provisions an isolated `cevos_test`
  database and sets `CEVOS_TEST_DATABASE` for the backend test step.
- The tracked Vitest result was generated output containing a stale
  `CadPreparationWorkspace` failure and has been removed from the candidate.
  The frontend test command also no longer lists `procurement.test.js` twice.

- [Identity and JWT configuration](../backend/Cevos.Api/Program.cs) sets a
  five-attempt, 15-minute lockout and an in-process per-IP login limiter. The
  default ASP.NET Identity password policy is used: at least six characters,
  one digit, one lowercase letter, one uppercase letter, one non-alphanumeric
  character and one unique character. No stronger project-specific policy is
  configured. JWTs validate signing key, HS256 algorithm, issuer,
  audience, lifetime, security stamp, lockout, and current database roles.
- [Login and provisioning](../backend/Cevos.Api/Endpoints/IdentityEndpoints.cs)
  issue 15-minute tokens and reserve user provisioning for administrators.
  Tokens have no refresh flow. [Project routes](../backend/Cevos.Api/Endpoints/ProjectEndpoints.cs)
  enforce roles and ownership. Administrators can access all projects; the
  organization tables do **not** implement tenant isolation or organization sharing.
- [MFA service](../backend/Cevos.Api/Data/MfaService.cs) enforces TOTP
  for administrators and engineers, encrypts authenticator secrets with a
  configured key, hashes random single-use recovery codes, and records
  transactional MFA events. [MFA tests](../backend/Cevos.Api.Tests/MfaIntegrationTests.cs)
  cover enrollment, replay, lockout, recovery, role changes and audit rollback
  against a disposable PostgreSQL instance. This does not establish operational
  enrollment identity proofing, key lifecycle or an independent review.
- [Project persistence](../backend/Cevos.Api/Data/PostgreSqlProjectRepository.cs)
  writes saves, revisions, and evidence-change audit records transactionally.
  The [audit migration](../backend/Cevos.Api/Migrations/005_AddAuditHistory.sql)
  adds owner-transfer details, provisioning events and database triggers that
  reject audit update, delete and truncate. A database owner or superuser can
  bypass those triggers; separately controlled immutable retention is not in
  place. Evidence verification is user attestation, not independent validation.
- After the MFA changes, 39 backend tests passed with PostgreSQL, including
  MFA, ownership/provisioning audit rollback, migration compatibility, deletion
  auditing and trusted-proxy transport tests. The full frontend run passed
  111 unit tests and 21 UI/API tests. Default and PostgreSQL-mode production
  builds passed with a chunk-size warning. These results do not prove
  deployment security.
- This review performed a synthetic PostgreSQL 16 `pg_dump`/`pg_restore`
  rehearsal in a disposable container. Assertions passed for project data,
  owner, two revisions, evidence, completion, review, audit event, and user-role
  relationship. The container was removed. This was not a production backup,
  PITR, credential/login, full application recovery, or timed RPO/RTO test.
- The requested designated deployment recovery exercise is **blocked**:
  no deployment, approved isolated restore destination, or backup method was
  supplied. Consequently production RPO and RTO are **not measured**.
- A later [local recovery exercise](recovery-exercise-2026-11-21.md) restored
  synthetic data to a separate disposable PostgreSQL instance and validated
  MFA and project access. Its 0.322-second marker age and 8.175-second local
  validation time are not production RPO or RTO and do not close this gate.
- [CI](../.github/workflows/ci.yml) runs frontend and backend tests and provides
  a disposable PostgreSQL 16 `cevos_test` database through
  `CEVOS_TEST_DATABASE`; it does not provide production infrastructure evidence.
  The
  [deployment workflow](../.github/workflows/deploy.yml) is a provider-neutral
  placeholder, not a deployment pipeline. No cloud provider is a release prerequisite.
  Repository inspection does not establish external
  infrastructure or operational controls.

## Security review findings

The severity below describes the specific reviewed finding; the threat matrix
separately scores scenario risk if exposed. File line references correspond to
the reviewed worktree and can shift.

| ID | Severity | Finding and evidence | Recommendation |
|---|---|---|---|
| F1 | Medium | **Remediated in the worktree:** [project deletion](../backend/Cevos.Api/Data/PostgreSqlProjectRepository.cs#L170) now writes an actor-identified event in the same transaction; an integration test verifies rollback. Existing cascading deletion of revisions and evidence remains unchanged. | Establish retention and independently protected audit storage; test operational recovery. |
| F2 | Medium | **Remediated in the worktree:** [owner assignment](../backend/Cevos.Api/Data/PostgreSqlProjectRepository.cs) records previous and new owners, actor, time, reason and revision in the same transaction. Tests cover history, rollback and ordinary mutation attempts. Legacy events retain missing fields. | Protect audit history against privileged database operators with independently controlled retention and monitor for missing events. |
| F3 | Medium | **Application mitigated; deployment unverified:** the [local launch profile](../backend/Cevos.Api/Properties/launchSettings.json) remains HTTP in Development. Outside Development, [application startup](../backend/Cevos.Api/Program.cs) requires trusted proxy IPs, rejects non-HTTPS requests and adds HSTS. | Configure and test the actual TLS edge, trusted proxy headers, network isolation and certificate policy. |
| F4 | Medium | **Remediated for successful provisioning in the worktree:** [administrator provisioning](../backend/Cevos.Api/Endpoints/IdentityEndpoints.cs) writes actor, target, role, source and timestamp in the creation transaction. A test forces audit failure and verifies user creation rolls back. | Monitor unsuccessful attempts and export security events to separately protected storage. |

Review also identified gaps requiring validation, not proven exploitable defects:
tests do not establish altered/expired JWT rejection, role revocation under
database failure, lockout recovery, deployed CORS/TLS, or proxy-aware throttling.
Nested project JSON does not have a documented comprehensive size/schema limit;
the import path can throw uncaught exceptions for malformed revision history.
Validate request size, depth, malformed payload handling, and safe production
error responses; deployed error disclosure has not been verified. Password
recovery and a process for loss of all MFA recovery codes do not exist. The local rate limiter
is not a distributed edge control. Signing out clears the browser token but does
not revoke a copied token before expiry or a security-stamp change.

## OWASP and ASVS-oriented review

This is a targeted code review, not a complete OWASP test, independently
performed assessment, penetration test, ASVS level determination, or
certification. Deployment controls cannot be verified from this worktree.

| OWASP Top 10 (2021) area | Repository-specific observation / next verification |
|---|---|
| A01 Broken access control | Project roles and ownership checks exist; test every route, concurrency path and cross-organization boundary. Organization isolation is not implemented. |
| A02 Cryptographic failures | JWT signing and HTTPS enforcement exist; real TLS, secret storage, rotation, backups and key recovery are unverified. |
| A03 Injection | Project SQL uses parameterized commands; nested project inputs, size limits and error paths need further adversarial tests. |
| A04 Insecure design | TOTP and recovery codes exist, but initial enrollment relies on password alone; a verified enrollment process is absent and administrators have global project access. |
| A05 Security misconfiguration | Proxy trust requires explicit configuration; external isolation, header overwriting, CORS and HSTS remain deployment checks. |
| A06 Vulnerable and outdated components | No dependency vulnerability scan or patch-policy evidence was established in this review. |
| A07 Identification and authentication failures | Password lockout, short-lived JWTs and TOTP for privileged roles exist; distributed throttling, verified enrollment, password recovery and stronger password-policy review remain open. |
| A08 Software and data integrity failures | Revision and audit transactions exist; database administrators can bypass audit triggers, and build/deployment provenance is unverified. |
| A09 Security logging and monitoring failures | Successful project and provisioning events exist; independently protected log export, failed-auth/provisioning monitoring and alerts are unverified. |
| A10 Server-side request forgery | No specific server-side URL-fetch vulnerability was established in the reviewed paths; assess all outbound request paths and deployment egress separately. |

| Relevant ASVS control objective | Assessment |
|---|---|
| Authentication, MFA and recovery | **Partial:** TOTP and recovery codes exist for administrators and engineers; password recovery, verified first enrollment and all-code-loss recovery are absent. |
| Session management | **Partial:** 15-minute JWTs, stamp and role checks exist; copied tokens survive logout until expiry or stamp change. |
| Access control and tenancy | **Partial:** owner and role checks exist; no tenant isolation, independent authorization assessment or exhaustive negative tests. |
| Data protection and cryptography | **Unverified:** production transport, secret manager, rotation, at-rest protection and key recovery have not been tested. |
| Validation and error handling | **Partial:** top-level input checks exist; nested project validation, safe production errors and resource limits need testing. |
| Logging, monitoring and operations | **Open:** database audit triggers are not immutable against privileged operators; external logs, alerts and measured recovery remain unverified. |

## Threat matrix

Threat risk is an estimated deployment scenario, not a CVSS score or a measured
likelihood. Likelihood (L) and impact (I) are 1–5; score = L × I: 1–4 low,
5–9 medium, 10–16 high, 17–25 critical. Scores assume an attempted beta without
the additional controls below; actual deployment architecture may change them.

| Threat | Existing control / gap | L × I | Mitigation required |
|---|---|---:|---|
| Credential stuffing | Password lockout, TOTP for privileged roles and local per-IP limiter; other roles lack mandatory MFA and distributed rate control. | 4 × 4 = 16 | Complete beta-wide MFA policy, edge limits and alerts; monitor targeted accounts. |
| Password spraying and lockout abuse | Per-account lockout and per-IP limit; distributed sources can evade local limits or lock out accounts. | 4 × 3 = 12 | Distributed edge rate limits, detection, incident playbook and safe recovery. |
| Session fixation | JWT issued after password authentication; no refresh-token flow. | 2 × 3 = 6 | Test session transitions and token replacement; never accept attacker-selected session identifiers. |
| Token theft or replay | In-memory bearer token and 15-minute expiry; browser compromise or unprotected transport can expose it. | 4 × 4 = 16 | TLS, endpoint isolation, browser hardening, MFA, short token life and security-stamp revocation procedure. |
| Refresh-token abuse | No refresh tokens are implemented. | 1 × 3 = 3 | Retain absence until a separately reviewed rotation, replay detection and revocation design exists. |
| Horizontal escalation / project visibility | Ownership filtering and transaction-level checks exist; users must still be individually assigned. | 3 × 4 = 12 | Run cross-user tests for every route, import, ownership change and concurrency race. |
| Vertical escalation | Route roles and current role reloading exist; administrator has global access. | 3 × 5 = 15 | Least-privilege provisioning, MFA for administrators, access review and negative tests. |
| Cross-organization access | Organization-based isolation is not implemented; global administrators can access all projects. | 4 × 5 = 20 | No shared multi-tenant pilot; use separately isolated deployments/data until tenant isolation is designed and tested. |
| Revision tampering | Revision snapshots and conflict checks exist, but database privileges and independent immutability are not established. | 3 × 4 = 12 | Separate DB roles, restricted writes, off-system backups and independent integrity monitoring. |
| Audit-log tampering or deletion gaps | Transactional events and append-only triggers exist in the same database; privileged database operators can bypass them, and older transfers lack owner details. | 4 × 4 = 16 | Restrict privileged access, export to separately administered immutable retention and alert on gaps. |
| Evidence tampering | Owner-authorized project updates can change evidence; event tracking is not independent validation. | 3 × 4 = 12 | Preserve revision history, protect logs, review evidence changes and retain source references separately. |
| Database outage | Database-backed projects and Identity depend on PostgreSQL; service health endpoint alone is not DB readiness. | 3 × 4 = 12 | Monitor dependencies, alert, restore and test recovery; do not imply local mode is a synchronized failover. |
| API outage | Deployment, monitoring and failover are not established in repository. | 3 × 3 = 9 | Health monitoring, alerting, staged deployments, rollback and measured recovery. |
| Corrupt migration | SQL migrations are manually applied; rollback files are incomplete and earlier APIs lack authorization. | 3 × 5 = 15 | Back up first, rehearse on a copy, verify migration ledger/checksums and restore rather than guessing a down migration. |
| Failed deployment | Deployment workflow is a placeholder; rollback path is unproven. | 3 × 4 = 12 | Versioned artifacts, staged rollout, schema compatibility test, secured rollback and restore rehearsal. |

## Backup and recovery plan

### Targets and responsibilities

- Proposed initial **RPO ≤ 24 hours** and **RTO ≤ 4 hours**, measured from
  incident/data-loss point and service-disruption start respectively. Obtain
  service-owner acceptance before treating them as commitments.
- The operations owner must be named before beta; they own backup alerts,
  restore access, incident coordination, evidence, and the recovery test record.
- Protect project payloads, Identity tables and hashes, roles, project versions,
  traceability, completion, reviews, audit events, catalog tables, sequences,
  database configuration, migration versions and required database roles/grants.
  Browser-local projects are **not** covered by PostgreSQL backups; require
  explicit import or a separately approved local-data process.

### Backup design

1. Use managed PostgreSQL automated backups or documented base backups plus
   continuously archived WAL for point-in-time recovery. A logical `pg_dump`
   alone cannot provide PITR. Verify the provider's recovery window and WAL
   continuity, including after failover.
2. Take at least daily encrypted backups; schedule more frequently than 24 hours
   so backup duration and failures do not consume the entire RPO. Alert on
   missing jobs, failed WAL archival, inaccessible keys, and latest recoverable
   point approaching the 24-hour limit. Define retention and storage region
   with the data owner.
3. Keep encrypted, access-controlled copies in an independently administered
   account or storage boundary with immutable retention. Test key and access
   recovery; do not embed credentials or secret values in backup manifests.
   Record application artifact version, configuration references, schema
   migrations/checksums, database version, backup time, and restore procedure.
4. Back up non-secret configuration and deployment definitions separately.
   Recover secrets from versioned secret-manager entries with audited access;
   separately escrow and test the provider/key recovery process. A database-only
   logical dump does not include cluster-wide roles or external configuration.

### Restore and rollback runbook

1. Declare the incident, restrict writes, identify the latest safe recovery point,
   preserve relevant logs, and authorize an isolated restore target. Never restore
   over the live database as a test.
2. Restore the selected base backup and WAL to the chosen point, or restore a
   logical backup when PITR is unavailable. Recreate required roles/grants and
   recover configuration and secrets under least privilege.
3. Deploy the matching, security-enforcing application artifact in isolation.
   Check migration state and schema compatibility before allowing access. Do
   not roll back to an older unauthenticated API or expose an unverified restore.
4. Check project counts and representative payloads, ownership and roles,
   revisions, evidence, completion, reviews, audit events, and sequences;
   exercise sign-in, authorization, project save/load and version history with
   non-destructive test data. Reconcile the external audit stream and record the
   confirmed data-loss window.
5. After owner approval, route traffic to the verified service, monitor, and
   document actual detection-to-service RTO and latest-recoverable-data RPO.
   If a migration is incompatible, restore a known-good backup with its matching
   artifact rather than assuming a down migration is safe.

For an authorized exercise, record the simulated incident cutoff and the time
of the latest verified committed marker present in the recovered data; the
difference is the observed RPO. Measure RTO from the declared service-disruption
time to completion of authenticated application, project, revision and audit
checks on the restored service. Include detection, provisioning and cutover;
report the actual values and any untested steps, not the targets.

Before beta, rehearse end-to-end on isolated infrastructure and repeat at least
quarterly and after material schema changes. The test must exercise secret
access, full application startup, representative data and authorization, and
measure the proposed targets. A 4-hour planning budget is: detect/declare
30 min, provision/restore 120 min, validate 60 min, cutover 30 min. This is
only a budget, not measured evidence.

## Deployment hardening guide

- Terminate HTTPS at an approved reverse proxy/load balancer; prefer TLS 1.3,
  allowing TLS 1.2 only if required by documented client compatibility. Deny
  direct external access to the API and database. Redirect or reject external
  HTTP without accepting credentials over it. Enable HSTS on the HTTPS edge
  after verifying certificate, domain, and rollback readiness; protect the
  proxy-to-API hop with TLS or an explicitly controlled private boundary.
- Outside Development the API requires `ReverseProxy__KnownProxies__0` and
  optional additional numbered exact proxy IPs. It accepts forwarded protocol
  only from those addresses, rejects non-HTTPS requests, and emits HSTS on
  HTTPS responses. The proxy must strip or overwrite client-supplied forwarding
  headers; network policy must prevent bypass. The implementation and tests do
  not prove that the intended deployment satisfies these prerequisites.
- Configure exact CORS origins, not wildcards; CORS is not authentication.
  Apply distributed rate limits at the edge for login and expensive endpoints,
  body-size/time limits, and alerting. WAF policies must be tested with actual
  API requests and must not be treated as a substitute for authorization.
  Trust forwarded client IP/headers only from known proxies; verify the current
  application's rate limiter behavior behind the chosen proxy.
- Choose AWS Secrets Manager, HashiCorp Vault, or another approved managed secret store according to
  hosting; use workload identity, least privilege, audit, rotation and a
  tested recovery path. No checked-in credentials or plaintext secret files.
  Where application configuration requires environment injection, restrict
  process access and logging and recognize that values exist in process memory.
  Rotate JWT keys with a planned invalidation procedure.
- Use separate deployment, migration, runtime, backup and audit identities.
  Restrict PostgreSQL network access and runtime privileges; retain protected,
  centralized logs without passwords, bearer tokens or complete sensitive
  project payloads. Validate server errors do not reveal internal details.
- Require monitoring for login abuse, authorization failures, elevated access,
  availability, DB capacity, backup freshness, WAL archival, restore failures,
  and audit export. `/health` is a liveness response, not proof of DB or
  authenticated project readiness.

### Proxy deployment checklist

- [ ] Record the deployed proxy IPs and configure `ReverseProxy__KnownProxies__0`
      and additional exact addresses; verify startup rejects missing or invalid values.
- [ ] Verify the proxy overwrites client-supplied `X-Forwarded-Proto`, blocks
      direct API access, enforces TLS and has valid certificates.
- [ ] Send a spoofed forwarded-protocol header from an untrusted source and
      confirm rejection. Verify HTTPS responses include HSTS on the real host.
- [ ] Verify external HTTP is rejected or redirected at the edge without
      accepting credentials. The non-Development API itself returns HTTP 400,
      not a redirect; redirect behavior at the edge is not verified.
- [ ] Verify the edge rate limiter uses the real client IP. The API accepts
      forwarded protocol only, not forwarded client IP.

The local [transport tests](../backend/Cevos.Api.Tests/TransportSecurityTests.cs)
cover the API's trust list, spoof rejection, HTTP 400 and HSTS; they do not
test a real proxy, TLS termination, or network policy.

## MFA implementation and remaining controls

Administrators and engineers receive a five-minute, single-use enrollment or
verification challenge after password authentication. The challenge cannot
authorize project APIs. TOTP completion issues a 15-minute JWT marked as
MFA-verified; current roles, security stamp and MFA status are checked for
project requests. Initial enrollment returns ten one-time recovery codes.
Password plus a recovery code starts replacement enrollment, revokes prior
sessions, blocks the old authenticator during recovery, and replaces all
remaining recovery codes upon completion.

Authenticator secrets are AES-GCM encrypted with the configured, stable
`Mfa__EncryptionKey`; challenge tokens and recovery codes are stored as hashes.
Successful steps cannot be replayed, five failed MFA attempts cause a
15-minute per-user lock, and MFA audit events are written transactionally.
See [backend setup](../backend/Cevos.Api/README.md) for deployment and recovery
instructions and [integration tests](../backend/Cevos.Api.Tests/MfaIntegrationTests.cs)
for the tested scenarios.

**Remaining beta gates:** initial enrollment relies on the password alone, so a
stolen password can enroll the first device. Establish independently verified
provisioning. Installer, fleet and viewer roles currently have no mandatory MFA
enrollment path, whereas this release plan requires MFA for all beta and pilot
users. No supported process exists when every recovery code is lost. MFA key
rotation, cross-replica key distribution and key recovery are not implemented or
operationally tested. Distributed rate limiting, notification, independent
security assessment and phishing-resistant MFA assessment remain open.

## Release gate matrix

All stages require explicit named owner approval, synthetic/unverified engineering
data labeling, and no representation that output constitutes safety approval.
Any unmet mandatory control or failed test is **no-go**; risk acceptance cannot
substitute for a listed mandatory gate.

| Stage | Required controls | Required testing | Required documentation | Current decision |
|---|---|---|---|---|
| Alpha | Isolated development environment, synthetic data, least-privilege access, no public exposure. | Frontend/backend tests; PostgreSQL persistence and AuthN/AuthZ integration tests for the candidate. | Known limitations, setup and test results. | Conditional go only if environment isolation and candidate-specific tests are evidenced; not verified here. |
| Internal demo | Alpha plus trusted private access, explicit demo accounts and restricted database/network access. | Sign-in, owner isolation, basic save/load and revision smoke test on the demo environment. | Demo access list, engineering disclaimer and incident contact. | Conditional go with synthetic data only after environmental controls are verified. |
| Installer beta | Demo plus HTTPS/HSTS verified at edge, MFA, protected audit retention, managed secrets, distributed throttling, operational monitoring and tested backup/restore meeting RPO/RTO. | Independent security review and remediation; complete AuthN/AuthZ negatives; restore drill; deployment and rollback rehearsal. | Named operator, access review, incident and recovery runbooks, installer terms and data handling. | **No-go**: controls and recovery targets not demonstrated. |
| Fleet pilot | Beta plus approved customer/data agreements and a tested isolation model. No shared multi-tenant use without enforced tenant boundaries. | Cross-customer isolation and administrator access tests; load, disaster recovery and incident exercises. | Pilot scope, data ownership/retention, support and access procedures, signed risk approval. | **No-go**: tenant isolation and pilot controls not established. |
| Public release | Pilot plus supported identity/recovery operations, phishing-resistant MFA assessment, production SLOs, security monitoring and response, compliance review, supported release process. | Independent penetration test and closure of release-blocking findings; load, failover, backup/PITR and rollback tests. | Public security and privacy policy, support commitments, compliance and release approvals. | **No-go**: public operations, assurance and governance not established. |

## Open risks register

| ID | Risk | Priority | Owner to assign | Exit evidence |
|---|---|---|---|---|
| R1 | No proven operational backup, PITR, or RPO/RTO | High | Operations | Encrypted backup/WAL monitoring and timed isolated full restore. |
| R2 | MFA rollout and recovery controls incomplete | High | Identity/security | Independently reviewed MFA, verified first enrollment, beta-wide enforcement, managed key lifecycle and all-code-loss recovery. |
| R3 | No organization isolation; administrator is global | High | Architecture | Separate environments or implemented and independently tested tenancy. |
| R4 | Privileged database operators can bypass audit triggers; old owner events lack details | High | Security/data | Separately controlled immutable audit export and verification; document historical gaps. |
| R5 | Edge TLS, proxy behavior, WAF and distributed limiting unproven | High | Operations/security | Environment-specific configuration, negative tests and monitoring. |
| R6 | Placeholder deployment and unsafe legacy API rollback | High | Release engineering | Versioned secure artifacts, tested deploy/restore and rollback runbooks. |
| R7 | Missing systematic JWT, error, payload and security-negative tests | Medium | QA/security | Automated tests and independent review with documented results. |
| R8 | Expired browser session retains unsaved build visibly in memory; copied JWT remains valid until expiry or stamp change | Medium | Security/product | Shared-device procedures, endpoint protections and evaluated revocation/UX controls. |
| R9 | Engineering values and user-attested evidence remain unverified | High | Engineering | Source-specific independent engineering review; no safety claim from software status. |

**Single highest-value next action:** establish the deployment owner and complete
an isolated, timed end-to-end backup/PITR restore using the intended production
environment, including secrets, sign-in, authorization, and representative
project revisions. Address the security findings and MFA before any beta gate.
