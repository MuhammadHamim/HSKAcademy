# HSKAcademy System-Level Performance, Reliability, and Automation Plan

Date: 2026-03-30
Scope: apps/backend, apps/admin-panel, apps/learning-web, shared packages

## What Was Checked
- Static architecture and code-path review for backend, admin panel, and learner web.
- Error handling and failure isolation paths.
- Load-related hotspots in data access, rendering, and network behavior.
- Build and type-safety checks.

## Validation Run Summary
- Typecheck: pass (`npm run typecheck`)
- Production builds: pass for backend, learning-web, and admin-panel
- Tests: no test files found in repository (`vitest` exits with code 1 in backend)

## Current Strengths
- Central request error handling exists and normalizes known error types.
  - `apps/backend/src/lib/errors/error.middleware.ts`
- Controller route handlers are wrapped with async error forwarding.
  - `apps/backend/src/lib/core/registerControllers.ts`
- DB availability guard and health route exist.
  - `apps/backend/src/app.ts`
  - `apps/backend/src/app/modules/ping/ping.controller.ts`
- Rate limiting is applied for global and auth paths.
  - `apps/backend/src/lib/middlewares/rateLimiter.ts`
- Local Docker stack has restart policy and backend healthcheck.
  - `docker-compose.local.yml`
- Frontend apps use route-level lazy loading.
  - `apps/learning-web/src/Route/routes.tsx`
  - `apps/admin-panel/src/App.tsx`

## High Priority Findings (Fix First)

### 1) DB Health Can Report False Positive After Disconnect
Evidence:
- `isDbConnected()` currently returns `readyState === 1 || dbConnected`.
  - `apps/backend/src/lib/db.ts`
- `dbConnected` is set to `true` on initial connect, but there is no disconnect event handler to reset it.
  - `apps/backend/src/lib/db.ts`

Impact:
- If Mongo disconnects after startup, health/circuit-breaker logic can continue to treat DB as available.
- This weakens failure isolation and can increase 5xx spikes under load.

Recommendation:
- Replace with direct `mongoose.connection.readyState === 1` check only, or subscribe to connection events (`connected`, `disconnected`, `error`) and keep state synchronized.

### 2) Progress Writes Use Read-Modify-Save Pattern (Concurrency Risk)
Evidence:
- In-memory array find and mutate followed by `progress.save()` for attempt updates.
  - `apps/backend/src/app/modules/progress/progress.repository.ts`

Impact:
- Under concurrent submissions, this pattern can lose updates or create write contention.
- This is one of the highest write-frequency paths in the learner experience.

Recommendation:
- Move to atomic updates using `$inc`, `$set`, and `arrayFilters`, or redesign to one document per (user, course, lesson, exercise) for write-heavy attempts.
- Add idempotency key per attempt batch on backend.

### 3) Admin List Retrieval Has Hidden Pagination Mismatch
Evidence:
- Backend query builder hard caps page size at 100.
  - `apps/backend/src/lib/core/QueryBuilder.ts`
- Admin UI requests `limit: 500` in multiple managers.
  - `apps/admin-panel/src/features/exercises/ExercisesManager.tsx`
  - `apps/admin-panel/src/features/vocabulary/VocabularyManager.tsx`
  - `apps/admin-panel/src/features/grammar/GrammarManager.tsx`
  - `apps/admin-panel/src/features/readings/ReadingsManager.tsx`
  - `apps/admin-panel/src/features/curriculum/CurriculumWorkspace.tsx`
- Shared hook unwraps only `data`, dropping `meta` from paginated APIs.
  - `packages/queries/src/index.ts`

Impact:
- Admin pages can silently show only first 100 records as data grows.
- This becomes a logical and operational failure for content management at scale.

Recommendation:
- Return `{ data, meta }` from `useAdminListQuery` (or add `useAdminListQueryWithMeta`).
- Add visible paging controls and server-driven page navigation in admin managers.

### 4) No Automated Tests in Repository
Evidence:
- No `*.test.*` or `*.spec.*` files found.

Impact:
- One regression can break critical learning or admin flows without safety net.
- Reliability under load/error cannot be confidently verified in CI.

Recommendation:
- Add minimal but meaningful tests first:
  - Backend integration tests: auth, progress batch tracking, import dry-run/import.
  - Frontend critical flow tests: lesson loader + exercises submit, admin import flow.

## Medium Priority Findings

### 5) Lesson Loader Eagerly Fetches All Tab Data and Duplicates Vocabulary Work
Evidence:
- Lesson route loader fetches vocabulary/readings/grammar/exercises/characters upfront.
  - `apps/learning-web/src/pages/LessonPage.loader.ts`
- Characters endpoint derives characters by loading vocabulary again.
  - `apps/backend/src/app/modules/lesson/lesson.controller.ts`

Impact:
- Slower first paint for lessons, especially on weaker networks.
- Redundant backend query load.

Recommendation:
- Phase 1: lazy-load non-initial tabs (for example, load vocabulary + first visible tab first).
- Phase 2: derive characters client-side from already-fetched vocabulary or cache server-side derivation.

### 6) Media Upload Uses In-Memory File Buffer
Evidence:
- `multer.memoryStorage()` with up to 20MB per request.
  - `apps/backend/src/app/modules/media/media.controller.ts`

Impact:
- Concurrent uploads can pressure Node memory.
- Under burst admin uploads, this can cause latency spikes or process instability.

Recommendation:
- Prefer streaming directly to cloud storage with backpressure and request timeouts.
- Enforce per-user upload concurrency limits and queue heavy uploads.

### 7) Import Endpoint Processes Items Sequentially
Evidence:
- Looping `for` with `await updateOne` for each item.
  - `apps/backend/src/app/modules/import-export/import.controller.ts`

Impact:
- Slow large imports and high DB round-trip count.

Recommendation:
- Add `bulkWrite` path with chunking (for example 200-500 operations per chunk).
- Persist import job status for resumable/retriable processing.

### 8) API Client Has No Timeout or Cancellation
Evidence:
- Axios client created without timeout/cancel policy.
  - `packages/utils/src/createApiClient.ts`

Impact:
- Requests can hang longer than desired and degrade UX under degraded network.

Recommendation:
- Add sane default timeout (for example 10-15s), plus optional per-request override.
- Add cancellation support for route transitions and stale requests.

### 9) Admin Bundle Has Very Large Initial Vendor Chunk
Evidence:
- Production build warns large chunks.
- Entry chunk statically imports a very large vendor chunk (`vendor-weh`).
  - `apps/admin-panel/dist/assets/index-DLc_LZ7J.js`

Impact:
- Slower first load and route bootstrap on low-end devices/network.

Recommendation:
- Revisit chunk strategy to avoid a monolithic vendor chunk loaded on initial route.
- Defer heavy editor-only dependencies to editor pages.

### 10) Lesson Content Query Freshness Is Set to 0
Evidence:
- `LESSON_CONTENT_STALE_TIME_MS = 0`.
  - `packages/queries/src/index.ts`

Impact:
- Frequent refetch pressure for high-traffic lesson endpoints.

Recommendation:
- Use short stale time (for example 30-120s) with targeted invalidation after admin publish/import.

## Self-Healing Assessment

### What Exists
- Local container restart/healthcheck policy (`restart: unless-stopped`, health probe).
  - `docker-compose.local.yml`
- Per-request error containment and response normalization.
  - `apps/backend/src/lib/errors/error.middleware.ts`
- Route-level async error forwarding.
  - `apps/backend/src/lib/core/registerControllers.ts`

### What Is Missing (System-Level)
- No process-level crash handlers (`uncaughtException`, `unhandledRejection`) for non-serverless runtime.
- No graceful shutdown routine (`SIGTERM`, `SIGINT`, connection close, drain in-flight requests).
- No queue/worker and dead-letter strategy for heavy or failure-prone tasks.
- No resilience policy around external dependencies (timeouts, retry budgets, circuit breaker wrappers).

Conclusion:
- A single request failure will not usually break the app, but certain infrastructure/runtime failures can still cascade in non-serverless modes.
- Self-healing is partial, not comprehensive.

## Load Readiness Estimate

### Moderate Scale (about 200-500 concurrent learners)
- Likely workable with current setup if DB sizing and indexes are correct.
- Biggest pressure points: lesson eager loading and progress write pattern.

### High Scale (about 2000+ concurrent learners)
- Not ready without architectural upgrades.
- Required before this scale:
  - Atomic progress write path redesign
  - Admin pagination/meta redesign
  - Distributed resilience controls (rate limit storage, queueing for heavy workflows)
  - Observability and load-test gates in CI/CD

## Backend Improvement Plan
- Fix DB health truth source in `db.ts`.
- Add process lifecycle hooks and graceful shutdown in `server.ts`.
- Refactor progress write path to atomic updates.
- Add `bulkWrite`-based import path and background job option.
- Add API timeouts and retry/circuit-breaker wrappers around external calls.
- Add endpoint-level performance telemetry and error-rate alerts.

## Learner-Web Improvement Plan
- Lazy-load lesson tab data progressively instead of all at once.
- Reduce duplicate fetching (characters from vocabulary).
- Tune query freshness for lesson content with explicit invalidation.
- Keep offline-first progress UX, but add stronger reconciliation conflict strategy.

## Admin-Panel Improvement Plan
- Introduce first-class pagination UI and consume API `meta` everywhere.
- Split heavy bundles further and lazy-load editor-heavy modules.
- Keep guided builders but reduce continuous heavy payload stringify/parse loops where possible.

## Automation Blueprint (Including Content Upload)

### A) Content Upload Automation Pipeline
1. Source of truth
- Keep all curriculum content in versioned JSON files by course/lesson/type.

2. Preflight validation (CI + local)
- Validate schema per content type.
- Validate references: course slug, lesson order, media URL format.
- Block merge on schema/consistency errors.

3. Media automation
- Upload media in streaming/chunked mode.
- Generate manifest mapping source file -> cloud URL/publicId.
- Add retry with backoff and idempotency key per file hash.

4. Import automation
- Run dry-run first (`/api/v1/admin/import/:contentType`).
- If clean, run actual import in chunks with progress logs.
- Persist job state (`pending`, `running`, `failed`, `completed`) in DB.

5. Post-import verification
- Auto-export and checksum compare expected vs actual counts/orders.
- Post summary to release notes or CI artifacts.

6. Rollback automation
- Keep export snapshots before each import.
- One-command rollback by snapshot id and content type.

### B) Operational Automation
1. CI quality gates
- Typecheck, build, lint, tests, and basic API smoke tests.
- Add load smoke test for progress and lesson endpoints.

2. Scheduled maintenance jobs
- Data integrity checks nightly.
- Orphan/media consistency checks weekly.

3. Observability and alerting
- SLO dashboards (p95 latency, error rate, DB connect state, import job failures).
- Alert on sustained 5xx, high retry rates, and import failures.

4. Deployment safety
- Canary or staged rollout.
- Auto rollback on error-rate threshold.

### C) Failure Isolation and Self-Healing Pattern
- Separate real-time APIs from heavy jobs via queue workers.
- Use circuit breakers around external services.
- Use dead-letter queue for repeated import/media failures.
- Keep health/readiness probes strict and truth-based.

## 30-60-90 Day Execution Plan

### First 30 Days
- Fix DB health-state bug.
- Add process shutdown/crash handlers.
- Add API timeout defaults.
- Add minimum backend integration tests for auth/progress/import.
- Add admin pagination + metadata consumption in one content module first.

### Day 31-60
- Refactor progress writes to atomic strategy.
- Implement bulk import endpoint and import job status tracking.
- Shift lesson loading to progressive strategy.
- Reduce admin initial vendor chunk.

### Day 61-90
- Introduce queue-backed media/import workers and dead-letter handling.
- Add load test suite in CI (target: progress + lesson critical paths).
- Add auto rollback and full operational dashboarding.

## Suggested Engineering KPIs
- Backend p95 latency: < 250ms for core read APIs under expected load.
- Progress write success rate: >= 99.9%.
- Import automation success rate: >= 99% with resumable retries.
- Lesson first meaningful content render: improve by at least 25% after progressive loading.
- Regression escape rate: near-zero with integration test gates.

## Final Verdict
- The platform is close to solid for moderate scale, but not yet hardened for high concurrency and strict failure isolation.
- The fastest wins are: DB health fix, progress write hardening, admin pagination correctness, automated tests, and content automation pipeline.
