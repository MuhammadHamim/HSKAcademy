# Copilot AI Agent Instructions for Royal Aquatic E-Commerce Platform

## Project Overview

- **Monorepo**(turborepo) with three main apps:
  - `backend/`: Express 5 + TypeScript API (Node.js 22, MongoDB Atlas)
  - `frontend/`: React 19 + TypeScript (Vite, Tailwind CSS, shadcn/ui)
  - `admin-panel/`: React 19 + TypeScript (Vite, Tailwind CSS, shadcn/ui)
- **Containerization**: Docker + Compose for local/dev/prod orchestration
- **Cloud**: MongoDB Atlas, Cloudinary, Gmail SMTP

## Key Workflows

- **Local Dev (VPN users):**
  1. `cd backend && npm install`
  2. `cd ../frontend && npm install`
  3. Copy `.env.example` to `.env` and configure
  4. `cd backend && npm run test:db` (test MongoDB connection)
  5. `cd backend && npm run dev` (API server)
  6. `cd frontend && npm run dev` (React app)
- **Docker Dev:**
  1. Copy `.env.example` to `.env` and configure
  2. `docker-compose up -d`
  3. `docker-compose logs -f`
- **Testing:**
  - Backend: `npm run test` (Vitest)
  - Frontend: No default test script (add as needed)
- **Linting:**
  - Backend: `npm run lint` / `npm run lint:fix`
  - Frontend: `npm run lint`

## Architectural Patterns

- **Backend**
  - `src/app/modules/`: Feature modules (REST endpoints, business logic)
  - `src/app/config/`: Environment/configuration
  - `src/app/utils/`, `src/lib/`: Shared utilities
  - Dependency Injection: `tsyringe`
  - Validation: `zod`
- **Frontend**
  - `src/features/`: Feature folders (browse, home, product, etc.)
  - `src/components/`: Shared UI components
  - State: TanStack Query, Zustand
  - Forms: React Hook Form + Zod
  - Styling: Tailwind CSS, shadcn/ui

## Conventions & Practices

- **TypeScript everywhere** (strict mode)
- **ESLint**: Custom configs in each app
- **Environment**: Use `.env` for secrets/config
- **API contracts**: Zod schemas (backend & frontend)
- **No direct DB access from frontend**
- **Use Docker for parity with production**
- **Keep feature logic isolated in modules/features**

## Integration Points

- **API**: REST, documented in `backend/API_REFERENCE.md`
- **Cloudinary**: For media uploads (see backend config)
- **Email**: Nodemailer via Gmail SMTP

## References

- See `README.md` and `QUICK_START.md` for setup/troubleshooting
- See `backend/API_REFERENCE.md` for API details
- See `DOCKER_VPN_GUIDE.md` for VPN/Docker issues

---

> Update this file if you add new workflows, conventions, or major architectural changes.
