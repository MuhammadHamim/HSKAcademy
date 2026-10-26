# OSSS Second-Hand Marketplace (Scaffold)

This scaffold provides a starting point for a second-hand marketplace with:

- React + Vite + TypeScript frontend
- Express + TypeScript backend
- PostgreSQL via Prisma
- Firebase Auth (client + Admin SDK)
- Cloudinary for image uploads
- Role-based access (user/admin) in a single app
- REST polling for messaging (Socket.IO ready later)

## Structure

- frontend/ - React app (user + admin UI with role gating)
- backend/ - Express API (REST)
- frontend/src/components/ui - local shadcn-style UI primitives
- frontend/src/components/forms - local form framework (react-hook-form + zod)

## Quick start

1. Backend

- cd backend
- npm install
- copy .env.example to .env and fill values
- npx prisma migrate dev --name init
- npm run dev

2. Frontend

- cd frontend
- npm install
- copy .env.example to .env and fill values
- npm run dev

## Notes

- Admin role is read from Firebase custom claims (claim key: role = "admin").
- Admin registration approval is stubbed in the UI; enforce approval by setting
  the custom claim after an admin reviews the request.
- The API expects a Firebase ID token in Authorization: Bearer <token>.
- Cloudinary config is required for product image upload endpoints.
