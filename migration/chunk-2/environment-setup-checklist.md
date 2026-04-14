# Chunk 2 Environment Setup Checklist

## Local

- Install/verify Firebase CLI:
  - npm run firebase:cli -- --version
- Login:
  - npm run firebase:login
- Select active project (for deploy commands):
  - npm run firebase:project:set -- <project-id>
- Confirm active project alias:
  - npm run firebase:project:show
- Deploy rules and indexes to cloud project:
  - npm run firebase:rules:deploy
  - npm run firebase:indexes:deploy

## Optional local emulators (not required)

- Start emulators only if needed later:
  - npm run firebase:emulators
  - npm run firebase:emulators:persist
- Note: Firestore emulator requires Java on PATH.

## Staging/Production prep

- Use correct Firebase project alias per environment.
- Deploy rules/indexes only after review.
- Keep deploy command history in release notes.

## Security baseline

- firestore.rules default deny-all is present.
- No service account files are tracked by git.
- Local secrets path ignored by .gitignore.
