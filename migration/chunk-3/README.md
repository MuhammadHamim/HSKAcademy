# Chunk 3 Schema and Index Lock

Branch: firestore-migration-chunk-1-foundation
Date: 2026-04-13

## Objective

Lock Firestore collection design and first-pass composite index map before import script implementation.

## Completed in this chunk

- Finalized Firestore target collection and document ID strategy.
- Finalized reference-field strategy for migrated documents.
- Defined required denormalized fields for read-path performance.
- Added first-pass composite index configuration in firestore.indexes.json.
- Added index rationale document linked to current backend query patterns.

## Deliverables

- migration/chunk-3/collection-schema-map.md
- migration/chunk-3/firestore-index-map.md
- firestore.indexes.json

## Validation checklist

- Schema map preserves Mongo \_id values as Firestore document IDs.
- Index set covers current high-frequency filters and sorts from backend services/models.
- Index file is valid JSON and ready for deploy.

## Notes

- This is v1 index set intended for first migration pass.
- Additional indexes may be added from Firestore error links during staging query tests.
