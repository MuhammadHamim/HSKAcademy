# Environment Matrix (Chunk 1)

## Local

- Purpose: developer migration tooling and emulator testing.
- Data source: HSKAcademyDB canonical export.
- Firestore target: local emulator.
- Auth target: Firebase auth emulator.
- Secrets: local .env only, never committed.
- Required checks:
  - Parser can process all dump files.
  - Import scripts are idempotent.
  - Count parity report generated.

## Staging

- Purpose: full migration rehearsal and restore drill.
- Data source: fresh staging export snapshot.
- Firestore target: staging Firebase project.
- Auth target: staging Firebase Auth.
- Secrets: staging secret manager.
- Required checks:
  - Pre-import integrity checks pass.
  - Post-import parity and referential checks pass.
  - Restore drill evidence captured.

## Production

- Purpose: final cutover with short maintenance window.
- Data source: production snapshot and final delta.
- Firestore target: production Firebase project.
- Auth target: production Firebase Auth.
- Secrets: production secret manager.
- Required checks:
  - Go/no-go checklist signed.
  - Backup manifest verified.
  - Rollback path ready and tested in staging.

## Shared controls

- Preserve Mongo \_id as Firestore document IDs.
- Keep immutable audit timestamps during import.
- Keep migration logs and verification reports under migration artifacts.
