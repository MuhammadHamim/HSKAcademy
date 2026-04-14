# Rollback Checklist (Chunk 1)

## Preconditions

- Backup manifest exists: HSKAcademyDB/BACKUP_SHA256SUMS.txt
- Backup metadata exists: HSKAcademyDB/BACKUP_METADATA.json
- Staging restore drill documented.
- Maintenance window communication prepared.

## Before migration run

1. Verify snapshot hashes against manifest.
2. Confirm migration branch and tagged commit are recorded.
3. Confirm target Firestore project ID and environment.
4. Confirm write freeze window start time.

## If migration fails before cutover

1. Stop migration script.
2. Keep production reads and writes on Mongo.
3. Archive partial Firestore writes in a failure report.
4. Fix script and rerun from clean checkpoint.

## If migration fails after read switch

1. Flip read source feature flag back to Mongo.
2. Disable Firestore write path for affected module.
3. Replay writes from maintenance window log.
4. Announce rollback completion.

## Validation after rollback

1. Core learner flows pass smoke tests.
2. Admin content update flow passes smoke tests.
3. Count parity between pre-window and post-rollback Mongo state.
4. Incident report created with root cause and follow-up actions.
