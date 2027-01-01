# OpsPilot Enterprise

**Operate. Manage. Grow.** — A production-oriented, multi-organization enterprise SaaS operations platform for managing projects, tasks, incidents, teams, real-time notifications, and executive analytics.

## Key Features
- **Operational Dashboard:** Live KPI cards computed from workspace data, Refresh trigger, interactive multi-series Operations Overview chart (`7D`/`30D`/`90D`/`1Y`), Project Status donut chart, Upcoming Deadlines, Recent Projects, Recent Incidents, Activity Feed, Task Analytics, Incident Analytics, and Team Performance cards.
- **Projects Management:** Create, edit (including member assignment checkboxes), archive, delete (with confirmation dialog), search, filter, sort, paginate (6 per page), and inspect project detail views with assigned teams and project-scoped activity logs.
- **Task Management:** Three full views — drag-and-drop **Kanban board** (`@dnd-kit`), searchable/sortable **Data Table**, and **Calendar** view — with full task editing, comments, safe-URL attachments metadata, immutable task history timelines, and delete confirmation dialogs.
- **Incident Management:** End-to-end incident triage with enforced lifecycle transitions (`OPEN -> ACKNOWLEDGED -> INVESTIGATING -> RESOLVED -> CLOSED`), severity filters, severity/assignee editing, standalone investigation/resolution note saving, comments, and immutable audit history.
- **Teams, Departments & RBAC:** Five roles (`SUPER_ADMIN`, `ORG_ADMIN`, `MANAGER`, `TEAM_MEMBER`, `VIEWER`), department creation/deletion, member detail workload modal, invitations with revocation, pending invitation acceptance banner (Live Mode), activation/deactivation, and demo role preview.
- **Real-Time Notifications:** WebSocket-backed notification delivery (`/ws`) when signed into Cloud SQL mode, unread badge counters, type/unread filters, mark read/mark all read, and persisted notification preferences.
- **Reports & Analytics:** Live operational reports with `7D`/`30D`/`90D`/`1Y` range filtering, Project Progress chart, Task Distribution chart, Incidents by Severity chart, Team Productivity & Workload table, formula-safe CSV exports (Projects, Tasks, Incidents), and print layout.
- **Settings & Multi-Org:** Profile editing, organization details editing, creating additional isolated organizations, Light & Dark theme toggle (synced to PostgreSQL in Live Mode), and notification preference toggles.
- **Resilience & Shell:** Global React `ErrorBoundary`, route-level `React.lazy` code-splitting with `LoadingSkeleton`, breadcrumbs, toast notifications, and `Ctrl+K` / `Cmd+K` Command Palette.

## Tech Stack
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide React, Recharts, TanStack Query, Zustand, dnd-kit, Zod
- **Backend:** Node.js, Express, TypeScript (`tsx server.ts`), WebSockets (`ws`)
- **Database:** Cloud SQL for PostgreSQL (`europe-west2`) + Drizzle ORM (16 normalized tables)
- **Authentication:** Firebase Authentication (Google Sign-In) with cryptographic Firebase ID-token verification using Google's rotating signing certificates

## Documentation
- [Software Requirements Specification](docs/SRS.md)
- [System Architecture](docs/ARCHITECTURE.md)
- [Database Schema & ERD](docs/DATABASE.md)
- [REST API Specification](docs/API.md)
- [UI/UX Design Specification](docs/UI_UX_SPECIFICATION.md)
- [Requirements Traceability Matrix](docs/REQUIREMENTS_TRACEABILITY.md)
- [Test Report](docs/TEST_REPORT.md)
- [Security Audit](docs/SECURITY_AUDIT.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
- [User Guide](docs/USER_GUIDE.md)
- [Known Issues & Limitations](docs/KNOWN_ISSUES.md)
- [Final Acceptance Report](docs/FINAL_ACCEPTANCE_REPORT.md)

## Commands
- `npm run dev` — Start full-stack Express + Vite + WebSocket server on port 3000
- `npm run build` — Build frontend bundle for production (`dist/`)
- `npm run lint` — Run TypeScript type check (`tsc --noEmit`)
- `npx --yes tsx --test src/domain/*.test.ts src/lib/*.test.ts` — Run domain, security, workflow, schema, CSV, and Firebase authentication tests

For Firebase Live Mode, provide the `VITE_FIREBASE_*` values from `.env.example` through local environment variables or your hosting provider. The server verifies Firebase ID tokens with Google's public signing certificates and does not require a Firebase Admin service-account key. The local Firebase config file and `.env` are ignored by Git; do not commit credentials or API keys. Demo Mode can be explored without configuring Firebase.

Vercel deployment setup, required environment variables, and WebSocket/Redis requirements are documented in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Demo vs Live Mode
- **Demo Workspace:** Opens immediately with realistic seeded organizations (`EthioTech Ltd`, `AddisCloud Systems`) in client memory so you can explore every workflow and preview roles right away. Clearly labeled `Demo` in the account menu.
- **Live PostgreSQL Workspace:** Sign in with Google from the account menu or Settings to persist isolated organizations, preferences, attachments, task/incident history, and invitations in Cloud SQL for PostgreSQL with real-time WebSocket updates.

## Note on Billing
Plan comparison cards (`Starter`, `Pro`, `Enterprise`) are informational only. No payment gateway or automated billing is integrated in this release.
