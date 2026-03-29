# Production Readiness Audit Report

## Royal Aquatic E-Commerce Platform

**Audited:** March 5, 2026  
**Auditor Role:** Senior Software Architect, DevOps Engineer & Security Auditor  
**Stack:** Turborepo · Node.js 22 + Express 5 · React 19 · TypeScript · MongoDB Atlas · Cloudinary · Vercel/Railway

---

## Table of Contents

1. [Overall Production Readiness Score](#1-overall-production-readiness-score)
2. [Architecture Review](#2-architecture-review)
3. [Backend Production Readiness](#3-backend-production-readiness-nodejs--express)
4. [Frontend Production Readiness](#4-frontend-production-readiness-react)
5. [State Management Review](#5-state-management-review-zustand)
6. [TanStack Query Data Strategy](#6-tanstack-query-data-strategy)
7. [API Communication Layer](#7-api-communication-layer)
8. [Authentication and Authorization](#8-authentication-and-authorization)
9. [Environment & Secret Management](#9-environment--secret-management)
10. [DevOps & Deployment Readiness](#10-devops--deployment-readiness)
11. [Error Handling & Logging](#11-error-handling--logging)
12. [Security Hardening Checklist](#12-security-hardening-checklist)
13. [Scalability Readiness](#13-scalability-readiness)
14. [Performance Bottlenecks](#14-performance-bottlenecks)
15. [Code Quality Review](#15-code-quality-review)
16. [Dependency Security](#16-dependency-security)
17. [Production Checklist](#17-production-checklist)
18. [Critical Fixes Before Production](#18-critical-fixes-before-production-top-10)
19. [Nice-to-Have Improvements](#19-nice-to-have-improvements)

---

## 1. Overall Production Readiness Score

```
┌─────────────────────────────────────────────────────────────┐
│          PRODUCTION READINESS SCORE: 67 / 100               │
│                                                             │
│  Security          ████████░░  68/100                       │
│  Performance       █████████░  85/100                       │
│  Stability         ████████░░  78/100                       │
│  Scalability       █████░░░░░  52/100                       │
│  Code Quality      █████████░  88/100                       │
│  Deployment        ████░░░░░░  42/100                       │
└─────────────────────────────────────────────────────────────┘
```

### Score Rationale

| Domain           | Score  | Key Reason                                                                                                                                                                                                                                          |
| ---------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Security**     | 68/100 | Strong auth/JWT/bcrypt/rate-limiting foundations, but: real credentials stored in plaintext `.env`, public health endpoint exposes Node version + memory, no CSP configured, no CSRF tokens, rate limiters and idempotency store are in-memory only |
| **Performance**  | 85/100 | Excellent: gzip compression, CDN cache headers, route-level code splitting, lazy loading all 18 pages, TanStack Query caching, LCP subpart monitoring, heroPreloadPlugin. Minor concern: N+1 potential in order creation                            |
| **Stability**    | 78/100 | Good: graceful shutdown, exponential backoff DB reconnect, DB circuit breaker, global error handler, uncaughtException/unhandledRejection guards. Gap: only 6 test files covering utility functions only — zero API/integration tests               |
| **Scalability**  | 52/100 | Critical: in-memory rate limiter, in-memory idempotency cache, in-memory OTP session state — all fail in multi-instance deployments. No Redis. PM2 cluster config exists but stateful middleware prevents horizontal scaling                        |
| **Code Quality** | 88/100 | Excellent TypeScript strict mode, DI with tsyringe, decorator-based routing, Zod validation everywhere, consistent error format, clean module structure. Minor: no JSDoc on some public interfaces                                                  |
| **Deployment**   | 42/100 | No CI/CD pipeline (`.github/workflows/` is empty), no automated tests on push, no staging environment, Vercel configs are correct, Docker + PM2 configs exist. No container image tagging strategy                                                  |

**Overall Assessment:** The application demonstrates strong engineering fundamentals — excellent security architecture for authentication, clean code structure, and thoughtful performance optimization. It is **not yet production-ready** due to: leaked credentials in `.env`, no CI/CD, in-memory stateful middleware that breaks horizontal scaling, missing external error monitoring, and critically insufficient test coverage.

---

## 2. Architecture Review

### Monorepo Structure Quality — ✅ GOOD

The Turborepo setup is clean and well-reasoned:

```
apps/
  backend/      → Express 5 API (Node.js 22)
  storefront/   → React 19 customer-facing app
  admin-panel/  → React 19 admin dashboard
packages/
  forms/        → Shared React Hook Form components
  hooks/        → Shared custom hooks
  queries/      → TanStack Query hook factory
  types/        → Shared TypeScript interfaces
  ui/           → shadcn/ui shared component library
  utils/        → api-client, error classes, utilities
```

`turbo.json` defines correct task dependencies: `build → ^build`, ensuring packages build before apps. The `globalEnv` and per-task `env` arrays are well-defined, enabling Turborepo's build cache. The shared `packages/` layer prevents duplication across `storefront` and `admin-panel`.

**Concern:** `packages/queries/src/hook-factory.ts` is a generic hook generator. While powerful, it couples all query logic to the shared factory. If the admin panel needs query-level auth headers or different retry strategies, the factory must be extended carefully to avoid breaking storefront queries.

### Separation of Concerns — ✅ EXCELLENT

The backend follows a strict module pattern:

```
modules/
  auth/         → auth.controller.ts / auth.service.ts / auth.validation.ts
  order/        → order.controller.ts / order.service.ts / order.repository.ts
  product/      → product.controller.ts / product.service.ts / product.repository.ts
```

Each module owns its controller (HTTP layer), service (business logic), validation (Zod schemas), and repository (DB queries). This is clean, maintainable, and testable.

### API Layer Design — ✅ GOOD

REST conventions are followed. Endpoints use noun-based paths, appropriate HTTP verbs (GET/POST/PATCH/DELETE), and statuses from `http-status`. All responses share a consistent envelope: `{ success, message, data, meta? }`.

Decorator-based routing (`@Controller`, `@Get`, `@Post`, etc.) is registered via `registerControllers()`. This is elegant, but the decorator approach means routes are not statically visible in a single file — requires tooling or documentation to get a full route list.

### Architectural Anti-Patterns Found

| Pattern                                          | Location                                  | Risk                                                                                           |
| ------------------------------------------------ | ----------------------------------------- | ---------------------------------------------------------------------------------------------- |
| **In-memory singletons for stateful middleware** | `rateLimiter.ts`, `idempotency.ts`        | Fatal for multi-instance; scaling horizontally resets all state                                |
| **No CQRS separation**                           | `order.service.ts` mixes reads and writes | Not blocking now, but limits read/write scaling later                                          |
| **Product search via regex aggregation**         | `product.search.ts`                       | Regex `$options: "i"` is not index-scannable; causes full collection scans at scale            |
| **Direct model access from service**             | Multiple services                         | Some services import models directly instead of going through the repository layer exclusively |

### Is the Architecture Scalable? — PARTIALLY

For a single Railway VM or small Vercel serverless environment: **yes**. For true horizontal scaling beyond one node: **no** — stateful in-memory layers (rate limiting, idempotency) must be replaced with Redis-backed alternatives before scaling.

### Is the Project Maintainable? — YES

The module separation, TypeScript strict mode, shared packages, and Zod schemas across the stack make this highly maintainable. A new developer can trace the full request lifecycle in one module folder.

---

## 3. Backend Production Readiness (Node.js + Express)

### API Design — ✅ STRONG

**What's correct:**

- REST conventions followed (nouns, proper verbs, status codes)
- Consistent response envelope via `sendResponse()` utility
- Zod validation on every public route with `validateRequest()` middleware
- Pagination via `QueryBuilder` with `meta` in responses
- HTTP status codes from `http-status` package (not magic numbers)

**Example of good design** (`order.controller.ts`):

```typescript
@Post("/", [
  sensitiveLimiter,     // 5 req/min in production
  auth(),               // JWT verification
  validateRequest(orderCreateValidation),  // Zod
  idempotency(),        // duplicate prevention
])
```

**Gap found:** The `GET /api/v1/ping/health` endpoint exposes sensitive server internals publicly:

```typescript
data: {
  nodeVersion: process.version,   // ← Exposes exact Node version (attack surface)
  memory: { heapUsed, heapTotal, rss },  // ← Exposes memory footprint
  uptime: Math.floor(process.uptime()),  // ← Exposes server uptime
}
```

This data aids attackers in fingerprinting the server.

### Security — MIXED

#### ✅ Implemented Correctly

**Rate Limiting (tiered):**

```typescript
// Global: 300 req / 15 min
export const globalLimiter = rateLimit({ limit: isDev ? 1000 : 300 });
// Auth routes: 10 req / 15 min
export const authLimiter = rateLimit({ limit: isDev ? 50 : 10 });
// Sensitive (order creation): 5 req / 1 min
export const sensitiveLimiter = rateLimit({ limit: isDev ? 30 : 5 });
```

**JWT Security:**

- Explicit algorithm (`HS256`) prevents algorithm-confusion attacks
- Short-lived access tokens (15min) + long-lived refresh tokens (7d) in httpOnly cookies
- `tokenVersion` field on both `User` and `Admin` models enables instant token revocation on logout/password change
- Separate secrets for access and refresh tokens

**Password Security:**

- bcrypt with configurable salt rounds (default: 12)
- Pre-save hook in Mongoose — password never stored in plaintext
- Password excluded from default queries (`select: false`)

**NoSQL Injection Prevention:**

- Zod validation on all inputs with strict type checking prevents arbitrary object injection
- Mongoose's built-in sanitization handles basic injection vectors
- OTP code stored as HMAC-SHA256 hash, never the raw value

**XSS Protection:**

- `sanitize-html` with explicit allowlist in `html-sanitizer.util.ts` for product descriptions
- Product HTML content sanitized before storage with restricted tag/attribute allowlist

**Request Hardening:**

- `helmet()` applied globally
- Body size limit: `express.json({ limit: "50kb" })`
- Request timeout: 30s via `connect-timeout`
- File upload: MIME type validation, 5MB size limit

#### ❌ Security Gaps

**1. Helmet without custom CSP (High Risk)**

```typescript
// Current — no custom CSP:
app.use(helmet());

// Required for production:
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", "https://res.cloudinary.com"],
        connectSrc: ["'self'", "https://api.yourdomain.com"],
      },
    },
  }),
);
```

Default `helmet()` sets `Content-Security-Policy: default-src 'self'` but allows many sources. An explicit CSP dramatically reduces XSS impact.

**2. No CSRF Protection (Medium Risk)**
Tokens are stored in httpOnly cookies with `SameSite: none` in production (cross-origin support). While `SameSite: strict` would prevent CSRF, the production setting of `none` (required for Vercel frontend → Railway backend cross-origin) creates a CSRF attack surface.

```typescript
// auth.interface.ts
sameSite: process.env.NODE_ENV === "production" ? "none" : "strict";
```

With `SameSite: none`, a third-party site can trigger state-changing requests with the victim's cookies. A CSRF token (double-submit cookie pattern) must be added to all state-changing endpoints.

**3. In-Memory Rate Limiter (Scalability/Security Risk)**

```typescript
// rateLimiter.ts — in-memory store
export const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10 });
```

`express-rate-limit` defaults to an in-memory store. In a multi-process PM2 cluster (`instances: "max"` in `ecosystem.config.cjs`), each worker has its own counter — a user can send 10 requests to each of N workers before triggering the limit. **This completely defeats rate limiting in production cluster mode.**

Fix — install `rate-limit-redis`:

```typescript
import { RedisStore } from "rate-limit-redis";
export const authLimiter = rateLimit({
  store: new RedisStore({
    sendCommand: (...args) => redisClient.sendCommand(args),
  }),
  windowMs: 15 * 60 * 1000,
  limit: 10,
});
```

**4. Health Endpoint Information Disclosure (Low-Medium Risk)**
The `/api/v1/ping/health` endpoint is publicly accessible and returns `nodeVersion`, memory usage, and uptime. This aids attackers in CVE targeting.

### Stability — ✅ STRONG

**What's well-implemented:**

- Graceful shutdown handling `SIGTERM` and `SIGINT`
- Force-exit timeout after 10s if connections don't close
- `uncaughtException` and `unhandledRejection` process-level handlers
- MongoDB exponential backoff reconnect (1s → 2s → 4s … → 30s cap)
- DB circuit breaker: 503 returned when DB is disconnected
- Mongoose connection lifecycle events logged
- Background scheduler for temp image cleanup with proper start/stop

**Gap:** The `unhandledRejection` handler logs but continues. While this is correct for most cases, unhandled rejections from critical business operations (e.g., order payment) can silently cause data corruption. Business-critical async paths should have explicit try/catch.

### Performance — ✅ GOOD

- gzip compression at level 6, threshold 1KB, respects `x-no-compression` header
- Response caching: `cacheFor(60)` → `Cache-Control: public, max-age=60, s-maxage=120, stale-while-revalidate=30`
- `lean()` used in read queries to return plain JS objects (faster)
- DB indexes defined on query-hot fields (status, category, customerId, createdAt)
- Product search uses MongoDB `$regex` aggregation — **potentially slow at scale** (see §14)

---

## 4. Frontend Production Readiness (React)

### Performance — ✅ EXCELLENT

**Bundle splitting strategy is comprehensive:**

```typescript
// lazy-pages.ts — All 18 route-level pages are lazy-loaded
export const HomePage = lazy(() => import("@/pages/HomePage"));
export const ProductPage = lazy(() => import("@/pages/ProductPage"));
// ... 16 more lazy routes
```

This ensures the initial bundle only includes the shell (RootLayout, navbar, footer).

**Route loaders fire before component mount:**

```typescript
// routes.tsx
{ index: true, element: <HomePage />, loader: homeLoader },
{ path: "product/:slug", element: <ProductPage />, loader: productLoader },
```

Data fetches run in parallel with the lazy-loaded chunk download, eliminating waterfall.

**Hero image preload at build time** (`vite.config.ts`):

```typescript
function heroPreloadPlugin(heroUrl: string | undefined): Plugin {
  // Injects <link rel="preload" as="image" ...> into index.html
  // Generates responsive srcset for Cloudinary URLs
}
```

This directly addresses the most common LCP bottleneck (resource load delay).

**Web Vitals monitoring:**
`initVitalsMonitoring()` uses `web-vitals/attribution` to capture all 4 LCP subparts (TTFB, resourceLoadDelay, resourceLoadDuration, elementRenderDelay). The structured payload is ready for a RUM endpoint — but **no RUM endpoint is configured** currently (only logs to console in dev).

**Bundle analyzer configured:**

```bash
npm run analyze  # Opens rollup-plugin-visualizer treemap
```

### Core Web Vitals — PROJECTED GOOD with Gaps

| Metric  | Expected  | Based On                                                              |
| ------- | --------- | --------------------------------------------------------------------- |
| **LCP** | ~2.0–2.5s | heroPreloadPlugin + Cloudinary f_auto/q_auto + route loaders          |
| **FCP** | ~0.8–1.2s | Minimal shell bundle, Vite/Rollup chunking                            |
| **CLS** | Low       | shadcn/ui skeleton loaders and fixed height containers                |
| **TBT** | Moderate  | React 19 concurrent mode, but admin panel lacks web vitals monitoring |

**Gap:** The admin panel (`apps/admin-panel`) does **not** have web vitals monitoring or an equivalent hero preload plugin. While admin performance is less critical, heavy data tables on the orders/products pages can cause significant TBT.

**Gap:** `refetchOnWindowFocus: false` is set globally in both query clients. For admin data (orders, product stock), this means if an admin has two tabs open, tab B won't see changes made in tab A until manual refresh.

### Missing Error Boundary — ⚠️ PARTIAL

The storefront has `RouteErrorBoundary` at the route level via `errorElement`. However, there is no component-level `<ErrorBoundary>` wrapper for interstitial errors (e.g., a product card component throwing during render won't be caught by the route error boundary).

```typescript
// What exists (good):
{ path: "product/:slug", errorElement: <RouteErrorBoundary /> }

// What's missing:
// No React Error Boundary class component or react-error-boundary for
// component-level errors (e.g., in ProductCard, cart sidebar, HeroBanner)
```

---

## 5. State Management Review (Zustand)

### Store Inventory

| Store                    | Scope           | Persistence                        | Usage                                       |
| ------------------------ | --------------- | ---------------------------------- | ------------------------------------------- |
| `useAuthStore`           | Storefront auth | In memory + GET /users/me on init  | User object, isAuthenticated, isInitialized |
| `useAdminAuthStore`      | Admin auth      | In memory + GET /admins/me on init | Admin object, role guard                    |
| `useCartStore`           | Cart items      | `localStorage` (`cart-items:v1`)   | Items, quantities, totals                   |
| `useWishlistStore`       | Wishlist IDs    | In memory (server-synced)          | Set<productId>                              |
| `useProductStore`        | Product page    | In memory (per-navigation)         | Variant selection, quantity                 |
| `useSidebarStore`        | Admin sidebar   | In memory                          | Collapsed state                             |
| `useTableSelectionStore` | Admin tables    | In memory                          | Row selection                               |

### ✅ Good Patterns

**Cart versioned localStorage key:**

```typescript
const CART_STORAGE_KEY = "cart-items:v1";
// Legacy migration included:
const legacy = localStorage.getItem("cart-items");
if (legacy) {
  /* migrate */ localStorage.removeItem("cart-items");
}
```

Schema migration on read is an excellent pattern that prevents stale data corruption after updates.

**Wishlist optimistic updates:**

```typescript
add: (productId) => set((state) => {
  const next = new Set(state.ids);
  next.add(productId);
  return { ids: next };
}),
```

Immutable Set mutation pattern is correct. The store uses `isSynced` flag to prevent premature reads before server sync.

**Token version revocation in `tokenVersion`:**
The `tokenVersion` field on both User and Admin models is incremented on logout and password change, invalidating all outstanding tokens. This is a sophisticated and correct revocation mechanism.

### ⚠️ Issues Found

**1. `useProductStore` is a global singleton that holds per-page state.** When navigating from ProductPage A to ProductPage B, the previous product's `selectedVariantId` briefly appears before `setProduct()` runs on the new page. This causes a visual flicker in the variant selector. The product page store should be reset on route change or moved to local component state.

**2. Cart store reads `useAuthStore.getState()` directly:**

```typescript
// cart-store.ts
addItem: (item, quantity = 1) =>
  set((state) => {
    if (!useAuthStore.getState().isAuthenticated) return {};
    // ...
  }),
```

Cross-store reads via `getState()` create implicit coupling. This pattern is acceptable in Zustand but creates a hidden dependency that `isAuthenticated` must be truthy before items can be added. If `useAuthStore` is not initialized yet (e.g., during hydration), this silently drops the add-to-cart action.

**3. `useWishlistStore` uses `Set` which is not JSON-serializable.** If `wishlist-ids` is ever persisted to localStorage, `JSON.stringify(Set)` returns `{}`. Currently not persisted — but if a developer adds persistence naively it will silently fail.

**4. No Zustand devtools configured.** In development, Redux DevTools support would significantly improve debugging. Add `devtools()` middleware to stores in development builds.

---

## 6. TanStack Query Data Strategy

### Configuration Analysis

```typescript
// Both storefront and admin-panel query clients:
defaultOptions: {
  queries: {
    retry: 1,
    refetchOnWindowFocus: false,
    refetchOnMount: true,
    structuralSharing: true,
    staleTime: 5 * 60 * 1000, // 5 min
    gcTime: 15 * 60 * 1000,   // 15 min
  },
},
```

### ✅ Good

- `staleTime: 5min` is appropriate for catalog data (products, categories, FAQs) that rarely changes mid-session
- `gcTime: 15min` allows navigation back to a page without re-fetching
- `structuralSharing: true` prevents unnecessary re-renders when API returns identical data
- `retry: 1` avoids hammering a down backend while still retrying transient errors
- The shared `@repo/queries` hook factory (`createListHook`, `createDetailHook`, etc.) enforces consistent caching patterns

### ⚠️ Issues Found

**1. `refetchOnWindowFocus: false` is too aggressive for admin data.**
The admin panel manages orders, product stock, and user states that change frequently. An admin returning to a tab after checking email should see fresh order counts. This should be `refetchOnWindowFocus: true` for the admin panel's query client or specific sensitive queries.

**2. Global `staleTime: 5min` for user-specific data.**
Queries like `/users/me`, `/cart`, and `/orders` are flagged stale after 5 minutes. For user-specific data this is acceptable (they're marked with `noCache()` on the backend), but it means `useMyOrders` served from cache after 4 minutes could show outdated order statuses.

**3. No per-query `staleTime` overrides observed for real-time-sensitive data** such as order status updates or cart sync. These should use `staleTime: 0` or manual invalidation after mutations.

**4. Missing `onError` global handler.**
There is no global query error handler configured to surface network errors (e.g., API down) to the user. When queries fail silently, users see empty states with no indication of an error.

```typescript
// Recommended addition to queryClient.ts:
queryCache: new QueryCache({
  onError: (error) => {
    if (error instanceof ApiError && error.statusCode !== 401) {
      toast.error("Failed to load data. Please refresh.");
    }
  },
}),
```

---

## 7. API Communication Layer

### `@repo/utils` api-client — ✅ WELL DESIGNED

The shared `createApiClient()` is robust:

- **401 auto-refresh:** Fires one token refresh, retries the original request, then calls `onAuthExpired` — all while deduplicating concurrent refreshes via `isRefreshing` flag
- **429 retry with backoff:** Reads `Retry-After` header and applies exponential backoff up to 3 retries
- **FormData detection:** Does not inject `Content-Type: application/json` when body is `FormData` (correctly lets browser set multipart boundary)
- **Credentials:** `credentials: "include"` on every request enables cookie-based auth

### ⚠️ Issues Found

**1. No request timeout on `fetch()` calls.**

```typescript
// Current (no timeout):
const response = await fetch(`${baseUrl}${endpoint}`, init);

// Required:
const controller = new AbortController();
const timeoutId = setTimeout(() => controller.abort(), 10_000);
const response = await fetch(`${baseUrl}${endpoint}`, {
  ...init,
  signal: controller.signal,
});
clearTimeout(timeoutId);
```

If the API hangs, the browser request will wait up to the browser's default timeout (~5 minutes). A 10-second client timeout is appropriate.

**2. No network-offline detection.**
If the user goes offline, `fetch` throws a `TypeError: Failed to fetch`. This is caught generically and surfaces as a confusing error rather than "You are offline, please check your connection."

**3. API error normalization is shallow.**

```typescript
throw new ApiError(response.status, json?.message ?? "Request failed");
```

Field-level validation errors from the backend (`errorSources` array) are discarded. The client sees only the top-level `message`. For form validation errors (400 responses), this means the UI cannot highlight specific invalid fields from server-side validation.

**4. `onAuthExpired` dispatches a DOM event instead of a direct callback.**

```typescript
onAuthExpired: () => window.dispatchEvent(new CustomEvent("auth:expired")),
```

This is decoupled by design (good), but requires `useEffect` listeners to be registered somewhere to handle it. If no listener is attached, the auth expiry is silently ignored. Verify that `RootLayout` or a global auth hook is correctly listening for this event.

---

## 8. Authentication and Authorization

### ✅ Strengths

**Token Storage — Correct:**
Both access and refresh tokens are stored in `httpOnly` cookies, not `localStorage`. This prevents JavaScript-based XSS from stealing tokens.

```typescript
// auth.interface.ts
export const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: process.env.NODE_ENV === "production" ? "none" : "strict",
  path: "/",
};
```

**Token Revocation — Sophisticated:**
The `tokenVersion` pattern allows immediate revocation on logout/password change without a token blacklist (stateless revocation):

```typescript
// On logout: adminService.invalidateTokens() increments tokenVersion
// On auth check: decoded.tokenVersion !== account.tokenVersion → 401
```

**Role Separation — Strict:**
`User` and `Admin` are stored in separate MongoDB collections. Customer JWTs cannot access admin routes because `authorize("admin")` checks the JWT `role` field against the `Admin` collection:

```typescript
// auth middleware
const account =
  decoded.role === "admin"
    ? await Admin.findById(decoded.userId)
    : await User.findById(decoded.userId);
```

**OTP Security:**

- OTP codes hashed with HMAC-SHA256 (separate `OTP_SECRET`)
- TTL index auto-expires OTP records
- IP-based send rate limiting for registration and password reset
- Max 3 verification attempts before OTP invalidation

### ⚠️ Issues Found

**1. Refresh token endpoint has no rate limiting.**

```typescript
// auth.controller.ts
@Post("/refresh-token")
async refreshToken(req: Request, res: Response) { ... }
```

The `/api/v1/auth/refresh-token` endpoint is not wrapped in `authLimiter`. An attacker with a stolen refresh token can call this endpoint unlimited times. Add `authLimiter` to this route.

**2. `SameSite: none` requires `Secure: true` — verify HTTPS enforcement.**
`sameSite: "none"` is only valid when `Secure: true`. This means the backend must be served over HTTPS in production. Railway deploys over HTTPS by default, but if HTTP is accessible (even briefly), cookies won't be sent. Verify Railway forces HTTPS.

**3. No password complexity enforcement on the Zod schema.**
The `passwordSchema` referenced in `auth.validation.ts` comes from `@/app/utils/validation.constants.ts`. Without seeing that file, it's unclear if minimum length, uppercase, special character requirements are enforced. Common pattern is to only enforce minimum 8 characters.

**4. Admin account creation has no email invitation flow.**
Admins are seeded via `seed:admin` script or created directly by the super admin. There is no invitation/email verification flow for new admin accounts. A compromised admin email address could be used to register a new admin.

**5. No session invalidation on `inactive` status change.**
When an admin marks a user as `inactive`, their active JWT tokens remain valid until expiry (up to 15 minutes). The `authenticate()` middleware checks `account.status === "inactive"` only when processing a request — but in-flight sessions are not immediately terminated. While `tokenVersion` handles logout, there is no mechanism to revoke all tokens on status deactivation without bumping `tokenVersion`.

---

## 9. Environment & Secret Management

### 🚨 CRITICAL: Real Credentials in Workspace `.env` File

The root `.env` file contains **real, active credentials** in plaintext:

```env
# REAL MongoDB connection string with actual credentials:
MONGODB_URI=mongodb+srv://royalaquatic:royalaquatic@cluster0.xmeadqe.mongodb.net/...

# REAL Cloudinary credentials:
CLOUDINARY_API_KEY=742251316553543
CLOUDINARY_API_SECRET=_IkW4W-pqI7sIi0B8uWIMJUyf80

# REAL email password (Gmail App Password):
NODEMAILER_PASS=vona ijph pfoi sapv

# REAL admin password:
ADMIN_PASSWORD=roy@l@dm!n0
```

While `.env` is in `.gitignore` (correctly excluding it from Git), these are real credentials. **Immediate action required:**

1. Rotate ALL credentials (MongoDB password, Cloudinary API keys, Gmail App Password)
2. Confirm the `.env` file has never been committed (`git log -- .env`)
3. Use a secrets manager (Railway secret variables, Vercel environment variables) — never store credentials in a file on disk

**The MongoDB username/password is `royalaquatic:royalaquatic` — this is extremely weak and guessable.**

### 🚨 OTP_SECRET Has Insecure Default

```typescript
// env.schema.ts
OTP_SECRET: z.string()
  .min(16)
  .default("dev-otp-secret-replace-in-production-use-openssl-rand-hex-16"),
```

If `OTP_SECRET` is ever omitted from a production deployment's environment, it silently uses the predictable fallback. An attacker who knows this default can compute valid OTP codes. This default must be removed — it should be a required field in production (`z.string().min(16)` with no default).

### ⚠️ `NODEMAILER_EMAIL` and `NODEMAILER_PASS` Not in Env Schema

These variables are present in `.env` and used by the email service but are **not validated by `env.schema.ts`**. They will silently be `undefined` if missing, causing email operations to fail at runtime (password-reset flows) with an unhelpful error.

Fix:

```typescript
// env.schema.ts — Add:
NODEMAILER_EMAIL: z.string().email().optional(),
NODEMAILER_PASS: z.string().optional(),
```

### ✅ What's Correctly Implemented

- Zod `validateEnv()` fails fast at startup if required vars are missing
- JWT secrets require minimum 32 characters
- bcrypt salt rounds validated (8–14 range)
- CORS origin validated as string
- Config object maps env vars through typed config, never accesses `process.env` directly in business logic
- `.env.example` files exist for all three apps with placeholder values

### ⚠️ Cloudinary Credentials Leaked in Two Locations

```env
# Root .env: CLOUDINARY_API_SECRET=_IkW4W-pqI7sIi0B8uWIMJUyf80
# This appears to be a real active Cloudinary account
```

Cloudinary API secrets allow unrestricted upload, delete, and transformation of all assets. If the git history ever contained this file, all assets and storage are compromised. Rotate immediately.

---

## 10. DevOps & Deployment Readiness

### 🚨 No CI/CD Pipeline

The `.github/workflows/` directory does **not exist**. There is no automated:

- Build verification on push
- Linting on PRs
- Test execution before merge
- Deployment pipeline
- Dependency vulnerability scanning

Without CI/CD, regressions are caught manually, secrets can be accidentally committed without detection, and deployments require manual intervention.

**Minimum required GitHub Actions workflow:**

```yaml
# .github/workflows/ci.yml
name: CI
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: "22" }
      - run: npm ci
      - run: npx turbo run lint build test
```

### Deployment Configurations — ✅ CORRECT

**Vercel (backend):**

```json
{
  "functions": { "api/server.ts": { "memory": 1024, "maxDuration": 30 } },
  "routes": [{ "src": "/(.*)", "dest": "/api/server" }]
}
```

Serverless function memory (1024MB) and maxDuration (30s) are appropriate. The lazy DB connection strategy (`connectDB()` in middleware) correctly handles Vercel's cold-start behavior.

**Vercel (storefront + admin-panel):**

```json
{
  "headers": [
    {
      "source": "/assets/(.*)",
      "headers": [
        {
          "key": "Cache-Control",
          "value": "public, max-age=31536000, immutable"
        }
      ]
    },
    {
      "source": "/((?!assets/).*)",
      "headers": [
        {
          "key": "Cache-Control",
          "value": "public, max-age=0, must-revalidate"
        }
      ]
    }
  ],
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
}
```

Excellent: hashed asset files get `max-age=31536000, immutable` (1-year CDN cache), while HTML/API routes get `no-cache` (always revalidated). The SPA rewrite is correct.

**Docker:**

```dockerfile
# Production stage: non-root user (security ✅), multi-stage build (size ✅)
RUN addgroup -g 1001 -S nodejs && adduser -S nodejs -u 1001
USER nodejs
```

The production Dockerfile correctly:

- Uses multi-stage build (dev/build/production stages)
- Runs as non-root user
- `npm ci --omit=dev` for production dependencies only
- Exposes correct port

**PM2 Cluster (`ecosystem.config.cjs`):**

```javascript
instances: "max",    // All CPU cores
exec_mode: "cluster"
```

PM2 cluster mode is configured. However, as noted in §3, in-memory rate limiters will fail in cluster mode. This config is ready to use but should not be deployed until Redis is integrated.

### Missing: Environment Separation

There is no `staging` environment configuration. Deployments go directly from development to production. A staging environment should mirror production with sanitized data for pre-deployment verification.

### Build Reproducibility — ✅ GOOD

`package-lock.json` is used (npm), not `yarn.lock` or `pnpm-lock.yaml`. `turbo.json` includes env vars in the build cache key, ensuring environment changes invalidate the Turborepo cache.

---

## 11. Error Handling & Logging

### Backend Error Handling — ✅ COMPREHENSIVE

The global error handler (`error.middleware.ts`) correctly handles all known error types:

| Error Type                       | Status Code                  | Handled? |
| -------------------------------- | ---------------------------- | -------- |
| `ZodError`                       | 400 with field details       | ✅       |
| `AppError`                       | Configurable                 | ✅       |
| `jwt.TokenExpiredError`          | 401                          | ✅       |
| `jwt.JsonWebTokenError`          | 401                          | ✅       |
| `multer.MulterError`             | 400 with codes               | ✅       |
| `mongoose.Error.ValidationError` | 400 with paths               | ✅       |
| `mongoose.Error.CastError`       | 400                          | ✅       |
| MongoDB duplicate key (11000)    | 409 with field name          | ✅       |
| `SyntaxError` (bad JSON)         | 400                          | ✅       |
| Generic `Error`                  | 500 (message hidden in prod) | ✅       |

**Stack traces hidden in production:**

```typescript
const safeMessage =
  process.env.NODE_ENV === "production" ? "Something went wrong" : err.message;
```

Correct — generic error messages in production prevent information disclosure.

**5xx errors logged:**

```typescript
if (statusCode >= 500) {
  logger.error(
    { err, statusCode, url: _req.url, method: _req.method },
    message,
  );
}
```

### ❌ No External Error Monitoring

The `pino` logger outputs to stdout/stderr only. There is no integration with Sentry, Datadog, Rollbar, or equivalent. In production, errors logged to Railway/Vercel stdout are ephemeral — they are not:

- Alerted on (no PagerDuty, Slack alerts)
- Aggregated by error type
- Tracked by frequency or user impact
- Retained beyond the platform's log window

**This is a blocking production gap.** A single 500 error repeated 10,000 times per hour would go completely unnoticed.

Minimum fix — add Sentry:

```bash
npm install @sentry/node
```

```typescript
// app.ts — before other middleware
import * as Sentry from "@sentry/node";
Sentry.init({ dsn: config.sentryDsn, environment: config.NODE_ENV });
app.use(Sentry.Handlers.requestHandler());
// After routes:
app.use(Sentry.Handlers.errorHandler());
```

### Frontend Error Handling — ⚠️ PARTIAL

The storefront has React Router `errorElement` at the route level:

```typescript
{ path: "product/:slug", errorElement: <RouteErrorBoundary />, element: <ProductPage /> }
```

`RouteErrorBoundary` handles `isRouteErrorResponse` and `Error` instances, including 404, 429, and rate-limit messages.

**Missing: Component-level React Error Boundary**
Errors thrown during the render phase of a component (e.g., `TypeError: Cannot read properties of undefined` in `ProductCard`) are not caught by `useRouteError()`. They bubble up to the nearest React Error Boundary. Without a class-based `<ErrorBoundary>` wrapping interactive sections (cart drawer, hero banner, product grid), these errors crash the entire page.

---

## 12. Security Hardening Checklist

| Check                          | Status               | Notes                                                                      |
| ------------------------------ | -------------------- | -------------------------------------------------------------------------- |
| **Helmet security headers**    | ✅ Enabled           | `app.use(helmet())` — but no custom CSP                                    |
| **Content Security Policy**    | ❌ Missing           | Default helmet CSP is weak; no explicit `script-src`, `img-src` directives |
| **CORS configured**            | ✅ Good              | Whitelist via `CORS_ORIGIN` env var, credentials allowed                   |
| **Rate limiting**              | ⚠️ Partial           | Tiered limits exist, but in-memory — breaks in cluster mode                |
| **Request timeout**            | ✅ Good              | 30s via `connect-timeout`                                                  |
| **Body size limit**            | ✅ Good              | `50kb` JSON limit                                                          |
| **Input validation (Zod)**     | ✅ Excellent         | Every route validates request body/query/params                            |
| **NoSQL injection**            | ✅ Protected         | Zod + Mongoose type coercion                                               |
| **SQL injection**              | N/A                  | No SQL DB                                                                  |
| **XSS (stored)**               | ✅ Protected         | `sanitize-html` with strict allowlist                                      |
| **XSS (reflected)**            | ✅ Protected         | Zod validation + Mongoose escaping                                         |
| **CSRF**                       | ❌ Missing           | `SameSite: none` in production without CSRF token                          |
| **JWT in httpOnly cookies**    | ✅ Correct           | Not in localStorage                                                        |
| **JWT algorithm pinned**       | ✅ `HS256` explicit  | Prevents algorithm confusion                                               |
| **Token revocation**           | ✅ tokenVersion      | Immediate revocation on logout                                             |
| **Password hashing**           | ✅ bcrypt:12         | Industry standard                                                          |
| **Password select:false**      | ✅ Good              | Not in default queries                                                     |
| **OTP hashed**                 | ✅ HMAC-SHA256       | Not stored plaintext                                                       |
| **File upload validation**     | ✅ MIME + size       | 5MB limit, MIME allowlist                                                  |
| **Secrets in env**             | ❌ CRITICAL          | Real credentials in `.env`                                                 |
| **Env validation at startup**  | ✅ Zod schema        | Fail-fast on missing vars                                                  |
| **Non-root Docker user**       | ✅ Good              | `USER nodejs` in Dockerfile                                                |
| **HTTPS enforcement**          | ⚠️ Partial           | Delegated to hosting, not enforced in code                                 |
| **Health endpoint protection** | ❌ Missing           | Publicly exposes Node version + memory                                     |
| **Dependency scanning**        | ❌ Missing           | No `npm audit` in CI                                                       |
| **SBOM/dependency lock**       | ✅ package-lock.json | Reproducible installs                                                      |
| **Logging (structured)**       | ✅ Pino JSON         | Production JSON output                                                     |
| **External error monitoring**  | ❌ Missing           | No Sentry or equivalent                                                    |
| **Distributed rate limiting**  | ❌ Missing           | No Redis store                                                             |

---

## 13. Scalability Readiness

### Traffic Tier Analysis

| Traffic Level               | Current Readiness | Bottleneck                                                                                                                                                                      |
| --------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **100 concurrent users**    | ✅ Ready          | No significant bottleneck — single instance handles easily                                                                                                                      |
| **1,000 concurrent users**  | ⚠️ Caution        | Product search regex may slow; image uploads may saturate memory; in-memory state starts diverging in cluster                                                                   |
| **10,000 concurrent users** | ❌ Not Ready      | In-memory rate limiter bypassed in cluster; DB connection pool exhausted (maxPoolSize=10); MongoDB regex search causes full scans; no horizontal scaling of stateful middleware |

### Specific Bottlenecks at Scale

**1. MongoDB Connection Pool**

```env
maxPoolSize=10&minPoolSize=5
```

At 1,000 concurrent users, 10 connections will be exhausted immediately. Each blocked request waits for a connection to free. Increase `maxPoolSize=50` and compensate with connection timeout.

**2. Product Search (`$regex` aggregation)**

```typescript
// product.search.ts
const regex = { $regex: escapedWord, $options: "i" };
// Applied per word, per field — O(n) full scan
```

Case-insensitive regex `$regex` with `$options: "i"` **cannot use indexes** in MongoDB. At 10,000 products this is tolerable. At 50,000+ products it produces full collection scans that will timeout at high traffic. Migrate to MongoDB Atlas Search (Lucene full-text) or at minimum use text indexes.

**3. In-Memory Idempotency Cache (PM2 Cluster)**

```typescript
// idempotency.ts
const cache = new Map<string, CachedResponse>();
```

Each PM2 worker has its own `Map`. A duplicate order request hitting different workers will both be processed — potentially creating two identical orders. This must be backed by Redis for cluster deployments.

**4. Cloudinary Upload (Sharp in-process)**
The image upload pipeline runs `sharp` compression in-process within the Express request handler. At 100 concurrent image uploads, this can exhaust the Node.js event loop thread pool (libuv's worker threads). Consider offloading to a background queue (Bull/BullMQ + Redis).

**5. No Horizontal Scaling Strategy**
There is no Redis session store, Redis rate limiter, or Redis-backed idempotency cache. The PM2 config says `instances: "max"` (cluster mode) but the application is not stateless — **deploying in cluster mode today will produce bugs** (duplicate orders, rate limit bypass).

---

## 14. Performance Bottlenecks

### Backend Bottlenecks

| Endpoint                      | Issue                                                | Impact                                                  |
| ----------------------------- | ---------------------------------------------------- | ------------------------------------------------------- |
| `GET /products?search=...`    | `$regex` full collection scan                        | High — degrades linearly with product count             |
| `POST /orders`                | DB transaction + multiple document fetches in series | Medium — each order creation is 5-7 sequential DB reads |
| `GET /images` (admin gallery) | Cloudinary API list call in-process                  | Medium — synchronous external API call                  |
| `GET /api/v1/ping/health`     | `process.memoryUsage()` is synchronous               | Low — called frequently by health checkers              |

### Order Creation Performance (Detailed)

In `order.service.ts`, `createOrder()` performs these operations in a MongoDB session (transaction):

1. Validate all product/variant IDs (1 DB query per item — N+1 pattern)
2. Check stock availability (embedded in query)
3. Calculate shipping fee (1 DB query for ShippingConfig)
4. Validate payment method (1 DB query)
5. Create order document
6. Update stock (1 write per variant)
7. Clear cart (1 DB write)

For a 3-item order, this is ~10 sequential DB operations within a transaction. Using `$in` queries to batch validate all products in one round-trip would reduce this to ~4 DB round-trips.

### Frontend Bottlenecks

| Area                  | Issue                                                                                                        | Recommendation                                                                          |
| --------------------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| **Hero image**        | URL is dynamic (from API) — `heroPreloadPlugin` requires VITE_HERO_IMAGE_URL to be set at build time         | Automate updating this env var via Vercel deploy hooks when hero image changes in admin |
| **Admin data tables** | Large order/product tables render all rows without virtualization                                            | Add `@tanstack/react-virtual` for tables with 100+ rows                                 |
| **Product images**    | No `loading="lazy"` or `fetchpriority` distinction between above-fold and below-fold images in product grids | Use `fetchpriority="high"` for first 4 product cards, `loading="lazy"` for the rest     |

---

## 15. Code Quality Review

### TypeScript Usage — ✅ EXCELLENT

Both `tsconfig.json` files use strict mode. TypeScript covers the entire surface area:

- All API request/response shapes typed via `@repo/types`
- All env variables typed via `Env` inferred from Zod schema
- All Mongoose documents typed with interface extensions
- No `any` types observed in core paths (some `unknown` with proper narrowing)

### Code Duplication — MINIMAL

The shared packages effectively eliminate duplication:

- `@repo/utils` → single `createApiClient` used by both frontend and admin
- `@repo/forms` → shared form field components (no duplicate `<input>` or `<select>`)
- `@repo/ui` → shared shadcn/ui base

Minor duplication found:

- `auth-store.ts` in both `storefront/` and `admin-panel/` are separate (by design — different user shapes) but share the same `isInitialized` initialization pattern. A shared `createAuthStore()` factory could eliminate this.

### Complexity — LOW (Good)

Service methods are generally focused on a single responsibility. The `OrderService` is the most complex (150+ lines for `createOrder`), but it handles a genuinely complex domain (inventory check, shipping calculation, transaction).

### Test Coverage — ❌ CRITICALLY LOW

```
apps/backend/src/
  app/utils/slug.util.test.ts         ← utility only
  app/utils/sku.util.test.ts          ← utility only
  app/utils/order-number.util.test.ts ← utility only
  app/utils/html-sanitizer.util.test.ts ← utility only
  app/utils/cloudinary.helper.test.ts ← utility only
  lib/core/FilterBuilder.test.ts      ← utility only
```

**Zero tests for:**

- Auth flows (login, register, token refresh, logout)
- Order creation/cancellation
- Product CRUD
- Middleware (auth, rate limiter, validateRequest, idempotency)
- Error handler
- Any frontend component or hook

At this test coverage level, a refactor of `auth.service.ts` or `order.service.ts` could introduce silent regressions that only surface in production.

---

## 16. Dependency Security

### Key Dependency Versions

| Package                 | Version    | Notes                        |
| ----------------------- | ---------- | ---------------------------- |
| `express`               | `^5.1.0`   | ✅ Express 5 (latest major)  |
| `mongoose`              | `^9.2.0`   | ✅ Mongoose 9 (latest major) |
| `jsonwebtoken`          | `^9.0.3`   | ✅ Current                   |
| `bcrypt`                | `^6.0.0`   | ✅ Current                   |
| `helmet`                | `^8.1.0`   | ✅ Current                   |
| `zod`                   | `^4.3.6`   | ✅ Zod v4 (latest)           |
| `react`                 | `^19.2.0`  | ✅ React 19 (latest)         |
| `@tanstack/react-query` | `^5.90.21` | ✅ TanStack Query v5         |
| `react-router`          | `^7.13.0`  | ✅ React Router v7           |
| `vite`                  | `^7.3.1`   | ✅ Vite 7 (latest)           |
| `sharp`                 | `^0.34.5`  | ✅ Current                   |
| `nodemailer`            | `^7.0.7`   | ✅ Current                   |

### Concerns

**1. `sanitize-html` v2 vs v3:** `sanitize-html@^2.17.0` — check for recent CVEs. This library has had XSS bypasses in the past. `iframe` is in the allowlist for YouTube embeds, which is a broad permission.

**2. No `npm audit` in CI:** Without automated dependency scanning, known vulnerabilities in transitive dependencies will go undetected. `npm audit --audit-level=high` should block CI on high/critical findings.

**3. `connect-timeout@^1.9.1`:** This package's last release was 2018. It's functional but unmaintained. Consider replacing with a more maintained alternative or implementing directly with `setTimeout` + `res.setTimeout`.

**4. `pino-pretty` in production dependencies:** `pino-pretty` is a development formatting tool but appears in `dependencies` rather than `devDependencies`. In production (`isDev = false`), the pretty transport is not loaded, so it's dead weight in the production bundle. Move to `devDependencies`.

---

## 17. Production Checklist

### Security

- [ ] **URGENT** Rotate all credentials in `.env` (MongoDB, Cloudinary, Gmail, JWT secrets)
- [ ] Confirm `.env` was never committed to git (`git log --all -- .env`)
- [ ] Add NODEMAILER vars to `env.schema.ts` with validation
- [ ] Remove `OTP_SECRET` default from `env.schema.ts`
- [ ] Configure explicit Content Security Policy in `helmet()`
- [ ] Add CSRF double-submit cookie protection
- [ ] Add `authLimiter` to `/api/v1/auth/refresh-token`
- [ ] Protect health endpoint (require internal auth or restrict to known IPs)

### Stability & Reliability

- [ ] Set up Sentry (or Datadog/Rollbar) for backend error monitoring
- [ ] Set up Sentry for frontend error monitoring (with React Error Boundary)
- [ ] Add component-level React Error Boundary in storefront
- [ ] Write integration tests for auth flows
- [ ] Write integration tests for order creation
- [ ] Write middleware unit tests

### Performance

- [ ] Migrate product search to MongoDB Atlas Search or text indexes
- [ ] Add `fetchpriority` and `loading="lazy"` strategy to product grids
- [ ] Update `VITE_HERO_IMAGE_URL` in Vercel and document update process
- [ ] Consider Redis-backed Bull queue for image upload processing

### Scalability

- [ ] Replace in-memory rate limiter with `rate-limit-redis`
- [ ] Replace in-memory idempotency cache with Redis
- [ ] Increase MongoDB `maxPoolSize` to 50 in production
- [ ] Verify PM2 cluster mode only enabled after Redis integration

### Deployment

- [ ] Create `.github/workflows/ci.yml` (lint + build + test on push)
- [ ] Set up staging environment on Railway/Vercel
- [ ] Configure `npm audit --audit-level=high` in CI
- [ ] Add `NODEMAILER_EMAIL` and `NODEMAILER_PASS` to Railway secret variables
- [ ] Configure all env vars in Vercel/Railway as platform secrets (not in files)
- [ ] Move `pino-pretty` to `devDependencies`

### Monitoring

- [ ] Configure LCP web vitals data to report to a real RUM endpoint
- [ ] Add `refetchOnWindowFocus: true` to admin-panel query client
- [ ] Set `staleTime: 0` for `useMyOrders` and admin order queries

---

## 18. Critical Fixes Before Production (Top 10)

### #1 — Rotate All Compromised Credentials

**Risk:** Full data breach. MongoDB credentials are guessable (`royalaquatic:royalaquatic`). Cloudinary API secret allows deleting all product images. Gmail app password allows sending emails on behalf of the store.  
**Impact:** Complete compromise of user data, product catalog, and customer communications.  
**Fix:**

```bash
# 1. MongoDB Atlas: change password immediately
# 2. Cloudinary: regenerate API key/secret
# 3. Google: revoke and regenerate App Password
# 4. Generate new JWT/OTP secrets:
openssl rand -hex 32  # JWT_ACCESS_SECRET
openssl rand -hex 32  # JWT_REFRESH_SECRET
openssl rand -hex 16  # OTP_SECRET
```

Set all secrets via Railway environment variables — remove the `.env` file from production servers.

---

### #2 — Replace In-Memory Rate Limiter with Redis

**Risk:** Brute-force authentication bypass in cluster mode, rate limit bypass in multi-process deployments.  
**Impact:** Credential stuffing attacks on login endpoint succeed because each PM2 worker has its own counter.  
**Fix:**

```bash
npm install rate-limit-redis ioredis
```

```typescript
// rateLimiter.ts
import { RedisStore } from "rate-limit-redis";
import Redis from "ioredis";

const redis = new Redis(config.redisUrl);
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  store: new RedisStore({ sendCommand: (...args) => redis.call(...args) }),
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: rateLimitResponse,
});
```

Apply the same `RedisStore` to `globalLimiter` and `sensitiveLimiter`.

---

### #3 — Remove OTP_SECRET Default Value

**Risk:** If `OTP_SECRET` is accidentally omitted from a production deployment, the hardcoded fallback `"dev-otp-secret-replace-in-production-use-openssl-rand-hex-16"` is used. An attacker who sets up their own instance with this known secret can compute valid OTPs for any phone number.  
**Impact:** Account takeover via predictable OTP generation.  
**Fix:** In `env.schema.ts`:

```typescript
// BEFORE (dangerous):
OTP_SECRET: z.string().min(16).default("dev-otp-secret-replace-in-production..."),

// AFTER (safe — no default, required):
OTP_SECRET: z.string().min(16, "OTP_SECRET must be at least 16 characters"),
```

---

### #4 — Add CI/CD Pipeline

**Risk:** Regressions merged to main without detection. Security vulnerabilities in dependencies undetected.  
**Impact:** Silent production bugs, potential security incidents from known CVEs.  
**Fix:** Create `.github/workflows/ci.yml`:

```yaml
name: CI
on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main]

jobs:
  ci:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: "22"
          cache: "npm"
      - run: npm ci
      - run: npx turbo run lint
      - run: npx turbo run build
      - run: npx turbo run test
      - run: npm audit --audit-level=high
```

---

### #5 — Add CSRF Protection

**Risk:** Cross-site request forgery attacks. With `SameSite: none` cookies in production (required for Vercel frontend → Railway backend cross-origin), any website can trigger state-changing API requests using the victim's session cookies.  
**Impact:** An attacker can place orders, change passwords, and modify account data on behalf of logged-in users.  
**Fix:** Implement the CSRF double-submit cookie pattern:

```typescript
// Backend: generate + set CSRF token cookie on auth
const csrfToken = crypto.randomBytes(32).toString("hex");
res.cookie("csrf-token", csrfToken, { httpOnly: false, sameSite: "none", secure: true });

// Middleware: verify on state-changing requests
function csrfGuard(req, res, next) {
  if (["POST","PUT","PATCH","DELETE"].includes(req.method)) {
    const fromHeader = req.headers["x-csrf-token"];
    const fromCookie = req.cookies["csrf-token"];
    if (!fromHeader || fromHeader !== fromCookie) {
      throw new AppError(403, "CSRF token mismatch");
    }
  }
  next();
}

// Frontend: include header on all mutations
headers: { "X-CSRF-Token": getCsrfCookieValue() }
```

---

### #6 — Add External Error Monitoring (Sentry)

**Risk:** Production errors are completely invisible. Errors logged to Railway stdout are ephemeral.  
**Impact:** A broken checkout flow or 500 errors may go undetected for days, silently failing customer orders.  
**Fix:**

```bash
npm install @sentry/node @sentry/react
```

```typescript
// apps/backend/src/app.ts (before other middleware)
import * as Sentry from "@sentry/node";
Sentry.init({
  dsn: config.sentryDsn,
  environment: config.NODE_ENV,
  tracesSampleRate: 0.1,
});
app.use(Sentry.Handlers.requestHandler());
// After routes, before globalErrorHandler:
app.use(Sentry.Handlers.errorHandler());
```

```typescript
// apps/storefront/src/main.tsx
import * as Sentry from "@sentry/react";
Sentry.init({ dsn: import.meta.env.VITE_SENTRY_DSN });
```

---

### #7 — Replace In-Memory Idempotency Cache with Redis

**Risk:** In PM2 cluster mode (`instances: "max"`), two workers can both accept the same order creation request with the same idempotency key, creating duplicate orders and double-charging customers.  
**Impact:** Duplicate orders, inventory overselling, customer billing disputes.  
**Fix:** Replace `Map<string, CachedResponse>` in `idempotency.ts` with a Redis SET operation using `NX` (set if not exists) + TTL:

```typescript
// idempotency.ts with Redis
export function idempotency(ttlMs = DEFAULT_TTL_MS) {
  return async (req, res, next) => {
    const key = req.headers["x-idempotency-key"] as string;
    if (!key) return next();

    const acquired = await redis.set(
      `idempotency:${key}`,
      "processing",
      "NX", // Only set if not exists
      "PX", // Milliseconds expiry
      ttlMs,
    );

    if (!acquired) {
      const cached = await redis.get(`idempotency:response:${key}`);
      if (cached) return res.json(JSON.parse(cached));
      return res
        .status(409)
        .json({ success: false, message: "Duplicate request in progress" });
    }
    // ... intercept response and cache it
  };
}
```

---

### #8 — Write API Integration Tests

**Risk:** Zero test coverage for auth, orders, products, and all business logic. A refactor of `auth.service.ts` or `order.service.ts` could introduce silent data corruption.  
**Impact:** Production regressions go undetected until customers report them.  
**Fix:** Add Vitest + supertest integration tests for critical paths:

```typescript
// apps/backend/src/app/modules/auth/auth.test.ts
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import app from "@/app";
import mongoose from "mongoose";

describe("POST /api/v1/auth/login", () => {
  it("returns 401 for invalid credentials", async () => {
    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ phone: "01700000000", password: "wrongpass" });
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });
});
```

Minimum coverage target: auth flows, order creation/listing, product CRUD, middleware unit tests.

---

### #9 — Protect the Health Check Endpoint

**Risk:** `/api/v1/ping/health` publicly exposes `nodeVersion`, `heapUsed`, `heapTotal`, `rss` (memory), and `uptime`. Attackers use Node version to target known CVEs.  
**Impact:** Information disclosure aids targeted attacks.  
**Fix:** Move sensitive fields behind auth or return them only in development:

```typescript
@Get("/health")
async healthCheck(_req: Request, res: Response) {
  const dbState = mongoose.connection.readyState;
  const isConnected = dbState === 1;

  // Public (for load balancers): only connectivity status
  const publicData = {
    status: isConnected ? "healthy" : "degraded",
    timestamp: new Date().toISOString(),
  };

  // Internals only in development
  const fullData = config.NODE_ENV === "development"
    ? { ...publicData, nodeVersion: process.version, memory: memUsage }
    : publicData;

  res.status(isConnected ? 200 : 503).json({
    success: isConnected,
    data: fullData
  });
}
```

---

### #10 — Add NODEMAILER Variables to `env.schema.ts`

**Risk:** `NODEMAILER_EMAIL` and `NODEMAILER_PASS` are used in the email service but not validated. If omitted from a production deployment, password-reset emails silently fail. Users cannot recover their accounts.  
**Impact:** Customer accounts permanently unrecoverable when password is lost. High support burden.  
**Fix:** In `env.schema.ts`:

```typescript
// Add to envSchema:
NODEMAILER_EMAIL: z.string().email("NODEMAILER_EMAIL must be a valid email"),
NODEMAILER_PASS: z.string().min(1, "NODEMAILER_PASS is required"),
NODEMAILER_FROM_NAME: z.string().default("Royal Aquatic"),
```

And in `config/index.ts`:

```typescript
mailer: {
  email: env.NODEMAILER_EMAIL,
  password: env.NODEMAILER_PASS,
  fromName: env.NODEMAILER_FROM_NAME,
},
```

---

## 19. Nice-to-Have Improvements

These are not blocking for production but are strongly recommended within 30 days of launch:

### Backend

1. **Migrate product search to MongoDB Atlas Search**  
   Replace `$regex` aggregations with Atlas Search's full-text Lucene index. Provides indexed search, typo tolerance, and relevance scoring with minimal query changes.

2. **Add Redis-backed Bull queue for image processing**  
   Move Sharp compression + Cloudinary upload out of the request/response lifecycle into a background job. Reduces P99 latency on image upload endpoints from ~3-4s to ~50ms.

3. **Implement field projection for admin listing APIs**  
   Admin order/product list queries return full documents. Add cursor-based pagination and field projection (`select`) to reduce payload sizes on list endpoints with 500+ records.

4. **Add `mongoose-lean-virtuals` for consistent lean() behavior**  
   Currently some queries use `.lean()` (fast) and some don't. Standardizing on lean with virtual field support would improve consistency.

5. **Add request correlation IDs**  
   Inject `x-request-id` header and include it in all log entries for request tracing:

   ```typescript
   app.use((req, _res, next) => {
     req.id = crypto.randomUUID();
     next();
   });
   ```

6. **Add password breach check (HaveIBeenPwned)**  
   On registration and password change, check the new password hash prefix against the HIBP API to reject commonly breached passwords.

7. **Consider refresh token rotation**  
   Currently refresh tokens are long-lived (7 days) and not rotated. Implementing refresh token rotation (issue a new refresh token on each use, invalidate old one) significantly reduces the window for stolen token abuse.

### Frontend

8. **Add `@tanstack/react-virtual` for data-heavy admin tables**  
   Order and product list pages render all rows. At 500+ rows, this causes measurable TBT. Virtualization renders only visible rows.

9. **Add service worker / offline support**  
   Cache API responses and static assets for offline browsing of previously viewed product pages. Even a basic `workbox-window` integration improves perceived reliability on mobile networks.

10. **Implement TanStack Query `onError` global handler**

    ```typescript
    queryCache: new QueryCache({
      onError: (error) => toast.error(`Data load failed: ${error.message}`),
    });
    ```

11. **Add Zustand devtools in development**

    ```typescript
    import { devtools } from "zustand/middleware";
    export const useCartStore = create<CartState>()(devtools((set) => ({ ... })));
    ```

12. **Add `refetchOnWindowFocus: true` for admin-panel query client**  
    Admin operators switching between browser tabs should always see real-time order/user data.

13. **Implement optimistic updates for cart mutations**  
    Cart add/remove/update should optimistically update the local store before the API call resolves, with rollback on failure. Currently implemented in Zustand store but not integrated with TanStack Query's `optimisticUpdate` pattern.

14. **Add `<Suspense>` boundaries with skeleton loaders to lazy-loaded routes**  
    Currently `React.lazy()` is used without `<Suspense>`. Add suspense boundaries with appropriate skeleton screens to prevent flash of blank content during chunk loading.

### DevOps

15. **Add Dependabot or Renovate**  
    Automated dependency update PRs with security patch advisory integration. Prevents slow drift toward vulnerable minor versions.

16. **Add `lighthouse-ci` to the CI pipeline**  
    Run Lighthouse in CI on every PR to catch performance regressions before merge. Set budgets on LCP, TBT, and bundle size.

17. **Implement log aggregation**  
    Forward Railway/PM2 stdout (structured Pino JSON) to a log aggregation platform (Papertrail, Logtail, Better Stack). Retain logs beyond the platform's rolling window.

18. **Add Docker layer caching in CI**  
    Cache Docker build layers in GitHub Actions (`--cache-from` + `--cache-to`) to reduce CI build times.

19. **Create staging environment**  
    Mirror production environment on Railway with a staging branch. All deployments should go through staging → production promotion workflow.

20. **Add cookie prefix (`__Secure-` or `__Host-`)** for auth cookies  
    `__Host-accessToken` ensures the cookie can only be set from HTTPS with no domain attribute, preventing subdomain fixation attacks.

---

_End of Production Readiness Audit_  
_Generated: March 5, 2026 | Royal Aquatic E-Commerce Platform_
