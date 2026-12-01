# C-EVOS External Security Assessment Package

Prepared 2026-11-21 for a qualified independent assessor. Scope is the current
uncommitted worktree, not a released artifact or a verified deployment. No
independent assessment or ASVS certification has been performed. Do not send
credentials, real secrets, recovery codes, production project payloads or
backups with this package.

## Assessment objectives and boundaries

Review the candidate's authentication/MFA, authorization and ownership,
project and audit integrity, deployment trust boundaries, dependency exposure,
and recovery process. Perform active testing only against a separately
authorized test environment and agreed accounts/data. Engineering estimates,
compatibility conclusions and user-attested evidence are not safety approvals.

The deployed hostname, proxy, database, secret manager, recovery destination
and operating procedures have not been identified for this review. A deployment
diagram and scope must be confirmed by its operator; the following depicts
repository capabilities and intended boundaries, not verified infrastructure.

```mermaid
flowchart LR
  Browser["Browser: React/Vite; in-memory JWT; optional local projects"]
  Edge["Proposed TLS reverse proxy / network boundary"]
  API["ASP.NET API: Identity, JWT, MFA, project authorization"]
  DB[("PostgreSQL: Identity, MFA state, projects, revisions, audit")]
  Secrets["Proposed secret manager: JWT and MFA keys"]
  Backups["Proposed encrypted backup + WAL / isolated restore"]
  Browser -->|"HTTPS at edge; project API"| Edge
  Edge -->|"trusted forwarded protocol"| API
  API -->|"configured DB connection"| DB
  Secrets -.->|"deployment injects secrets"| API
  DB -.->|"operational control not verified"| Backups
```

In Development the API launch profile uses localhost HTTP. In other
environments the application trusts only configured proxy IPs for the
forwarded protocol, rejects requests that are not HTTPS and adds HSTS.
The proxy, TLS termination, request-header overwriting, private API/DB access,
edge rate limits and secrets integration are operator responsibilities and
have not been verified.

## Source map and evidence

| Area | Sources |
|---|---|
| Application and transport | [Program.cs](../backend/Cevos.Api/Program.cs), [transport tests](../backend/Cevos.Api.Tests/TransportSecurityTests.cs) |
| Identity and MFA | [IdentityEndpoints.cs](../backend/Cevos.Api/Endpoints/IdentityEndpoints.cs), [MfaService.cs](../backend/Cevos.Api/Data/MfaService.cs), [MFA integration tests](../backend/Cevos.Api.Tests/MfaIntegrationTests.cs), [ProjectSignIn.jsx](../frontend/src/components/ProjectSignIn.jsx) |
| Authorization and data | [ProjectEndpoints.cs](../backend/Cevos.Api/Endpoints/ProjectEndpoints.cs), [PostgreSqlProjectRepository.cs](../backend/Cevos.Api/Data/PostgreSqlProjectRepository.cs), [PostgreSqlSecurityApiTests.cs](../backend/Cevos.Api.Tests/PostgreSqlSecurityApiTests.cs) |
| Database changes | [migrations 001–006](../backend/Cevos.Api/Migrations), especially [005 audit](../backend/Cevos.Api/Migrations/005_AddAuditHistory.sql) and [006 MFA](../backend/Cevos.Api/Migrations/006_AddMfa.sql) |
| Threat model, findings and recovery | [security and operational readiness](security-operational-readiness.md), [backend setup](../backend/Cevos.Api/README.md), [security policy](../SECURITY.md) |
| Build and dependency definitions | [API project](../backend/Cevos.Api/Cevos.Api.csproj), [frontend manifest](../frontend/package.json), [frontend lockfile](../frontend/package-lock.json), [CI](../.github/workflows/ci.yml) |

## Authentication design

- ASP.NET Identity stores password hashes; password checks use five failed
  attempts and a 15-minute lockout. Login/MFA requests share an in-process
  per-IP limiter of ten requests per minute, not a distributed edge control.
- Administrator and Engineer accounts require TOTP. Successful password
  authentication yields a random five-minute, purpose-bound, single-use
  challenge, not a project JWT. Initial enrollment returns a manual setup key;
  six-digit TOTP verification completes enrollment. Existing password-only
  JWTs for these roles are rejected. Installer, FleetCustomer and Viewer
  accounts do not have a mandatory enrollment path.
- Challenges are stored as SHA-256 hashes and bound to the Identity security
  stamp. Authenticator secrets are encrypted using AES-GCM with the configured
  stable `Mfa__EncryptionKey` and user ID as associated data. Ten random
  single-use recovery codes are shown once and stored as hashes.
  Five failed MFA attempts cause a 15-minute per-user lock; a previously used
  TOTP time step is rejected.
- Password plus a recovery code initiates replacement enrollment, consumes that
  code, changes the security stamp and blocks the old authenticator while
  recovery is pending. Re-enrollment replaces all remaining recovery codes.
  There is no supported flow if all recovery codes are lost.
- Project JWTs last 15 minutes. Each request validates signing key, HS256,
  issuer, audience, lifetime, Identity security stamp, account lockout and
  current database roles; protected roles also require an MFA-verified claim.
  Tokens remain valid after browser sign-out until expiry or a stamp change.
  The browser keeps tokens in memory, not local storage.
- Initial enrollment requires the password but no independent activation
  factor; possession of a stolen password can enroll first. MFA key rotation,
  recovery after key loss, cross-replica distribution, password reset and
  phishing-resistant MFA are not implemented or independently assessed.

## Authorization and audit architecture

Project routes require authentication and a supported role. Administrators can
read and delete all projects and assign owners. Engineer, Installer and
FleetCustomer users can read/create/update their own projects; Viewer can read
only their own. Existing ownerless projects require administrator assignment.
Organization tables do not enforce tenant isolation or sharing, so a global
administrator can access every project. Catalog and health routes are public.

Project saves, version creation, evidence changes, deletions and ownership
transfers are written transactionally to `project_audit_events`. Successful
user provisioning goes to `security_audit_events`; MFA challenge, verification,
enrollment and recovery events go to `mfa_audit_events`. Ownership events record
old/new owner, actor, reason, revision and time; historical events created
before migration 005 lack those details. Audit tables have update/delete/truncate
blocking triggers, but a database owner or superuser can bypass them.
Separately controlled immutable export and comprehensive failed-login and
failed-provisioning monitoring are not established. Deleting a project still
cascades its versions and evidence; the deletion event remains.

## Threat model and finding history

The [threat matrix](security-operational-readiness.md#threat-matrix) covers
credential attacks, tokens, privilege escalation, tenant access, integrity,
availability and migration/deployment failures. The
[finding history](security-operational-readiness.md#security-review-findings)
records deletion and ownership audit gaps, production TLS limitations, and
provisioning-audit gaps with current remediation status. These earlier findings
do not establish that the newly implemented MFA is free of vulnerabilities.

Open high operational risks include first-enrollment takeover, no required MFA
path for installer/fleet/viewer users, unverified key management/recovery,
unmeasured disaster recovery, privileged audit tampering, absent tenant
isolation, and unverified deployment controls. Risk labels are engineering
triage, not independently assigned CVSS or proof of exploitability. Installer
Beta and Fleet Pilot remain **no-go**.

## Dependency inventory

Observed direct runtime dependencies:

| Component | Resolved version |
|---|---|
| Microsoft.AspNetCore.Authentication.JwtBearer | 9.0.0 |
| Microsoft.AspNetCore.Identity.EntityFrameworkCore | 9.0.0 |
| Microsoft.AspNetCore.OpenApi | 9.0.0 |
| Npgsql / Npgsql.EntityFrameworkCore.PostgreSQL | 9.0.2 / 9.0.2 |
| Otp.NET | 1.4.0 |
| React / React DOM | 18.3.1 / 18.3.1 |
| jsPDF | 4.2.1 |

Frontend direct development dependencies: `@testing-library/react` 16.3.3,
`@vitejs/plugin-react` 4.7.0, `jsdom` 25.0.1, Vite 6.4.5 and Vitest 5.1.0.
The [npm lockfile](../frontend/package-lock.json) enumerates the frontend
transitive graph. The backend has no committed NuGet lockfile; its currently
resolved transitive dependencies include Microsoft IdentityModel 8.0.1,
Entity Framework Core and Microsoft.Extensions 9.0.0, and Microsoft.OpenApi
1.6.17. Capture the full graph for the exact artifact and run an approved
vulnerability/SBOM scan; this inventory is not a vulnerability assessment:

```bash
dotnet list backend/Cevos.Api/Cevos.Api.csproj package --include-transitive
cd frontend && npm ls --all
```

## Recovery procedures and evidence

The [backup and recovery plan](security-operational-readiness.md#backup-and-recovery-plan)
defines proposed RPO ≤ 24 hours and RTO ≤ 4 hours, a restore checklist and
measurement method. A prior synthetic PostgreSQL dump/restore exercised project
and audit rows only. It did not exercise the current MFA implementation or
establish deployment RPO/RTO.

**Actual backup duration, restore duration, RPO and RTO: not measured.** The
user did not identify an authorized deployment or isolated restore destination.
Before beta, rehearse a full backup/PITR recovery in that environment, restore
the matching MFA encryption key and JWT configuration securely, verify login,
MFA, ownership, projects, revisions, evidence and audit, and record timings.
Do not restore over a live database or expose an older unauthenticated API.

## Requested assessor checks

- Verify challenge isolation, TOTP/recovery replay and concurrency, account
  lockout, enrollment takeover, token/stamp invalidation and key protection.
- Exercise all roles, ownership changes, import, deletion, version access and
  cross-tenant assumptions, including adversarial concurrent requests.
- Review privileged audit bypass, retention, incident monitoring and backup
  access separation, and verify actual proxy/TLS/CORS/edge limits.
- Assess dependencies and build provenance; test input bounds, error handling,
  SSRF and operational failure modes against an authorized environment.
- Deliver a finding register with severity, affected candidate, reproducible
  evidence, remediation, retest status and explicit limitations.
