# Database Schema & ERD
## OpsPilot Enterprise (Cloud SQL PostgreSQL + Drizzle ORM)

All 16 tables below have been pushed to Cloud SQL (`europe-west2`, instance `ai-studio-4ab75e04`) via `drizzle-kit` and verified via `information_schema.columns`.

## 1. Entity Relationship Overview
- `users` (1) ──< `user_preferences` (1)
- `organizations` (1) ──< `organization_members` >── (1) `users`
- `organizations` (1) ──< `departments`
- `organizations` (1) ──< `projects`
- `projects` (1) ──< `tasks`
- `tasks` (1) ──< `task_comments`
- `tasks` (1) ──< `task_attachments`
- `tasks` (1) ──< `task_history`
- `organizations` (1) ──< `incidents`
- `incidents` (1) ──< `incident_comments`
- `incidents` (1) ──< `incident_history`
- `organizations` (1) ──< `notifications`
- `organizations` (1) ──< `activity_logs`
- `organizations` (1) ──< `invitations`

## 2. All Verified Tables (16)
| Table | Primary Key | Tenant Key | Notes |
|---|---|---|---|
| `users` | `id` (serial) | `uid` (unique text) | Synced atomically from Firebase Auth UID |
| `user_preferences` | `user_uid` (text) | `user_uid` | Persists `theme` (`light`/`dark`) and `notification_prefs` JSONB |
| `organizations` | `id` (text) | — | Multi-tenant workspace root |
| `organization_members` | `id` (text) | `organization_id` | Links user email/uid, role, department, active status |
| `departments` | `id` (text) | `organization_id` | Organizational teams (Engineering, Operations, Product, SRE) |
| `projects` | `id` (text) | `organization_id` | Status enum (`PLANNING`, `ACTIVE`, `ON_HOLD`, `COMPLETED`, `CANCELLED`), health, progress, `member_ids` |
| `tasks` | `id` (text) | `organization_id` | FK `project_id`, status (`TODO`, `IN_PROGRESS`, `IN_REVIEW`, `DONE`), priority, dueDate, sortOrder |
| `task_comments` | `id` (text) | `organization_id` | FK `task_id` |
| `task_attachments` | `id` (text) | `organization_id` | FK `task_id`; stores sanitized filename, allowlisted MIME, byte size (`<= 25 MB`), validated safe URL |
| `task_history` | `id` (text) | `organization_id` | FK `task_id`; immutable audit trail of task status/priority/assignee/attachment changes |
| `incidents` | `id` (text) | `organization_id` | Code (`INC-XXXX`), severity, status lifecycle, category, resolutionNotes |
| `incident_comments` | `id` (text) | `organization_id` | FK `incident_id` |
| `incident_history` | `id` (text) | `organization_id` | Immutable audit trail of incident lifecycle transitions |
| `notifications` | `id` (text) | `organization_id` | Read/unread flag, type, resource reference |
| `activity_logs` | `id` (text) | `organization_id` | Organization-wide audit feed with nullable `entity_type` & `entity_id` for deep filtering |
| `invitations` | `id` (text) | `organization_id` | Pending member invites (lowercased email) with role & token expiry |

## 3. Connection Policy
- Uses discrete `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME` via `pg.Pool` Object Method in `src/db/index.ts`.
- Lazy connection pooling (no eager startup probes).
- `src/db/drizzle.config.ts` reads `SQL_ADMIN_USER` / `SQL_ADMIN_PASSWORD` for schema pushes.
- No destructive migrations were executed; new tables (`task_attachments`, `task_history`, `user_preferences`) and nullable columns (`activity_logs.entity_type`, `activity_logs.entity_id`) were added non-destructively.
