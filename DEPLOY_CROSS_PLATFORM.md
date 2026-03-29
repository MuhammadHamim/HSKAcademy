# Cross-Platform Deployment Guide (HSKAcademy)

This guide defines how backend deployment works across Vercel, Railway, Render, Docker, and VPN-constrained environments.

## 1) Runtime Matrix

1. Vercel: source-based serverless deployment (does not use Docker Compose).
2. Railway: Docker or Nixpacks. Recommended: Docker using apps/backend/Dockerfile.
3. Render: Docker web service. Recommended: apps/backend/Dockerfile.
4. Local Docker: docker-compose.local.yml.
5. VPN + strict Atlas whitelist: run backend on host when container egress IP is not whitelisted.

## 2) Required Backend Environment Variables

1. NODE_ENV
2. PORT
3. MONGODB_URI
4. CORS_ORIGIN
5. JWT_ACCESS_SECRET
6. JWT_REFRESH_SECRET
7. JWT_ACCESS_EXPIRES_IN
8. JWT_REFRESH_EXPIRES_IN
9. BCRYPT_SALT_ROUNDS
10. CLOUDINARY_CLOUD_NAME (optional)
11. CLOUDINARY_API_KEY (optional)
12. CLOUDINARY_API_SECRET (optional)

## 3) Vercel (apps/backend)

1. Root Directory: apps/backend.
2. Vercel reads apps/backend/vercel.json.
3. Build/install happen at monorepo root via vercel.json commands.
4. Runtime entrypoint is apps/backend/api/server.ts.
5. Health diagnostics endpoint: /api/v1/ping/health.

If runtime env is invalid, API now returns explicit diagnostics instead of opaque invocation crashes.

## 4) Railway

1. Service source: same monorepo repository.
2. Use Docker deployment.
3. Dockerfile path: apps/backend/Dockerfile.
4. Exposed port: 4000.
5. Set all required backend env vars.
6. Health check path: /api/v1/ping/health.

## 5) Render

1. Create a Web Service from repository.
2. Runtime: Docker.
3. Dockerfile path: apps/backend/Dockerfile.
4. Port: 4000.
5. Add required backend env vars.
6. Health check path: /api/v1/ping/health.

## 6) Docker and VPN Notes

1. Docker does not help Vercel serverless runtime directly.
2. Docker is the portability layer for Railway, Render, and VPS.
3. When MongoDB Atlas allows only VPN host IP, backend-in-container may fail because container egress IP differs.
4. In that case, run backend directly on host (npm run dev or npm run start) and keep frontend/services in containers.

## 7) Local Container Run

1. Ensure apps/backend/.env exists.
2. Run: docker compose -f docker-compose.local.yml up -d --build.
3. Check backend: http://localhost:4000/api/v1/ping/health.

## 8) Fast Verification Checklist

1. Root endpoint responds.
2. Ping health responds with data.db and data.config.
3. data.config is valid.
4. Frontends call backend using VITE_API_URL ending with /api/v1.
