# Known Issues & Limitations
## OpsPilot Enterprise (v2.1.0)

1. **Interactive Google Sign-In Not Headlessly Tested:** Automated Playwright verification runs in headless Chromium and cannot complete interactive Google OAuth popup consent (`signInWithPopup`). Manual verification in a regular browser is required after deployment.
2. **Plan Upgrade / Billing Is Informational Only:** The `Upgrade to Pro` card and plan comparison modal (`Starter`, `Pro`, `Enterprise`) do not integrate with a payment processor (e.g., Stripe) or enforce paid seat limits.
3. **Attachments Store Validated Metadata Links Only:** The `task_attachments` table persists sanitized filenames, allowlisted MIME types, byte size metadata (`<= 25 MB`), and validated `http://`/`https://`/relative URLs. Binary file uploads to cloud object storage (e.g., GCS/S3 with signed URLs and malware scanning) are not included in v2.1.
4. **In-Memory Rate Limiter:** The `/api/v1/*` sliding-window rate limiter stores counters in process memory. In horizontally scaled multi-instance deployments, move rate limiting to Redis or an edge WAF/Cloud Armor rule.
5. **Express `X-Powered-By` Header:** Default Express header (`X-Powered-By: Express`) was observed on `/api/v1/health` during `curl` verification. Calling `app.disable('x-powered-by')` in `server.ts` is a recommended minor hardening follow-up.
6. **Workspace Batch Read Design:** Collection lists are fetched via `GET /api/v1/workspace/:orgId` instead of separate `GET /api/v1/orgs/:orgId/projects` routes (which return JSON `404`). This keeps initial org load atomic and tenant-scoped in a single round trip.
7. **Demo Mode Persistence:** Demo Workspace changes live in client memory and reset on full page reload. Persistent cross-session storage requires signing in via Google Sign-In (Live Cloud SQL Mode).
