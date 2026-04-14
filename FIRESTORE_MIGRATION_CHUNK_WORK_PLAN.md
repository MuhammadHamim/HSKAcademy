# Firestore Migration Chunk Work Plan

Date: 2026-04-13
Project: HSKAcademy
Source dump folder: HSKAcademyDB

## Baseline (from your exported canonical dump)

- admins: 1
- courses: 5
- exercises: 158
- feedbacks: 0
- grammars: 237
- lessons: 70
- progresses: 2
- readings: 289
- users: 2
- vocabularies: 1311

Note: dump format is MongoDB Extended JSON (canonical), including $oid, $numberInt, $numberLong, and $date wrappers.

## Phase A: Foundation and Safety

### Chunk 1 (First)

Goal: Set migration guardrails and rollback safety.

Tasks:

- Create migration branch.
- Freeze schema-changing backend work for migration window.
- Take Mongo backup snapshot and store checksum.
- Define environment matrix: local, staging, production.

Deliverables:

- Migration branch ready.
- Backup checksum report.
- Rollback checklist document.

Done criteria:

- Restore from backup is tested once in staging.

### Chunk 2 (Then)

Goal: Bootstrap Firebase project and local emulator workflow.

Tasks:

- Add firebase.json, firestore.rules, firestore.indexes.json.
- Set up Firestore emulator and auth emulator scripts.
- Create service account management for local scripts.

Deliverables:

- Firebase local emulator can start and accept writes.

Done criteria:

- One sample document can be written and read in emulator.

### Chunk 3 (Then)

Goal: Lock Firestore collection design and index map before coding importers.

Tasks:

- Confirm target collections and IDs (reuse Mongo \_id as Firestore doc ID).
- Define denormalized fields required for query performance.
- Draft first version of composite indexes.

Deliverables:

- Firestore schema map document.
- Index list for first migration pass.

Done criteria:

- Team signoff on schema map.

## Phase B: Canonical Dump Pipeline

### Chunk 4 (First implementation chunk using your export)

Goal: Build canonical JSON parser and normalizer.

Tasks:

- Create a reusable parser that converts:
  - $oid to string
  - $numberInt/$numberLong to number
  - $date to JS date or Firestore Timestamp input
- Preserve unknown fields for forward compatibility.
- Add strict validation errors with file and record index references.

Deliverables:

- Normalizer utility used by all import scripts.

Done criteria:

- All 10 dump files parse successfully with zero fatal errors.

### Chunk 5

Goal: Add pre-import integrity checks.

Tasks:

- Validate reference integrity in source dump:
  - lessons.course exists in courses
  - vocabularies.lesson and vocabularies.course exist
  - readings.lesson and readings.course exist
  - grammars.lesson and grammars.course exist
  - exercises.lesson and exercises.course exist
  - progresses.user and progresses.course exist
- Output report with missing references and duplicate IDs.

Deliverables:

- Data quality report JSON + summary markdown.

Done criteria:

- No blocking integrity errors or approved remediation list exists.

### Chunk 6

Goal: Implement import order 1 (foundation collections).

Tasks:

- Import courses first.
- Import lessons second.
- Preserve createdAt and updatedAt.
- Write deterministic upsert logic (idempotent).

Deliverables:

- Import script for courses and lessons.

Done criteria:

- Firestore counts match source: courses 5, lessons 70.

### Chunk 7

Goal: Implement import order 2 (users and admins).

Tasks:

- Import users and admins metadata docs.
- Exclude passwordHash from client-readable profile documents.
- Prepare auth mapping file from legacy user IDs to Firebase UID.

Deliverables:

- Users/admins imported to secure collections.
- UID mapping artifact for next chunks.

Done criteria:

- users count 2 and admins count 1 imported with protected fields policy.

### Chunk 8

Goal: Implement import order 3 (learning content collections).

Tasks:

- Import vocabularies, readings, grammars, exercises.
- Convert embedded arrays and nested examples/questions reliably.
- Add denormalized query fields where required.

Deliverables:

- Content import scripts and logs.

Done criteria:

- Counts match source:
  - vocabularies 1311
  - readings 289
  - grammars 237
  - exercises 158

### Chunk 9

Goal: Implement import order 4 (progress and feedback).

Tasks:

- Import progresses with tab and attempt structures.
- Decide whether to keep nested lessonProgress or split subcollections.
- Import feedbacks (currently 0, but keep path tested).

Deliverables:

- Progress importer and transform policy.

Done criteria:

- progresses count 2 imported and queryable by user and course.

### Chunk 10

Goal: Build post-import verifier.

Tasks:

- Count parity check for every collection.
- Field-level checksum sample verification.
- Relationship verification rerun on Firestore target.

Deliverables:

- Verification report with pass/fail per collection.

Done criteria:

- All mandatory checks pass in staging.

## Phase C: Runtime Migration (Backend and Clients)

### Chunk 11

Goal: Replace auth runtime safely.

Tasks:

- Introduce Firebase Auth.
- Add custom claims for admin and learner roles.
- Migrate frontend auth bootstrapping from JWT refresh flow.

Deliverables:

- Auth works in both learner and admin apps against Firebase Auth.

Done criteria:

- login, logout, session restore, and role guard checks pass.

### Chunk 12

Goal: Introduce Cloud Functions for privileged operations.

Tasks:

- Move admin write operations to Cloud Functions.
- Move media and TTS operations to Cloud Functions.
- Add server-side validation and authorization checks.

Deliverables:

- Function endpoints replace critical Express handlers.

Done criteria:

- Admin write and media pipelines pass end-to-end tests.

### Chunk 13

Goal: Switch learner read paths to Firestore-first.

Tasks:

- Keep packages query API stable.
- Re-implement course, lesson, vocabulary, reading, grammar fetches via Firestore.
- Keep existing dictionary offline path unchanged for now.

Deliverables:

- Learner content UI served from Firestore.

Done criteria:

- Learner app works with network online and offline cache restored.

### Chunk 14

Goal: Switch admin read/write paths.

Tasks:

- Move admin content management fetches and mutations to Firestore plus Functions.
- Keep pagination and filtering behavior aligned with existing UX.

Deliverables:

- Admin panel operates without Express API dependency for migrated modules.

Done criteria:

- Core admin create, edit, publish flows pass QA.

## Phase D: Cutover and Decommission

### Chunk 15

Goal: Shadow and dual-write validation in production.

Tasks:

- Enable dual-write for selected domains.
- Compare Mongo vs Firestore responses and counters.
- Monitor errors, latency, and data drift.

Deliverables:

- Drift report and go/no-go checklist.

Done criteria:

- No critical drift over agreed monitoring window.

### Chunk 16 (Final)

Goal: Full cutover and Express/Mongo decommission.

Tasks:

- Flip read paths to Firestore as source of truth.
- Freeze Mongo writes and run final delta sync.
- Remove Mongo runtime dependencies after stability window.

Deliverables:

- Firestore-first production deployment.
- Decommission plan completed.

Done criteria:

- Stable production period completed with rollback path retired.

## Suggested Immediate Execution Order (next 7 days)

Day 1:

- Chunk 1 and Chunk 2

Day 2:

- Chunk 3 and Chunk 4

Day 3:

- Chunk 5 and Chunk 6

Day 4:

- Chunk 7

Day 5:

- Chunk 8

Day 6:

- Chunk 9

Day 7:

- Chunk 10 and go/no-go review for runtime migration phase

## Definition of Done for each chunk

A chunk is complete only if:

- Code is merged and lint passes.
- Migration logs are saved.
- Verification output is attached.
- Rollback action for that chunk is documented.
- Next chunk dependencies are satisfied.
