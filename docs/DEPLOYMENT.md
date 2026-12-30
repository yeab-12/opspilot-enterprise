# Deployment Guide
## OpsPilot Enterprise on Vercel

The Vercel build bundles `server.ts` with esbuild into `build/server.mjs`, leaving external npm dependencies for Vercel to package. `api/v1.js` forwards `/api/v1/*` rewrites to the existing Express request listener, and `api/ws.js` exports its HTTP server for the `/ws` WebSocket endpoint. API handlers, Firebase authentication, PostgreSQL access, validation, authorization, CORS, and security middleware remain in `server.ts`.

Vercel supports Node.js WebSocket functions with Fluid Compute. WebSocket connections are attached to a single function instance, so this project uses Redis Pub/Sub to relay workspace events between instances. Configure a Redis-compatible service before deploying; Vercel does not provide a shared in-memory event bus.

## 1. Prerequisites
- A Vercel project connected to this GitHub repository, with the project root set to the repository root.
- Node.js `22.12.x` for local checks; `package.json` constrains the project to Node 22.
- A PostgreSQL database reachable from Vercel Functions through a TLS-enabled endpoint. Prefer a pooled endpoint and restrict network access to the Vercel egress option available on your plan.
- A Firebase project with Google Sign-In enabled and a service account for Firebase Admin token verification.
- A Redis-compatible service with TLS and Pub/Sub support (for example, an Upstash Redis database connected through the Vercel Marketplace).

## 2. Vercel project settings
The checked-in `vercel.json` configures:
- Build command: `npm run build`
- Static output directory: `dist`
- `/api/v1/(.*)` rewrite to the `api/v1.js` function, which restores the Express API path
- `/ws` rewrite to `/api/ws`
- SPA fallback to `index.html` for client-side routes, excluding API and WebSocket paths

Vercel detects `bun.lock` and installs dependencies with Bun. In **Project Settings → Functions**, ensure Fluid Compute is enabled; it is required for WebSocket connections. Vercel Functions close WebSockets when their maximum duration is reached. The frontend reconnects and resubscribes automatically.

## 3. Environment variables
Add these in **Project Settings → Environment Variables** for every environment you will deploy (Production, Preview, and Development as applicable). Set frontend `VITE_` variables in the build environment as well as runtime environment.

| Variable | Required | Scope / purpose |
|---|---:|---|
| `APP_URL` | Yes | Public origin for the deployment, e.g. `https://<project>.vercel.app`; used by the API CORS allowlist. Set the corresponding URL in Preview if needed. |
| `VITE_FIREBASE_API_KEY` | Yes | Firebase web-app configuration; public in the browser bundle. Restrict it to the app's domains in Google Cloud. |
| `VITE_FIREBASE_AUTH_DOMAIN` | Yes | Firebase Authentication domain. |
| `VITE_FIREBASE_PROJECT_ID` | Yes | Firebase web-app project ID. |
| `VITE_FIREBASE_STORAGE_BUCKET` | Yes | Firebase web-app storage bucket. |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Yes | Firebase web-app sender ID. |
| `VITE_FIREBASE_APP_ID` | Yes | Firebase web-app app ID. |
| `FIREBASE_PROJECT_ID` | Yes | Server-side Firebase Admin project ID. |
| `FIREBASE_CLIENT_EMAIL` | Yes | Service-account email for Firebase Admin. |
| `FIREBASE_PRIVATE_KEY` | Yes | Service-account private key. Store only as a Vercel encrypted environment variable; do not prefix it with `VITE_` or commit it. The server accepts newline characters or escaped `\\n`. |
| `SQL_HOST` | Yes | PostgreSQL server/pooled endpoint host. |
| `SQL_USER` | Yes | Application database user. |
| `SQL_PASSWORD` | Yes | Application database password; encrypted Vercel variable. |
| `SQL_DB_NAME` | Yes | Application database name. |
| `SQL_SSL` | Yes | Set to `true` to require TLS using system-trusted certificates. |
| `SQL_SSL_CA` | Conditional | CA certificate PEM for database endpoints using a non-system CA; the connection verifies the certificate. |
| `REDIS_URL` | Yes | TLS Redis connection URL for Pub/Sub, e.g. the provider's `rediss://...` URL. Keep it secret. |

`SQL_ADMIN_USER` and `SQL_ADMIN_PASSWORD` are for manual schema administration only; do not give them to the application runtime. `GEMINI_API_KEY` is currently unused and is not required.

For Firebase Admin, create/download the service account key through Firebase/Google Cloud Console, then copy its project ID, client email, and private key into the three Vercel variables. Never upload the JSON key to the repository. Add the production domain under **Firebase Console → Authentication → Settings → Authorized domains**; add each Preview hostname you intend to test.

Set `SQL_*` to a database endpoint reachable from Vercel Functions. The app uses `pg` and Drizzle with the existing discrete `SQL_*` settings and verifies TLS certificates. Supply `SQL_SSL_CA` when the endpoint's issuing CA is not in the Node.js trust store. Ensure the database endpoint and network policy support secure Vercel-to-PostgreSQL connections and enough pooled connections for serverless scaling. No database or production infrastructure is provisioned or changed by this guide.

## 4. Database schema
Run Drizzle Kit from a trusted local/CI environment with appropriate schema-admin credentials; do not run it as part of every Vercel build:
```bash
npx drizzle-kit push --config=src/db/drizzle.config.ts
```
Verify all 16 tables exist (`users`, `user_preferences`, `organizations`, `organization_members`, `departments`, `projects`, `tasks`, `task_comments`, `task_attachments`, `task_history`, `incidents`, `incident_comments`, `incident_history`, `notifications`, `activity_logs`, `invitations`).

## 5. Validation before deployment
```bash
npx --yes bun@1.2.21 install
npm exec -- tsx --test src/domain/csv.test.ts src/domain/permissions.test.ts src/domain/schemas.test.ts src/domain/security.test.ts src/domain/workflows.test.ts src/domain/vercel-routing.test.ts
npm run lint
npm run build
```
Run `npx vercel build --prod --yes` to verify that Vercel emits both API functions before deploying.

## 6. Smoke checklist after deployment
1. `GET https://<domain>/api/v1/health` returns `200` JSON with `status: "ok"`.
2. Unauthenticated `GET https://<domain>/api/v1/me/preferences` returns `401`.
3. `POST /api/v1/auth/sync` without a Firebase ID token returns `401` from the Express authentication middleware; this confirms the Vercel function route reaches the intended handler.
4. An unrecognized `/api/*` route returns the API JSON `404`, not the SPA HTML.
5. Open the root and a nested client-side route directly; both return the SPA.
6. Sign in with Google and verify a Live Mode workspace can load and persist changes in PostgreSQL.
7. Open two authenticated tabs in the same organization, make a workspace change, and verify both tabs refresh through `/ws`. This exercises Redis Pub/Sub fan-out, not demo or mock data.
8. Leave a WebSocket connected through its function duration limit and verify the client reconnects and resubscribes.

## 7. Local server behavior
`npm run dev` uses `dev-server.ts` to mount Vite middleware; `npm start` serves `dist/` in production mode. Both use the same Express routes and WebSocket implementation from `server.ts`. Local development can run without Redis and broadcasts within that process. Vercel requires `REDIS_URL` for cross-instance realtime delivery.
