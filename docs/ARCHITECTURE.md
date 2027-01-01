# System Architecture & Technical Design
## OpsPilot Enterprise

## 1. High-Level Architecture
```
[ React 19 + TypeScript SPA (lazy-loaded feature routes + ErrorBoundary) ]
   ├── TanStack Query (server state & cache management)
   ├── Zustand (UI state, active org, theme, Demo Workspace, live hydration)
   ├── Recharts (dynamic analytics visualizations)
   ├── dnd-kit (accessible Kanban drag-and-drop)
   └── WebSocket Client (/ws real-time updates)
          │
          │ HTTPS / Authorization: Bearer <Firebase ID Token>
          ▼
[ Node.js + Express + ws Server (server.ts, port 3000) ]
   ├── Trust Proxy (1), Security Headers (nosniff, strict-origin-when-cross-origin)
   ├── Strict CORS Allowlist (APP_URL + localhost:3000/127.0.0.1:3000)
   ├── Sliding-Window Rate Limiter (/api/v1/*, health excluded, 180 req/min)
   ├── Auth Middleware (jose verification of Firebase ID tokens using Google's X.509 certificates)
   ├── RBAC & Tenant Ownership Guard (org membership + parent record ownership)
   ├── Zod Validation Layer (shared schemas from src/domain/schemas.ts)
   ├── Business Logic Layer (src/domain/permissions.ts, workflows.ts, security.ts, csv.ts)
   ├── REST API v1 (/api/v1/*) + JSON 404 fallback + Centralized Error Handler
   └── WebSocket Broadcaster (authenticated org-scoped rooms)
          │
          │ Drizzle ORM (parameterized queries, pg.Pool Object Method)
          ▼
[ Cloud SQL for PostgreSQL (europe-west2, 16 tables) ]
```

## 2. Frontend Module Structure
```
src/
  assets/images/        # Generated editorial photography & studio avatars
  components/
    layout/             # Sidebar, TopBar, MobileNav, CommandPalette, Breadcrumbs
    ui/                 # Button, Modal, Badge, EmptyState, LoadingSkeleton, ConfirmDialog, ErrorBoundary, Toast
    auth/               # AuthModal & Role guard helpers
  domain/               # Pure TypeScript business logic, security helpers & node:test suites
    types.ts
    permissions.ts / permissions.test.ts
    workflows.ts / workflows.test.ts
    schemas.ts / schemas.test.ts
    security.ts / security.test.ts
    csv.ts / csv.test.ts
  features/
    dashboard/          # Hero banner, Refresh, KPI cards, Operations Overview, Donut, Deadlines, Task/Incident/Team Analytics
    projects/           # Projects catalog, Sort, Pagination, Create/Edit w/ members, Detail w/ activity, ConfirmDialog
    tasks/              # Kanban (dnd-kit), Data Table, Calendar, Edit modal, Comments, Attachments, History timeline
    incidents/          # Incident queue, Severity/assignee editing, Lifecycle controls, Save Note, Audit timeline
    teams/              # Directory, Member workload modal, Departments CRUD, Invitations & revoke
    notifications/      # Inbox, Type & unread filters, Mark read / all read, Navigation links
    reports/            # Date range selector, 3 Recharts bar charts, Team workload table, 3 CSV exports, Print
    settings/           # Profile edit, Org details, Create isolated org, Theme toggle, Notification prefs
  lib/
    api.ts              # Typed REST client supporting Firebase Bearer auth
    firebase.ts         # Firebase Auth client initialization
    firebase-id-token.ts  # Shared server-side Firebase ID-token verifier
    utils.ts            # cn(), date formatting, avatar/status helpers
  store/
    useAppStore.ts      # Zustand store (dual-mode demo & live actions, DB-synced prefs, error toasts)
  data/
    seed.ts             # Deterministic demo workspace seed data (multi-org)
  db/
    schema.ts           # Drizzle PostgreSQL schema (16 normalized multi-tenant tables)
    index.ts            # pg.Pool Object Method connection pool (lazy connect)
    drizzle.config.ts   # Drizzle Kit config (SQL_ADMIN_USER/PASSWORD)
    repository.ts       # Parameterized DB CRUD, cross-tenant ownership checks, history & prefs
  middleware/
    auth.ts             # Express Firebase ID token verification middleware
```

## 3. Dual-Mode Operation
- **Demo Workspace Mode (unauthenticated):** Opens immediately with seeded organizations (`EthioTech Ltd` & `AddisCloud Systems`) in client memory so visitors can test every workflow, role preview, Kanban drag-and-drop, attachments validation, department CRUD, CSV export, and dark mode without logging in. Clearly labeled `Demo` in the account menu.
- **Live Cloud SQL Mode (authenticated via Google Sign-In):** Obtains short-lived Firebase ID tokens via `user.getIdToken()`, syncs user & preferences into PostgreSQL, loads pending invitations and isolated organizations, enforces RBAC and parent-entity ownership server-side, and receives live org-scoped WebSocket updates on `/ws`.

## 4. Security Architecture
- **Zero `localStorage` Tokens:** Firebase Auth manages credentials internally and provides short-lived ID tokens on demand.
- **Strict CORS & Headers:** Allowlisted origins only (no wildcard `*`); `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`; no `X-Frame-Options` so AI Studio iframe embedding continues working.
- **Cross-Tenant & Parent Verification:** Every task, incident, comment, and attachment mutation verifies that both the target entity and parent project/task/incident belong to `:orgId`.
- **Safe Attachment Metadata:** Validates URL schemes (`http://`, `https://`, or safe relative `/...` excluding `//`), sanitizes filenames, enforces MIME allowlist, and caps metadata size at `25 MB`.
- **Rate Limiting & Error Hygiene:** Sliding-window rate limiter on `/api/v1/*`, `.returning()` checks returning `404` for missing records, and centralized error middleware that hides internal stack traces.
