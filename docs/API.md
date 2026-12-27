# REST API Specification (`/api/v1`)
## OpsPilot Enterprise

All endpoints except `/api/v1/health` require `Authorization: Bearer <Firebase ID Token>`.
Rate limiting applies to `/api/v1/*` (health excluded) via sliding window (`180` requests / minute / client). Unknown `/api/*` routes return JSON `404 { "error": "API endpoint not found." }`.

## Health
- `GET /api/v1/health` — Returns `{ status: "ok", timestamp, service: "opspilot-enterprise" }` (HTTP `200`).

## Auth & User Account
- `POST /api/v1/auth/sync` — Atomically upserts authenticated Firebase user, ensures default org membership & starter records exist, returns user profile, orgs, `pendingInvitations`, and `preferences`.
- `PATCH /api/v1/me/profile` — Updates signed-in user display name and optional title (`updateProfileSchema`).
- `GET /api/v1/me/preferences` — Retrieves persisted theme and notification preferences.
- `PATCH /api/v1/me/preferences` — Updates persisted theme (`light`/`dark`) and `notificationPrefs` (`updatePreferencesSchema`).

## Organizations & Workspace State
- `GET /api/v1/organizations` — Lists organizations accessible to the signed-in user.
- `POST /api/v1/organizations` — Creates a new isolated organization owned by the signed-in user (`createOrgSchema`).
- `PATCH /api/v1/organizations/:orgId` — Updates organization name & industry (`ORG_ADMIN`+).
- `GET /api/v1/workspace/:orgId` — Returns tenant-scoped projects, tasks (with comments, attachments, history), incidents (with comments, history), members, departments, notifications, latest 50 activity logs, and invitations.
- `GET /api/v1/orgs/:orgId/reports?range=7D|30D|90D|1Y` — Returns server-aggregated live metrics, incident severity breakdown, and team workload statistics for the requested range.

## Projects
- `POST /api/v1/orgs/:orgId/projects` — Create project (`MANAGER`+).
- `PATCH /api/v1/orgs/:orgId/projects/:id` — Update project fields, archived flag, or `memberIds` (`MANAGER`+); returns `404` if not found in org.
- `DELETE /api/v1/orgs/:orgId/projects/:id` — Delete project (`ORG_ADMIN`+); returns `404` if not found in org.

## Tasks, Comments & Attachments
- `POST /api/v1/orgs/:orgId/tasks` — Create task (`MANAGER`+ or assigned `TEAM_MEMBER`); verifies parent `projectId` belongs to `:orgId`.
- `PATCH /api/v1/orgs/:orgId/tasks/:id` — Update task status, sortOrder, priority, assignee, or fields; records `task_history` audit entries on status/priority/assignee changes.
- `DELETE /api/v1/orgs/:orgId/tasks/:id` — Delete task (`MANAGER`+); returns `404` if not found in org.
- `POST /api/v1/orgs/:orgId/tasks/:id/comments` — Append task comment after verifying task belongs to `:orgId`.
- `POST /api/v1/orgs/:orgId/tasks/:id/attachments` — Add safe attachment metadata (`http://`, `https://`, or safe relative URL, allowlisted MIME, `<= 25 MB`) and log `task_history`.
- `DELETE /api/v1/orgs/:orgId/tasks/:id/attachments/:attachmentId` — Remove attachment metadata and log `task_history`.

## Incidents
- `POST /api/v1/orgs/:orgId/incidents` — Report new incident; verifies parent `projectId` belongs to `:orgId`.
- `PATCH /api/v1/orgs/:orgId/incidents/:id` — Update severity, assignee, resolution notes, or validated lifecycle transition (`VIEWER` blocked; records `incident_history`).
- `POST /api/v1/orgs/:orgId/incidents/:id/comments` — Append incident comment after verifying incident belongs to `:orgId`.

## Teams, Departments & Invitations
- `POST /api/v1/orgs/:orgId/departments` — Create department (`ORG_ADMIN`+).
- `DELETE /api/v1/orgs/:orgId/departments/:id` — Delete department (`ORG_ADMIN`+); returns `404` if not found in org.
- `POST /api/v1/orgs/:orgId/invitations` — Invite member with lowercased email (`ORG_ADMIN`+).
- `DELETE /api/v1/orgs/:orgId/invitations/:id` — Revoke pending invitation (`ORG_ADMIN`+).
- `GET /api/v1/invitations/mine` — List pending invitations matching the authenticated user's verified email.
- `POST /api/v1/invitations/:id/accept` — Accept a pending invitation and create tenant membership atomically.
- `PATCH /api/v1/orgs/:orgId/members/:id` — Update role, department, or active status (`ORG_ADMIN`+).

## Notifications
- `PATCH /api/v1/orgs/:orgId/notifications/:id/read` — Mark notification read.
- `POST /api/v1/orgs/:orgId/notifications/read-all` — Mark all notifications read.

## WebSocket Channel
- Endpoint: `ws(s)://<host>/ws`
- Client sends `{ type: "subscribe", orgId, token }` after connect.
- Server validates Firebase ID token and org membership, then emits `{ type: "workspace:updated", orgId, entity, action, timestamp }` strictly to matching organization rooms.

## Note on Collection Reads
Workspace lists (`projects`, `tasks`, `incidents`, `departments`, `members`, `invitations`, `notifications`, `activityLogs`) are loaded in a single tenant-verified request via `GET /api/v1/workspace/:orgId` rather than separate `GET /api/v1/orgs/:orgId/projects` endpoints (which return `404` JSON).
