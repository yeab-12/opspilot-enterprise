# Deployment Guide
## OpsPilot Enterprise

This project is prepared for manual GitHub commit and deployment. Do **not** commit `.env`, secrets, or private keys.

## 1. Prerequisites
- Node.js `>= 20`
- PostgreSQL database (Cloud SQL for PostgreSQL or compatible managed Postgres)
- Firebase project with Authentication (Google Sign-In provider enabled)
- Environment variables configured in your hosting runtime

## 2. Required Environment Variables
See `.env.example` (never commit real secret values):
```env
APP_URL=""
VITE_FIREBASE_API_KEY=""
VITE_FIREBASE_AUTH_DOMAIN=""
VITE_FIREBASE_PROJECT_ID=""
VITE_FIREBASE_STORAGE_BUCKET=""
VITE_FIREBASE_MESSAGING_SENDER_ID=""
VITE_FIREBASE_APP_ID=""
FIREBASE_PROJECT_ID=""
SQL_HOST=""
SQL_USER=""
SQL_PASSWORD=""
SQL_DB_NAME=""
SQL_ADMIN_USER=""
SQL_ADMIN_PASSWORD=""
GEMINI_API_KEY=""
```
- `APP_URL` is automatically added to the server's strict CORS origin allowlist.
- Set the `VITE_FIREBASE_*` values at frontend build time; these are public Firebase client settings embedded in the browser bundle, not server secrets. Keep local values in `.env` or configure them in the hosting build environment. The existing `firebase-applet-config.json`, if present locally, is ignored and not used.
- Set `FIREBASE_PROJECT_ID` for the Admin SDK. On Google Cloud Run / AI Studio, `firebase-admin` uses Application Default Credentials (ADC). If deploying outside GCP, provide standard `GOOGLE_APPLICATION_CREDENTIALS` via your host's secret manager; never commit service-account files or private keys.
- Set SQL credentials in the server runtime or secret manager. Do not supply real values in tracked files.

## 3. Firebase Authorized Domains
In Firebase Console → Authentication → Settings → Authorized domains, add your production domain so Google Sign-In popups work without `auth/unauthorized-domain`.

## 4. Database Schema Push
Run Drizzle Kit non-destructively against your target PostgreSQL database:
```bash
npx drizzle-kit push --config=src/db/drizzle.config.ts
```
Verify all 16 tables exist (`users`, `user_preferences`, `organizations`, `organization_members`, `departments`, `projects`, `tasks`, `task_comments`, `task_attachments`, `task_history`, `incidents`, `incident_comments`, `incident_history`, `notifications`, `activity_logs`, `invitations`).

## 5. Build, Test & Run Commands
```bash
npm install
npx --yes tsx --test src/domain/*.test.ts
npm run lint
npm run build
NODE_ENV=production npm start
```
The server listens on `PORT` (default `3000`) and serves:
- `/api/v1/*` REST API
- `/ws` WebSocket endpoint
- Built SPA assets from `dist/`

## 6. Post-Deployment Smoke Checklist
1. `GET https://<domain>/api/v1/health` returns `200` JSON with `status: "ok"`.
2. Unauthenticated `GET https://<domain>/api/v1/me/preferences` returns `401`.
3. Disallowed CORS `OPTIONS` origin returns `403`.
4. Open app in browser → verify Demo Mode loads with zero console errors.
5. Sign in with Google → verify Live Mode loads isolated org, creates a project/task, and persists across page reload.
6. Verify WebSocket live updates across two authenticated tabs in the same organization.

## 7. GitHub Publishing
Before publishing, verify `git status` and review the exact staged file list. `.env`, local Firebase config, service-account files, private keys, dependencies, and build output are excluded by `.gitignore`; do not force-push or overwrite existing GitHub history.

After confirming the intended repository URL and that its `main` branch has no history to preserve:
```bash
git status
git add <reviewed-safe-files>
git commit -m "Initial commit: OpsPilot Enterprise"
git push origin main
```
