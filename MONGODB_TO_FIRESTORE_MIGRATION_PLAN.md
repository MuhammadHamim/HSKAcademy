# MongoDB to Firebase Firestore Migration Plan

Date: 2026-04-13
Owner: HSKAcademy
Scope: apps/backend, apps/learning-web, apps/admin-panel, packages/queries, packages/types

## 1) Executive Summary

You can migrate from MongoDB to Firebase Firestore and gain offline-first data behavior for learner and admin apps.

You should not remove backend capabilities completely.
You can remove Express as the hosting model, but you still need server-side logic via Firebase Cloud Functions (or equivalent) for secure operations that cannot run safely in client apps.

Recommended target architecture:

- Firestore as primary database.
- Firebase Authentication for learner/admin identity.
- Cloud Functions for privileged writes, media operations, scheduled tasks, and cross-document workflows.
- Firebase Hosting for web apps.
- Optional Redis removal if leaderboard and rate limiting are redesigned for Firebase-native patterns.

## 2) What The Current Codebase Tells Us

### 2.1 Current architecture coupling

- Backend is strongly Express + Mongoose based in [apps/backend/src/app.ts](apps/backend/src/app.ts#L1) and [apps/backend/src/lib/db.ts](apps/backend/src/lib/db.ts#L1).
- Backend currently registers many controllers in [apps/backend/src/app.ts](apps/backend/src/app.ts#L158).
- Frontends are tightly coupled to REST endpoints through shared query layer [packages/queries/src/index.ts](packages/queries/src/index.ts#L123).
- API base URL in both apps points to backend endpoint via VITE_API_URL in:
  - [apps/learning-web/.env.example](apps/learning-web/.env.example#L1)
  - [apps/admin-panel/.env.example](apps/admin-panel/.env.example#L1)

### 2.2 Data model surface (Mongo collections)

Primary Mongoose models discovered:

- Course: [apps/backend/src/app/modules/course/course.model.ts](apps/backend/src/app/modules/course/course.model.ts#L1)
- Lesson: [apps/backend/src/app/modules/lesson/lesson.model.ts](apps/backend/src/app/modules/lesson/lesson.model.ts#L1)
- Vocabulary: [apps/backend/src/app/modules/vocabulary/vocabulary.model.ts](apps/backend/src/app/modules/vocabulary/vocabulary.model.ts#L1)
- Reading: [apps/backend/src/app/modules/reading/reading.model.ts](apps/backend/src/app/modules/reading/reading.model.ts#L1)
- Grammar: [apps/backend/src/app/modules/grammar/grammar.model.ts](apps/backend/src/app/modules/grammar/grammar.model.ts#L1)
- Exercise: [apps/backend/src/app/modules/exercise/exercise.model.ts](apps/backend/src/app/modules/exercise/exercise.model.ts#L1)
- User (learners): [apps/backend/src/app/modules/user/user.model.ts](apps/backend/src/app/modules/user/user.model.ts#L1)
- Admin: [apps/backend/src/app/modules/admin/admin.model.ts](apps/backend/src/app/modules/admin/admin.model.ts#L1)
- Progress: [apps/backend/src/app/modules/progress/progress.model.ts](apps/backend/src/app/modules/progress/progress.model.ts#L1)
- UserStats: [apps/backend/src/app/modules/user-stats/user-stats.model.ts](apps/backend/src/app/modules/user-stats/user-stats.model.ts#L1)
- Feedback: [apps/backend/src/app/modules/feedback/feedback.model.ts](apps/backend/src/app/modules/feedback/feedback.model.ts#L1)

### 2.3 Features that require server-side execution (cannot be pure client)

- Auth lifecycle: login/register/password reset/refresh/logout in [apps/backend/src/app/modules/auth/auth.controller.ts](apps/backend/src/app/modules/auth/auth.controller.ts#L206).
- Role checks and account protection in [apps/backend/src/lib/middlewares/auth.middleware.ts](apps/backend/src/lib/middlewares/auth.middleware.ts#L1).
- Cloudinary upload and synthesis endpoints in [apps/backend/src/app/modules/media/media.controller.ts](apps/backend/src/app/modules/media/media.controller.ts#L256).
- TTS generation and Cloudinary Admin interactions in [apps/backend/src/app/modules/media/tts-audio.service.ts](apps/backend/src/app/modules/media/tts-audio.service.ts#L1).
- Background and scheduled jobs for progress/leaderboard in:
  - [apps/backend/src/app/modules/progress/progress-realtime.service.ts](apps/backend/src/app/modules/progress/progress-realtime.service.ts#L1)
  - [apps/backend/src/app/modules/leaderboard/leaderboard.service.ts](apps/backend/src/app/modules/leaderboard/leaderboard.service.ts#L1)
- In-memory job orchestration for lesson audio in [apps/backend/src/app/modules/media/lesson-audio-job.service.ts](apps/backend/src/app/modules/media/lesson-audio-job.service.ts#L1).

Conclusion:

- You can remove Express runtime, but not server-side logic.
- The replacement should be Cloud Functions, not browser-only Firestore access for all operations.

## 3) Firestore Suitability And Trade-Offs

### 3.1 Strong fit

- Offline persistence and sync for learner progress and most CRUD content.
- Realtime updates for dashboards and content lists.
- Lower latency for document reads if data model is Firestore-native.

### 3.2 Gaps to design around

- No native relational joins like Mongo $lookup currently used in [apps/backend/src/app/modules/hsk-content/hsk-content.service.ts](apps/backend/src/app/modules/hsk-content/hsk-content.service.ts#L62).
- No built-in full text search equivalent for dictionary quality matching.
- Query/index constraints require deliberate denormalization.
- High-frequency counters and leaderboards need transaction/counter strategy.

## 4) Recommended Target Architecture

## 4.1 Keep

- apps/learning-web and apps/admin-panel frontends.
- packages/types contracts.
- packages/queries as API abstraction layer (refactor implementation under same function names first).

## 4.2 Replace

- Express controllers/services with Firebase Cloud Functions.
- MongoDB models/repositories with Firestore document access.
- JWT custom auth with Firebase Auth (plus custom claims for admin role).

## 4.3 Move responsibilities

- Public content reads:
  - Prefer direct Firestore reads in frontend where rules permit.
- Privileged writes and all admin actions:
  - Cloud Functions callable/HTTP endpoints with role claim validation.
- Media and TTS:
  - Cloud Functions only (secure secrets and Cloudinary credentials).
- Scheduled jobs:
  - Cloud Scheduler + Cloud Functions.
- Leaderboard:
  - Firestore aggregate documents and periodic compaction, or keep Redis if required.

## 5) Firestore Data Model Blueprint

Use string IDs preserving current Mongo \_id values during migration to minimize frontend breakage.

Top-level collections:

- courses/{courseId}
- lessons/{lessonId}
- vocabulary/{vocabularyId}
- readings/{readingId}
- grammar/{grammarId}
- exercises/{exerciseId}
- users/{uid}
- admins/{uid} (or users/{uid} with role=admin and strict rules)
- progress/{uid_courseId}
- userStats/{uid}
- feedback/{feedbackId}
- dictionaryEntries/{entryId} (optional if you store searchable dictionary in Firestore)
- leaderboardWeekly/{hskLevel}/entries/{uid}

Denormalization fields to add:

- lessons: courseSlug, courseLevel, courseOrder
- content docs: lessonOrder, courseLevel
- feedback: userDisplay fields already exist, keep for admin UX

Reason: avoid join-heavy reads that currently rely on $lookup.

## 6) Security Rules Strategy (Skill-aligned)

Following firebase-firestore-standard + firebase-auth-basics + firestore-security-rules-auditor guidance:

- Default deny all.
- Require auth for non-public data.
- Public read-only paths only for published learning content.
- Owner-only for progress and profile documents.
- Admin-only for content management/import/export/media metadata updates.
- Enforce schema, field allow-lists, type checks, and immutable ownership fields.
- Protect PII (email, private profile fields) from non-owners.

Role strategy:

- Use Firebase custom claims:
  - role=admin
  - role=learner
- Optionally mirror role in users collection but never trust client-set role fields in rules.

## 7) Offline-First Implementation Plan

For both frontends:

- Initialize Firestore with persistent local cache.
- Enable multi-tab safe persistence.
- Keep existing optimistic local Zustand behavior for progress.
- Move sync target from REST to Firestore write/Cloud Function where appropriate.

Current dictionary already has offline layers (service worker + IndexedDB + session storage) in:

- [apps/learning-web/public/dictionary-sw.js](apps/learning-web/public/dictionary-sw.js#L1)
- [packages/queries/src/index.ts](packages/queries/src/index.ts#L320)

Recommendation:

- Keep current dictionary offline strategy initially.
- Migrate dictionary backend/search in a separate phase after core course/progress/auth migration.

## 8) MongoDB to Firestore Data Migration Pipeline

## 8.1 Migration principles

- Idempotent and resumable.
- Deterministic document IDs.
- Dry-run and validation mode before write mode.
- Parallelized writes with bounded concurrency.
- Full backup before first write.

## 8.2 Proposed tooling

New script location:

- apps/backend/scripts/migrate-mongo-to-firestore.ts

Use:

- MongoDB driver or current Mongoose models for reads.
- Firebase Admin SDK with BulkWriter for writes.

## 8.3 Migration order (important for references)

1. courses
2. lessons
3. users/admins
4. vocabulary/readings/grammar/exercises
5. progress
6. userStats
7. feedback
8. dictionary (optional; can be moved later)
9. leaderboard snapshots (if needed)

## 8.4 Field mapping examples

- Mongo ObjectId -> Firestore document ID string (same hex value).
- Date fields -> Firestore Timestamp.
- Embedded arrays preserved where read patterns demand it.
- For progress, consider splitting large embedded arrays into subcollections if write contention appears:
  - progress/{uid_courseId}/lessonProgress/{lessonId}
  - progress/{uid_courseId}/attempts/{exerciseId}

## 8.5 Verification checks

Per collection:

- sourceCount == targetCount.
- random sample checksum on critical fields.
- reference integrity checks:
  - every lesson.course exists.
  - every vocabulary.lesson exists.
  - every progress.course/user exists.

Functional checks:

- login/register/me
- learner course listing and lesson bootstrap
- admin create/update/publish flows
- progress writes and reads

## 8.6 Dual-write and cutover

Use phased cutover:

Phase A (shadow):

- Continue serving from Mongo.
- Write to both Mongo and Firestore for selected domains.
- Compare outputs silently.

Phase B (read switch):

- Read from Firestore for public content first.
- Keep Mongo fallback flag.

Phase C (full switch):

- Switch auth/progress/admin content.
- Freeze Mongo writes.
- Final delta sync.

Phase D (decommission):

- Remove Mongo dependencies after 2-4 weeks stable production.

## 9) Endpoint Migration Matrix (Practical)

Direct Firestore candidate first:

- GET /courses
- GET /courses/:slug
- GET /courses/:slug/lessons
- GET lesson content endpoints

Cloud Function required:

- all /auth/\* routes
- all /admin/\* write routes
- /media/\* routes
- import/export routes
- progress mutation endpoints if extra validation/business logic required
- leaderboard score/rank routes

Rework required:

- hsk-content aggregate endpoints currently using lookup-heavy pipelines
- dictionary search quality/ranking path

## 10) Indexing Plan (Firestore)

Start with minimum composite indexes likely needed:

- lessons: where(course==X, isPublished==true) orderBy(order)
- courses: where(isPublished==true) orderBy(order)
- vocabulary/readings/grammar/exercises: where(lesson==X) orderBy(order)
- feedback admin filters: where(category/status) orderBy(createdAt desc)
- progress summary views by user and updatedAt desc

Generate indexes from failed-query links during emulator/integration testing and commit firestore.indexes.json.

## 11) Step-by-Step Execution Plan (10 Weeks)

Week 1: Foundation

- Create Firebase project(s), environments, and CLI setup.
- Add firebase.json, firestore.rules, firestore.indexes.json.
- Add emulator workflow.

Week 2: Auth + role model

- Implement Firebase Auth integration.
- Map existing admin/learner role model to custom claims.
- Replace frontend token handling strategy.

Week 3: Core content read migration

- Migrate courses/lessons reads to Firestore.
- Keep API contract in packages/queries stable.

Week 4: Admin content writes

- Move admin CRUD for course/lesson/content to Cloud Functions.
- Add strict rule checks and server validation.

Week 5: Progress migration

- Implement Firestore progress schema and sync flows.
- Backfill existing progress from Mongo.

Week 6: Media/TTS migration

- Move Cloudinary/TTS operations to Cloud Functions.
- Replace Express media endpoints.

Week 7: Data migration full run

- Dry-run migration in staging.
- Validation reports and integrity checks.

Week 8: Production shadow + dual write

- Enable dual write in production for selected modules.
- Compare consistency and latency.

Week 9: Cutover

- Switch reads/writes to Firestore.
- Keep Mongo read-only fallback.

Week 10: Stabilize + decommission

- Remove Mongo runtime dependencies.
- Keep backup retention and rollback playbook.

## 12) Rollback Plan

- Keep Mongo backups and Mongo read path for at least one release window.
- Feature-flag data source per module (content/progress/auth/media).
- If critical issue:
  - route reads back to Mongo,
  - stop Firestore writes for affected module,
  - replay queued events after fix.

## 13) Concrete First Deliverables

1. Add Firebase project config and emulator scripts.
2. Create initial Firestore schema docs and rules prototype.
3. Implement migration script skeleton with dry-run and count validation.
4. Migrate only Course + Lesson first end-to-end.
5. Keep existing packages/queries API signatures so UI code churn stays low.

## 14) Hard Constraints To Confirm Before Implementation

Please confirm these before coding migration:

1. Auth direction:

- Do you want to fully replace custom JWT login/refresh with Firebase Auth for both learner and admin?

2. Admin security model:

- Is admin role via Firebase custom claims acceptable?

3. Backend model:

- Are you okay replacing Express with Cloud Functions (not browser-only Firestore for everything)?

4. Downtime and migration mode:

- Do you allow a short read-only maintenance window, or do you require zero-downtime dual-write cutover?

5. Dictionary/search quality:

- Should dictionary stay on current backend/offline hybrid initially, then migrate later as Phase 2?

6. Leaderboard:

- Keep Redis temporarily, or redesign leaderboard fully on Firestore/Functions now?

## 15) Skills Applied

This plan was built using your requested skill set and repository skills-lock guidance:

- firebase-basics
- firebase-firestore-standard
- firebase-auth-basics
- firestore-security-rules-auditor
- mongodb
