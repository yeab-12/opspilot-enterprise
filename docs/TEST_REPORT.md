# Test Report
## OpsPilot Enterprise

**Date:** 2026-12-27  
**Environment:** Linux container, Node.js + `tsx server.ts` on `http://localhost:3000`, Cloud SQL PostgreSQL (`europe-west2`), Headless Chromium (`playwright-cli`).

## 1. Automated Unit Tests (`npx --yes tsx --test src/domain/*.test.ts`)
**Result:** **18 / 18 PASS** (`0` failed, `0` skipped, duration `~1.26s`).

| Test Suite | Tests | Status | What It Verifies |
|---|---|---|---|
| `src/domain/permissions.test.ts` | 4 | PASS | Role matrix (`SUPER_ADMIN`/`ORG_ADMIN`/`MANAGER`/`TEAM_MEMBER`/`VIEWER`), `VIEWER` read-only enforcement, `canEditTask`, tenant isolation |
| `src/domain/schemas.test.ts` | 2 | PASS | `createProjectSchema`, `createTaskSchema`, `createIncidentSchema`, `createInvitationSchema` validation bounds |
| `src/domain/workflows.test.ts` | 3 | PASS | Incident state machine transitions + role restrictions, dynamic KPI & health computations, operations series, CSV quoting |
| `src/domain/security.test.ts` | 6 | PASS | `isSafeHttpUrl` (blocks `javascript:`, `data:`, `vbscript:`, `//`, `ftp:`), `sanitizeFileName`, `isAllowedAttachmentMime`, `createRateLimiter` (429 + `Retry-After`), `buildAllowedOrigins`, new Zod schemas (`createAttachmentSchema`, `createDepartmentSchema`, `createOrgSchema`, `updateProfileSchema`, `updatePreferencesSchema`) |
| `src/domain/csv.test.ts` | 3 | PASS | Formula-injection neutralization (`=`, `+`, `-`, `@`, `\t`, `\r`), quote/comma/newline escaping, `buildCsvDocument` |

## 2. Build & Type Safety
- **`npm run lint` (`tsc --noEmit`):** PASS — exit code `0`, zero errors.
- **`npm run build` (`compile_applet` / Vite):** PASS — production bundle compiled cleanly (including `import type` stripping from `src/domain/security.ts`).

## 3. Database Schema Verification
- **Command:** `cloudsql.UpdateSchema` + `cloudsql.ExecuteSql` (`information_schema.columns`).
- **Result:** PASS — All **16 tables** confirmed present in PostgreSQL with expected columns (`task_attachments`, `task_history`, `user_preferences`, and nullable `activity_logs.entity_type`/`entity_id` verified).

## 4. Live HTTP & Security Checks (`curl` against `http://localhost:3000`)
| Request | Expected | Actual | Status |
|---|---|---|---|
| `GET /api/v1/health` | `200` JSON + security headers | `200 {"status":"ok","service":"opspilot-enterprise",...}` (`nosniff`, `strict-origin-when-cross-origin`, no `X-Frame-Options`) | PASS |
| `GET /api/v1/orgs/x/workspace` (no token) | `401` JSON | `401 {"error":"Unauthorized: Missing token"}` | PASS |
| `GET /api/v1/me/preferences` (no token) | `401` JSON | `401 {"error":"Unauthorized: Missing token"}` | PASS |
| `GET /api/v1/invitations/mine` (no token) | `401` JSON | `401 {"error":"Unauthorized: Missing token"}` | PASS |
| `GET /api/v1/orgs/x/reports` (no token) | `401` JSON | `401 {"error":"Unauthorized: Missing token"}` | PASS |
| `GET /api/v1/orgs/x/projects` | `404` JSON (collection read served via workspace endpoint) | `404 {"error":"API endpoint not found."}` | PASS |
| `GET /api/v1/does-not-exist` | `404` JSON | `404 {"error":"API endpoint not found."}` | PASS |
| `OPTIONS /api/v1/organizations` (`Origin: https://evil.example.com`) | `403` JSON | `403 {"error":"Origin not allowed"}` | PASS |
| `OPTIONS /api/v1/organizations` (`Origin: http://localhost:3000`) | `204` w/ allow headers | `204` with `Access-Control-Allow-Origin: http://localhost:3000`, `Vary: Origin` | PASS |

## 5. Browser E2E & Visual Verification (`playwright-cli`, Headless Chromium)
- **Console Errors / Warnings:** `0` errors, `0` warnings across all tested routes and viewports.
- **Desktop (`1440x900`, Light Mode):** Dashboard (KPIs, Refresh, charts, Task/Incident/Team analytics cards), Projects (breadcrumbs, sort dropdown, pagination `Page 1 / 2` -> `Page 2 / 2`, Delete `ConfirmDialog` open & cancel), Tasks (Kanban, Table, Calendar switching), Incidents (summary counters, filters, table), Teams (members, role dropdowns, Departments grid), Reports (range selector, 3 bar charts, Team Productivity table, 3 CSV buttons), Settings (profile edit, org details, create org form, theme switch). **PASS**.
- **Desktop (`1440x900`, Dark Mode):** Toggled theme switch to Dark Mode and visually inspected Dashboard contrast and chart legibility. **PASS**.
- **Tablet (`768x1024`) & Mobile (`390x844`):** Clean collapsible navigation, stacked KPI cards, `scrollWidth: 390`, `innerWidth: 390`, `overflow: false`. **PASS**.

## 6. Explicitly Not Verified in Automated Headless Environment
- **Interactive Firebase Google Sign-In Popup (`signInWithPopup`):** **NOT VERIFIED** — automated headless Chromium cannot complete interactive Google OAuth consent/popup flows with real user credentials. Verify manually in a normal browser after deployment.
- **Authenticated Live PostgreSQL Mutations & WebSocket Multi-Tab Sync:** Backend routes and schemas are implemented, type-checked, and DB schema verified, and unauthenticated requests are confirmed rejected (`401`), but end-to-end authenticated mutation rounds require a live Firebase ID token.
