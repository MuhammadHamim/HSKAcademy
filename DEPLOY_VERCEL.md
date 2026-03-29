# Vercel Deployment Guide (HSKAcademy)

This repo is a monorepo with 3 deployable apps:

1. `apps/backend` (Express API as Vercel serverless function)
2. `apps/admin-panel` (Vite SPA)
3. `apps/learning-web` (Vite SPA)

Each app already has its own `vercel.json` checked in.

Important runtime note:

1. Vercel Serverless does not use `docker-compose.local.yml` or your Docker network.
2. Vercel runs from source + `vercel.json` commands, then serves `api/server.ts`.
3. Docker setup is still valuable for Railway, Render, and VPS deployments.

## 1) Prerequisites

1. Push your latest branch to GitHub/GitLab/Bitbucket.
2. Have a MongoDB connection string ready for production.
3. Generate secure JWT secrets (at least 32 chars).
4. Have Cloudinary credentials if media upload is enabled.
5. Know your final frontend domains (or deploy first, then update CORS and redeploy backend).

## 2) Create 3 Vercel Projects

Create 3 separate Vercel projects from the same repository.

Use these Root Directories:

1. `apps/backend`
2. `apps/admin-panel`
3. `apps/learning-web`

Notes:

1. Keep Build/Install settings as default in UI. The checked-in `vercel.json` in each app controls commands.
2. Set the Production branch you use for releases (usually `main`).

## 3) Environment Variables

### Backend project (`apps/backend`)

Set all of these in Vercel Project Settings -> Environment Variables:

1. `NODE_ENV=production`
2. `PORT=4000`
3. `MONGODB_URI=<your_mongodb_connection_string>`
4. `CORS_ORIGIN=https://<learning-web-domain>,https://<admin-panel-domain>`
5. `JWT_ACCESS_SECRET=<long_random_secret_min_32_chars>`
6. `JWT_REFRESH_SECRET=<long_random_secret_min_32_chars>`
7. `JWT_ACCESS_EXPIRES_IN=15m`
8. `JWT_REFRESH_EXPIRES_IN=7d`
9. `BCRYPT_SALT_ROUNDS=10`
10. `CLOUDINARY_CLOUD_NAME=<optional_or_required_for_your_setup>`
11. `CLOUDINARY_API_KEY=<optional_or_required_for_your_setup>`
12. `CLOUDINARY_API_SECRET=<optional_or_required_for_your_setup>`

### Admin panel project (`apps/admin-panel`)

1. `VITE_API_URL=https://<backend-domain>/api/v1`

### Learning web project (`apps/learning-web`)

1. `VITE_API_URL=https://<backend-domain>/api/v1`

Important:

1. `VITE_API_URL` must include `/api/v1`.
2. `CORS_ORIGIN` must be a comma-separated list with exact origins and no trailing slash.

## 4) Recommended Deployment Order

1. Deploy `apps/backend` first.
2. Copy backend production URL.
3. Set `VITE_API_URL` in `apps/admin-panel` and `apps/learning-web`.
4. Deploy both frontend projects.
5. If frontend domains changed, update backend `CORS_ORIGIN` and redeploy backend.

## 5) Post-Deploy Smoke Test

Run these checks after deploy:

1. Backend root: `https://<backend-domain>/`
2. Backend health: `https://<backend-domain>/api/v1/ping/health`
3. Open admin panel and verify login/API calls.
4. Open learning web and verify lessons/exercises load from API.
5. Verify browser console has no CORS/auth cookie errors.

## 6) Local Pre-Deploy Validation

From repo root:

```bash
npm run build --workspace @repo/backend
npm run build --workspace @repo/admin-panel
npm run build --workspace @repo/learning-web
```

If these succeed, Vercel build failures are usually env/config related.

## 7) Common Issues

### CORS blocked in browser

Cause:

`CORS_ORIGIN` does not exactly match frontend origins.

Fix:

Set backend `CORS_ORIGIN` to exact frontend origins and redeploy backend.

### Frontend refresh gives 404

Cause:

SPA rewrite missing or app root directory incorrect.

Fix:

1. Confirm project Root Directory is correct.
2. Confirm `vercel.json` exists in that app folder.
3. Redeploy.

### Backend fails with module resolution error

Cause:

Alias rewrite not applied in build output.

Fix:

`apps/backend` already uses `tsc-alias` in build. Reinstall dependencies and redeploy.

### Backend shows FUNCTION_INVOCATION_FAILED

Cause:

Serverless bootstrap failed at runtime (usually environment variables).

Fix:

1. Open backend health endpoint: `https://<backend-domain>/api/v1/ping/health`.
2. Check `data.config` and `data.configIssues` in the response.
3. Add/fix missing backend env variables in Vercel Project Settings.
4. Redeploy backend.

## 8) Files That Control Vercel Behavior

1. `apps/backend/vercel.json`
2. `apps/backend/api/server.ts`
3. `apps/backend/src/server.ts`
4. `apps/admin-panel/vercel.json`
5. `apps/learning-web/vercel.json`
