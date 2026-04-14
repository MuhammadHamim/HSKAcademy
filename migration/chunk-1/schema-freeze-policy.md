# Schema Freeze Policy (Chunk 1)

Effective from: 2026-04-13
Scope: backend schema and API contracts touching migrated collections

## Purpose

Prevent moving targets while migration utilities and Firestore schema are being finalized.

## Freeze scope

- Any change to Mongo model shape in backend modules for:
  - admins
  - users
  - courses
  - lessons
  - vocabularies
  - readings
  - grammars
  - exercises
  - progresses
  - feedbacks
- Any breaking change to shared contracts consumed by learner/admin apps.
- Any route contract change for endpoints that are planned for Firestore migration.

## Allowed during freeze

- Bug fixes that do not alter schema shape.
- Documentation updates.
- Migration scripts and verification tooling.
- Firestore-only scaffolding and emulator setup.

## Change exception process

1. Open a change note in migration/chunk-1.
2. Document risk to migration scripts.
3. Add required transform update in migration tooling in the same PR.
4. Require explicit approval from migration owner.

## Exit criteria

Schema freeze can be relaxed after:

- Chunk 4 and Chunk 5 are complete.
- Baseline import checks pass in staging.
