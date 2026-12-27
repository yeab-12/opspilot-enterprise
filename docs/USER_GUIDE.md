# User Guide
## OpsPilot Enterprise

## 1. Demo Workspace vs. Live Workspace
- **Demo Workspace (Default):** Opens immediately with sample data across two organizations (`EthioTech Ltd` and `AddisCloud Systems`). Use the account menu (top right) to preview different roles (`Super Admin`, `Org Admin`, `Manager`, `Team Member`, `Viewer`). Demo edits stay in memory for the current session.
- **Live Cloud SQL Workspace:** Click the account menu → **Sign in with Google** (or use Settings). Once signed in, your organization, projects, tasks, incidents, departments, invitations, attachments, history, and theme/notification preferences persist in PostgreSQL with live WebSocket sync.

## 2. Navigation
- **Sidebar:** Switch between Dashboard, Projects, Tasks, Incidents, Teams, Notifications, Reports, and Settings.
- **Organization Switcher:** Located in the sidebar footer above the Upgrade card. Switch between organizations you belong to at any time.
- **Global Search (`Ctrl+K` / `Cmd+K`):** Quickly jump to any page, project, task, or incident.
- **Breadcrumbs:** Click the organization name at the top of any subpage to return directly to the Dashboard.
- **Light / Dark Theme:** Use the toggle at the bottom-left of the sidebar or in **Settings → Appearance Theme**.

## 3. Core Workflows
- **Dashboard:** Review real-time KPI cards, toggle Operations Overview range (`7D`/`30D`/`90D`/`1Y`), click **Refresh** to reload metrics, and inspect Project Status, Upcoming Deadlines, Task Analytics, Incident Analytics, and Team Performance.
- **Projects:** Filter by status/archive, sort by name/progress/due date/updated date, paginate through large catalogs, create or edit projects (including member assignment checkboxes), open project detail views to see team members & project activity, and archive or delete (with confirmation dialog).
- **Tasks:** Toggle between **Kanban** (drag-and-drop between columns), **Table**, and **Calendar** views. Open any task to edit fields, add comments, attach safe `http(s)` or relative resource links, review the Task History timeline, or delete (with confirmation dialog).
- **Incidents:** Report new incidents, filter by severity/status, open an incident to update severity/assignee, write investigation or resolution notes and click **Save Note**, and transition statuses through the enforced lifecycle (`OPEN -> ACKNOWLEDGED -> INVESTIGATING -> RESOLVED -> CLOSED`).
- **Teams & Departments:** View team member workload by clicking a member row, adjust roles/departments/active status (`ORG_ADMIN`+), create or delete departments, invite new teammates by email, revoke pending invitations, or accept incoming invitations from the top banner in Live Mode.
- **Reports & Analytics:** Choose a date range (`7D`/`30D`/`90D`/`1Y`), inspect Project Progress, Task Distribution, Incidents by Severity, and Team Productivity tables, print executive summaries, or export formula-safe CSVs for Projects, Tasks, and Incidents.
- **Settings:** Update your display name, edit organization details, create additional isolated organizations, toggle Light/Dark mode, and manage notification preferences.

## 4. Roles Overview
| Role | Capabilities |
|---|---|
| `SUPER_ADMIN` / `ORG_ADMIN` | Full access: org settings, departments, invitations, role changes, project deletion, reports export |
| `MANAGER` | Create/edit projects, manage all tasks, triage/close/reopen incidents, export reports |
| `TEAM_MEMBER` | Manage assigned tasks, add comments & attachments, report/investigate incidents |
| `VIEWER` | Strictly read-only access to dashboards, records, and reports (no mutations or CSV export) |
