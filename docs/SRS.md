# Software Requirements Specification (SRS)
## OpsPilot Enterprise — Operations & Management Platform

**Version:** 2.1.0  
**Status:** Production-Hardened Baseline  
**Date:** 2026-12-27  
**Product Tagline:** Operate. Manage. Grow.

---

## 1. Introduction
OpsPilot Enterprise is a multi-tenant, enterprise SaaS operations management platform that centralizes project delivery, task execution, incident response, team governance, real-time notifications, and executive reporting inside a single responsive workspace.

## 2. Scope
**In Scope (Implemented):**
- Multi-organization workspace isolation with switcher and ability to create additional isolated organizations
- Firebase Authentication (Google Sign-In) with cryptographic ID-token verification against Google's Firebase X.509 signing certificates
- Clearly separated Demo Workspace Preview mode for immediate exploration
- Role-Based Access Control (RBAC): `SUPER_ADMIN`, `ORG_ADMIN`, `MANAGER`, `TEAM_MEMBER`, `VIEWER`
- Executive operational dashboard with dynamic KPIs, Refresh trigger, multi-series charts, Task/Incident/Team analytics cards, deadlines, and activity feed
- Project management (CRUD, member assignment, archive, sort, pagination, health, progress, deadlines, detail activity, delete confirmation)
- Task management with Kanban (drag-and-drop), Data Table, Calendar, edit modal, comments, validated attachment metadata, history timeline, and delete confirmation
- Incident management with severity/assignee editing, standalone Save Note, enforced lifecycle transitions, comments, and immutable audit history
- Team directory, member workload modal, departments CRUD, invitations (create, revoke, pending acceptance banner), role updates, and activation/deactivation
- Real-time notifications over WebSockets (`/ws`) with unread counts, filters, and DB-persisted preferences
- Operational analytics & reports with `7D`/`30D`/`90D`/`1Y` filtering, 3 charts, team productivity table, 3 formula-safe CSV exports, and print layout
- Profile editing, organization details, persistent Light/Dark themes, and notification preferences

**Out of Scope (v2.1):**
- Automated payment gateway billing execution (plan comparison UI is informational only)
- Binary file blob storage/CDN upload (attachment metadata links are validated and persisted)
- Native mobile iOS/Android binaries (responsive web app covers desktop, tablet, and mobile)

## 3. Functional Requirements Summary
| ID | Requirement | Module | Status |
|---|---|---|---|
| FR-001 | Google Sign-In (Firebase Auth) + atomic PostgreSQL sync | Auth | Implemented (headless popup sign-in noted in TEST_REPORT) |
| FR-002 | Clearly labeled Demo Workspace without exposing tenant DB data | Auth | Verified |
| FR-003 | Server-side & client-side RBAC enforcement (`5` roles) | Security/RBAC | Verified |
| FR-004 | Dynamic dashboard KPIs + Task/Incident/Team analytics + Refresh | Dashboard | Verified |
| FR-005 | Operations Overview chart time filters (`7D`, `30D`, `90D`, `1Y`) | Dashboard | Verified |
| FR-006 | Projects CRUD, member assignment, sort, pagination, archive, delete confirm | Projects | Verified |
| FR-007 | Tasks Kanban/Table/Calendar, edit modal, comments, attachments, history | Tasks | Verified |
| FR-008 | Enforced incident lifecycle state machine + severity/assignee edit | Incidents | Verified |
| FR-009 | Incident resolution notes + immutable audit trail | Incidents | Verified |
| FR-010 | Teams directory, member detail, departments CRUD, invites & revoke | Teams | Verified |
| FR-011 | Authenticated org-scoped WebSocket real-time broadcasts (`/ws`) | Notifications | Built & reviewed |
| FR-012 | Reports range filter, 3 charts, team table, 3 formula-safe CSV exports | Reports | Verified |
| FR-013 | Command Palette (`Ctrl+K`) global search and navigation | Navigation | Verified |
| FR-014 | Persistent Light and Dark themes (DB-synced in Live Mode) | UI/UX | Verified |
| FR-015 | Multi-org isolation, org creation, pending invitation acceptance | Multi-Tenancy | Verified |
| FR-016 | User profile editing and persisted notification preferences | Settings | Verified |

## 4. Non-Functional & Security Requirements
- Zero TypeScript compilation errors (`tsc --noEmit`).
- Responsive layouts at `1440x900`, `768x1024`, and `390x844` with zero horizontal overflow.
- Strict CORS origin allowlist, sliding-window rate limiter on `/api/v1/*`, nosniff & Referrer-Policy headers.
- Cross-tenant parent ownership verification on tasks, incidents, comments, and attachments.
- Formula-injection protection on CSV exports (`=`, `+`, `-`, `@`, `\t`, `\r`).
- Safe attachment URL validation (blocks `javascript:`, `data:`, `vbscript:`, protocol-relative `//`).
- Centralized Express error handling with no leaked stack traces and React `ErrorBoundary`.
