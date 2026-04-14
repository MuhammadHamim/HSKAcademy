# Service Account Management (Local Scripts)

## Purpose

Standardize how local migration scripts authenticate to Firebase Admin SDK.

## Policy

- Never commit service-account JSON keys.
- Place local key file at: secrets/firebase-service-account.json
- Set environment variable:
  - GOOGLE_APPLICATION_CREDENTIALS=secrets/firebase-service-account.json

## Verification

Run:

- ./scripts/firebase/validate-service-account.ps1

Expected output includes:

- Firebase service account file is valid.
- project_id
- client_email

## Emulator mode

When using emulators for Firestore/Auth local development, set:

- FIRESTORE_EMULATOR_HOST=127.0.0.1:8080
- FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099

In emulator mode, production credentials are not required for local SDK calls that target emulators.
