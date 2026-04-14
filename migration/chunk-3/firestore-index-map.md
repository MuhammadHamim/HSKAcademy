# Firestore Index Map (First Migration Pass)

Date: 2026-04-13
Status: locked for Chunk 3

## Source of query patterns

Derived from current backend query and model index patterns in:

- apps/backend/src/app/modules/course/course.model.ts
- apps/backend/src/app/modules/lesson/lesson.model.ts
- apps/backend/src/app/modules/vocabulary/vocabulary.model.ts
- apps/backend/src/app/modules/reading/reading.model.ts
- apps/backend/src/app/modules/grammar/grammar.model.ts
- apps/backend/src/app/modules/exercise/exercise.model.ts
- apps/backend/src/app/modules/progress/progress.model.ts
- apps/backend/src/app/modules/feedback/feedback.model.ts
- apps/backend/src/app/modules/user/user.model.ts
- apps/backend/src/app/modules/admin/admin.model.ts
- packages/queries/src/index.ts

## Composite indexes included in firestore.indexes.json

### courses

1. isPublished ASC, order ASC

- Supports public course listing sorted by display order.

2. isPublished ASC, level ASC, order ASC

- Supports filtered listing by publication and level.

### lessons

3. course ASC, order ASC

- Supports course lesson listing sorted by lesson order.

4. course ASC, isPublished ASC, order ASC

- Supports public-only lesson listing within a course.

### vocabularies

5. lesson ASC, order ASC

- Supports lesson vocabulary list ordered for rendering.

6. course ASC, lesson ASC, order ASC

- Supports course+lesson scoped data retrieval and export routines.

7. lesson ASC, reading ASC, order ASC

- Supports reading-grouped vocabulary access.

### readings

8. lesson ASC, order ASC

- Supports lesson readings ordered rendering.

9. course ASC, lesson ASC, order ASC

- Supports export and scoped retrieval by course+lesson.

### grammar

10. lesson ASC, order ASC

- Supports lesson grammar ordered rendering.

11. course ASC, lesson ASC, order ASC

- Supports export and scoped retrieval by course+lesson.

12. lesson ASC, reading ASC, order ASC

- Supports reading-grouped grammar retrieval pattern.

### exercises

13. lesson ASC, order ASC

- Supports lesson exercise ordering.

14. lesson ASC, section ASC, order ASC

- Supports section-based lesson exercise listing.

15. lesson ASC, type ASC

- Supports type-filtered lesson exercise retrieval.

16. course ASC, type ASC, order ASC

- Supports course-level exercise browsing by type.

### progress

17. user ASC, updatedAt DESC

- Supports recent progress listing by user.

### feedback

18. category ASC, status ASC, createdAt DESC

- Supports admin feedback triage list.

### users

19. status ASC, createdAt DESC

- Supports admin user listing by status and recency.

### admins

20. status ASC, createdAt DESC

- Supports admin account list by status and recency.

## Notes

- Single-field indexes are automatic and not repeated here.
- Uniqueness constraints from Mongo are enforced at application/migration validation level.
- After staging tests, add any additional indexes from Firestore missing-index error links.
