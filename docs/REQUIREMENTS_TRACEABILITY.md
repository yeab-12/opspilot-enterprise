# Requirements Traceability Matrix
## OpsPilot Enterprise

| Requirement | Domain / Module | Primary Code Path | Automated Test / Verification |
|---|---|---|---|
| FR-001 | Auth Sync & Token Verification | `server.ts`, `src/lib/firebase.ts`, `src/middleware/auth.ts`, `src/components/auth/AuthModal.tsx` | Live HTTP `401` guards verified; interactive popup `NOT VERIFIED` headless |
| FR-002 | Demo Workspace | `src/store/useAppStore.ts`, `src/data/seed.ts` | Verified in Playwright E2E |
| FR-003 | RBAC Engine | `src/domain/permissions.ts`, `server.ts` | `src/domain/permissions.test.ts` (PASS) |
| FR-004 | Dynamic KPIs & Analytics Cards | `src/domain/workflows.ts`, `src/features/dashboard/DashboardView.tsx` | `src/domain/workflows.test.ts` (PASS) + Screenshot |
| FR-005 | Chart Time Range Filters | `src/features/dashboard/OperationsChart.tsx` | Verified in Playwright E2E |
| FR-006 | Projects CRUD, Sort, Pagination, Confirm | `src/features/projects/ProjectsView.tsx`, `server.ts` | `src/domain/schemas.test.ts` + E2E (ConfirmDialog + Page 2/2) |
| FR-007 | Tasks Kanban/Table/Cal, Attachments, History | `src/features/tasks/TasksView.tsx`, `src/domain/security.ts`, `server.ts` | `src/domain/security.test.ts` + E2E |
| FR-008 | Incident Lifecycle & Editing | `src/domain/workflows.ts`, `src/features/incidents/IncidentsView.tsx`, `server.ts` | `src/domain/workflows.test.ts` (PASS) + Screenshot |
| FR-009 | Incident Audit Trail & Save Note | `src/db/schema.ts`, `src/features/incidents/IncidentsView.tsx` | Cloud SQL schema verified + `workflows.test.ts` |
| FR-010 | Teams, Departments CRUD, Invites & Revoke | `src/features/teams/TeamsView.tsx`, `server.ts` | `permissions.test.ts` + `security.test.ts` + Screenshot |
| FR-011 | WebSocket Notifications | `server.ts`, `src/lib/realtime.ts` | Build/type-check verified |
| FR-012 | Reports Range, Severity Chart, 3 CSV Exports | `src/domain/csv.ts`, `src/features/reports/ReportsView.tsx`, `server.ts` | `src/domain/csv.test.ts` + `workflows.test.ts` + Screenshot |
| FR-013 | Command Palette | `src/components/layout/CommandPalette.tsx` | Present in TopBar (`Ctrl + K`) |
| FR-014 | Light / Dark Theme (DB-synced) | `src/index.css`, `src/store/useAppStore.ts`, `server.ts` | Verified in Playwright Dark Mode screenshot |
| FR-015 | Multi-Org Isolation & Org Creation | `src/db/repository.ts`, `src/features/settings/SettingsView.tsx`, `server.ts` | `permissions.test.ts` + `security.test.ts` + Cloud SQL verified |
| FR-016 | Profile & Notification Preferences | `src/features/settings/SettingsView.tsx`, `src/db/repository.ts`, `server.ts` | `security.test.ts` + Cloud SQL `user_preferences` verified |
| SEC-01 | Safe URL, MIME, Filename, Rate Limiter, CORS | `src/domain/security.ts`, `server.ts` | `src/domain/security.test.ts` + live `curl` CORS/401/404 |
| SEC-02 | ErrorBoundary & Sanitized Error Handling | `src/components/ui/ErrorBoundary.tsx`, `server.ts` | Build + lint PASS |
