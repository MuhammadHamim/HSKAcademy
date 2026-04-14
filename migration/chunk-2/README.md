# Chunk 2 Bootstrap Status

Branch: firestore-migration-chunk-1-foundation
Date: 2026-04-13

## Objective

Bootstrap Firebase Firestore cloud workflow and local script authentication scaffolding.

## Completed in this chunk

- Added root Firebase config files:
  - firebase.json
  - firestore.rules
  - firestore.indexes.json
- Added Firebase npm scripts in root package.json for:
  - CLI access
  - login
  - project show/set
  - firestore rules and indexes deploy
  - optional emulators start and persistence mode
- Added local env template:
  - .env.firebase.example
- Added local service account validator:
  - scripts/firebase/validate-service-account.ps1
- Added ignore rules for local Firebase artifacts and secrets.

## Commands

- npm run firebase:cli -- --version
- npm run firebase:project:show
- npm run firebase:project:set -- <project-id>
- npm run firebase:rules:deploy
- npm run firebase:indexes:deploy
- npm run firebase:firestore:deploy
- ./scripts/firebase/validate-service-account.ps1

## Notes

- firestore.rules is intentionally deny-all prototype until collection-specific rules are implemented.
- Keep service account files only under secrets/ and never commit them.
- Cloud Firestore mode is the default path for this project.
- Emulator scripts remain optional for future use and are not required for current migration execution.
