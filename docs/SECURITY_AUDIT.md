# Security Audit
## OpsPilot Enterprise

**Date:** 2026-12-27  
**Scope:** Application server (`server.ts`), DB repository (`src/db/repository.ts`), domain security helpers (`src/domain/security.ts`, `src/domain/csv.ts`), auth middleware (`src/middleware/auth.ts`), and client state/UI.

## 1. Security Controls Implemented & Verified
| Area | Control | Status |
|---|---|---|
| **Authentication** | Firebase Auth short-lived ID tokens via `getIdToken()`, verified with `jose` against Google's rotating Firebase X.509 signing certificates and strict project/issuer/time claims. Zero auth tokens stored in `localStorage`/`sessionStorage`. | Verified (`401` on protected routes without token) |
| **Authorization (RBAC)** | Server-side `hasPermission(role, action)` on mutating endpoints; `VIEWER` blocked on incident PATCH; `ORG_ADMIN`+ enforced for destructive org actions, department CRUD, and invite management. | Verified via `permissions.test.ts` & code review |
| **Tenant Isolation** | All queries filter by `organizationId`. Cross-tenant parent verification (`verifyProjectInOrg`, `verifyTaskInOrg`, `verifyIncidentInOrg`) prevents linking/commenting/attaching across organizations. | Verified via code review & Drizzle schema |
| **SQL Injection** | Parameterized Drizzle ORM queries only (`eq`, `and`, `inArray`, `desc`). Zero raw string-concatenated SQL. | Verified |
| **Input Validation** | Zod schemas (`src/domain/schemas.ts`) validate all request bodies including lowercased invitation emails, attachment byte caps (`25 MB`), and enum constraints. | Verified via `schemas.test.ts` & `security.test.ts` |
| **XSS & Unsafe URLs** | Attachment URLs validated with `isSafeHttpUrl` (allows only `http://`, `https://`, or relative `/...` excluding `//`; blocks `javascript:`, `data:`, `vbscript:`). Filenames sanitized; MIME allowlist enforced. | Verified via `security.test.ts` |
| **CSV Formula Injection** | `escapeCsvCell` prefixes values starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with `'`. | Verified via `csv.test.ts` |
| **CORS** | Strict allowlist built from `APP_URL`, `http://localhost:3000`, and `http://127.0.0.1:3000` (no wildcard `*`). Disallowed preflight origins receive `403`. | Verified via live `curl` |
| **Rate Limiting** | Sliding-window rate limiter on `/api/v1/*` (`180` req/min/client, `/api/v1/health` excluded) returning `429` + `Retry-After`. | Verified via `security.test.ts` |
| **Security Headers** | `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`. No `X-Frame-Options` so AI Studio iframe preview works seamlessly. | Verified via live `curl` |
| **Error Hygiene** | Centralized Express error handler hides internal stack traces; missing records return `404`; unknown `/api/*` paths return JSON `404`. | Verified via live `curl` |
| **WebSocket Scoping** | `/ws` requires Firebase ID token + org membership verification before joining an organization broadcast room. | Reviewed in `server.ts` |
| **Secrets** | Zero hardcoded credentials in source code. Cloud SQL uses discrete `SQL_*` environment variables. | Verified |

## 2. Minor Hardening Note / Follow-Up Recommendations
- **`X-Powered-By: Express` header:** Currently emitted by Express default (`curl -i /api/v1/health` showed `X-Powered-By: Express`). Optional one-line improvement: add `app.disable('x-powered-by')` in `server.ts`.
- **In-Memory Rate Limiter:** Works for single-instance deployment; for multi-replica horizontal scaling, back the rate limiter with Redis or an API gateway/Cloud Armor policy.
- **Attachment Binary Uploads:** Attachments currently store validated external/relative metadata links (`task_attachments`); direct file uploads would require signed cloud object storage URLs and virus scanning.
- **Dependency Updates:** Periodically run `npm audit` and update dependencies prior to production releases.
