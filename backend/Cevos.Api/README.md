# Backend Setup

The API requires the .NET 9 SDK, JWT configuration and an MFA encryption key below, even when using the JSON catalog. From this directory, run `dotnet run`; the API listens on `http://localhost:5000` in the provided launch profile. Without a configured PostgreSQL connection, the vehicle API uses the shared canonical JSON catalog.

## PostgreSQL Setup

1. Install PostgreSQL and create a database named `cevos`.
2. Set `CEVOS_DATABASE_URL` for `psql`, `DATABASE_URL` for the vehicle importer, and `ConnectionStrings__DefaultConnection` for the API to the same connection string. Use user secrets or environment variables; never commit real credentials.
3. From the repository root, apply the migrations in order and import the validated catalog:

   ```bash
   psql "$CEVOS_DATABASE_URL" -v ON_ERROR_STOP=1 \
     -f backend/Cevos.Api/Migrations/001_CreateCevosProjects.sql
   psql "$CEVOS_DATABASE_URL" -v ON_ERROR_STOP=1 \
     -f backend/Cevos.Api/Migrations/002_CreateCanonicalVehicleCatalog.sql
   psql "$CEVOS_DATABASE_URL" -v ON_ERROR_STOP=1 \
     -f backend/Cevos.Api/Migrations/003_AddDurableProjectPersistence.sql
   psql "$CEVOS_DATABASE_URL" -v ON_ERROR_STOP=1 \
     -f backend/Cevos.Api/Migrations/004_AddIdentityAndProjectSecurity.sql
   psql "$CEVOS_DATABASE_URL" -v ON_ERROR_STOP=1 \
     -f backend/Cevos.Api/Migrations/005_AddAuditHistory.sql
   psql "$CEVOS_DATABASE_URL" -v ON_ERROR_STOP=1 \
     -f backend/Cevos.Api/Migrations/006_AddMfa.sql
   DATABASE_URL="$CEVOS_DATABASE_URL" node tools/vehicle-catalog/import-vehicles.mjs
   ```

4. Configure `Jwt__SigningKey` with a randomly generated, high-entropy secret of at least 32 bytes, `Jwt__Issuer`, and `Jwt__Audience`. Configure `Mfa__EncryptionKey` as a base64-encoded, independently generated random 32-byte key. Supply secrets through a secret manager or protected environment, never source control. Every replica must use the same MFA key. Back it up and test recovery separately from the database: losing or changing it makes existing authenticator secrets unreadable. Automatic key rotation or re-encryption is not implemented. Configure exact browser origins using `Cors__AllowedOrigins__0` (and additional numbered entries as needed); no cross-origin browser requests are allowed by default.
5. To bootstrap the first administrator, securely supply `BootstrapAdmin__UserName` and `BootstrapAdmin__Password` and run `dotnet run -- --bootstrap-admin` from `backend/Cevos.Api`. This command refuses to run if any Identity user exists. Remove the bootstrap credentials from the environment immediately afterward. Passwords must satisfy ASP.NET Identity's configured password policy.
6. Start the API with `dotnet run` from `backend/Cevos.Api`.

The project API requires PostgreSQL. It stores the complete project payload in JSONB, version snapshots in `project_versions`, and current evidence/completion records in their own tables. `compatibility_reviews` stores the review snapshot for each version. The migration is additive and retains existing project columns and IDs.

Set `VITE_PROJECT_PERSISTENCE=postgres` in the frontend build environment to use authenticated API-backed project save/load. After signing in, use **Import local projects** to explicitly import browser-local projects through `POST /api/projects/import`. Imports are idempotent by project UID, preserve available local revision snapshots, and do not clear browser storage. The API is authoritative in this mode; server project data is not written to browser local storage. Existing browser-local data remains on the device until the user removes it.

The existing `users` and `organizations` tables remain separate persistence foundations; ownership uses ASP.NET Identity users and is not organization-based.

The PostgreSQL repository integration tests are opt-in. Set `CEVOS_TEST_DATABASE` to a disposable database connection string to run them; tests create and drop isolated schemas.

## Security

Identity password login issues a 15-minute JWT only after required MFA. `Administrator` and `Engineer` users must enroll a TOTP authenticator on their first password login; other roles retain password-only login unless MFA is enabled. Existing password-only JWTs for the protected roles are rejected. Failed attempts trigger account lockout and login/MFA requests have an IP rate limit. An authenticated administrator provisions users through `POST /api/admin/users` with `userName`, `password`, and `role`. The supported roles are `Administrator`, `Engineer`, `Installer`, `FleetCustomer`, and `Viewer`.

The browser displays a manual setup key for a time-based authenticator, then asks for a six-digit code. Enrollment returns ten single-use recovery codes once; store them securely. Challenges are random, hashed in PostgreSQL, expire after five minutes, and do not authorize project APIs. TOTP secrets use AES-GCM with the configured MFA key; recovery codes are stored as SHA-256 hashes. Per-user MFA failures lock further attempts for 15 minutes after five failures; successful TOTP steps and recovery codes cannot be reused. MFA enrollment, verification failures, successful verification and recovery initiation are recorded in `mfa_audit_events`.

To replace a lost device, sign in with the password, select **Use a recovery code**, and enroll the replacement authenticator. The consumed code cannot be reused, existing tokens are revoked by a security-stamp change, and the old authenticator is blocked while replacement enrollment is pending. Other unused recovery codes can restart recovery if enrollment is interrupted; completing enrollment replaces all previous recovery codes. If every recovery code is lost, no self-service or administrator reset is implemented: a separately verified support and recovery process must be designed. Initial enrollment follows password authentication alone, so a stolen password can allow an attacker to enroll first; verify provisioning and initial enrollment through a trusted channel before beta.

Administrators can access and delete all projects; the three contributor roles can read, create, import and update their own projects; viewers can read their own projects only. Existing projects have no Identity owner and are visible only to administrators. An administrator assigns one using `PUT /api/projects/{id}/owner` with `{ "userId": "<identity-user-id>", "reason": "<required reason>" }`; reasons must be 1–500 characters after trimming. Assignments do not create or alter project revisions. Each assignment writes the previous and new owner, actor, reason, timestamp and revision transactionally. Earlier owner-assignment events remain intact, but their missing owner details cannot be reconstructed. Project saves, revision creation, evidence changes and ownership assignments are audited in the same transaction as the change.

Project deletion is administrator-only and writes a `project_deleted` event with the actor, project ID, UID, and last revision in the same transaction. The event survives deletion, but the project's revisions and evidence are still deleted by the existing cascade. Successful administrator user provisioning writes a transactional security event with actor, target, role, source address and time. Migration 005 blocks update, delete and truncate of both audit tables with triggers. These controls are not independently immutable: a database owner or superuser can disable or remove them. Use separate database roles and independently controlled immutable audit retention before beta; unsuccessful provisioning and login events also need external security monitoring.

Outside Development, configure one or more exact proxy IPs with `ReverseProxy__KnownProxies__0`, `ReverseProxy__KnownProxies__1`, and so on. The API fails startup without a valid trusted proxy list, accepts `X-Forwarded-Proto` only from those addresses, rejects requests that are not HTTPS, and adds HSTS to HTTPS responses. The Development launch profile remains HTTP for local use only. The proxy must terminate TLS, remove or overwrite client-supplied forwarding headers, reject external plaintext requests, and be the only network path to the API. Configure TLS policy and certificates at the proxy; this API configuration does not establish a proxy, network isolation, or TLS by itself. Only the forwarded protocol is accepted, so the built-in login rate limiter may see the proxy address rather than the client address; deploy distributed rate limiting at the edge.

The browser keeps JWTs in memory only, and signs out at expiration. Signing out clears the local token but does not revoke a copied token; it remains valid until expiry or a security-stamp change. Explicit sign-out discards the current build after confirmation; session expiry preserves it in memory for the same user to resume after signing back in. HTTPS is required for browser sign-in except on localhost. Password reset, refresh-token flow, organization-based sharing, MFA key rotation, and an independent deployment security review are not provided. Run only on trusted local/private networks until those operational controls, TLS, backups and a security review are in place.

See the [security and operational readiness review](../../docs/security-operational-readiness.md) for deployment gates and a proposed backup and recovery plan.

## Rollback

Rolling back to an older API removes authorization enforcement; do not expose an older version to untrusted clients. Back up the database before migration or rollback. Do not drop tables in an environment that may contain project or catalog data. The canonical catalog down migration removes the canonical tables and imported records. For a disposable development database only, remove project data with:

```sql
DROP TABLE IF EXISTS compatibility_reviews, engineering_completion_records,
  engineering_traceability_records, project_versions, cevos_projects CASCADE;
```

## Example Connection String

Host=localhost;Port=5432;Database=cevos;Username=your-user;Password=your-password

## Simulator Example

Arithmetic illustration of the legacy reference formula only (illustrative inputs, not a measured or validated vehicle result; the 3.0 miles/kWh efficiency is an unverified planning assumption):

- Battery capacity: 95 kWh (gross, legacy value)
- Efficiency: 3.0 miles/kWh (assumed)
- Illustrative result: 95 × 3.0 = 285 miles
