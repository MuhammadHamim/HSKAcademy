# Admin Firebase Cutover Matrix

Date: 2026-04-14
Scope: apps/admin-panel + backend dependency posture

## Status Legend

- `BACKEND_ONLY`: feature depends on REST/query layer (`@repo/queries`) and has no Firebase path.
- `HYBRID`: feature has Firebase path but still keeps backend fallback or backend bootstrap.
- `FIREBASE_ONLY`: feature operates through Firebase path only.

## Current Feature-by-Feature State

| Feature                   | Status | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Admin auth login          | HYBRID | [apps/admin-panel/src/features/auth/LoginPanel.tsx](apps/admin-panel/src/features/auth/LoginPanel.tsx#L2), [apps/admin-panel/src/features/auth/LoginPanel.tsx](apps/admin-panel/src/features/auth/LoginPanel.tsx#L47), [apps/admin-panel/src/features/auth/services/firebase-admin-auth.service.ts](apps/admin-panel/src/features/auth/services/firebase-admin-auth.service.ts#L57)                                                                                                                |
| Courses CRUD              | HYBRID | [apps/admin-panel/src/features/courses/services/admin-course-data.service.ts](apps/admin-panel/src/features/courses/services/admin-course-data.service.ts#L353), [apps/admin-panel/src/features/courses/services/admin-course-data.service.ts](apps/admin-panel/src/features/courses/services/admin-course-data.service.ts#L370), [apps/admin-panel/src/features/courses/services/admin-course-data.service.ts](apps/admin-panel/src/features/courses/services/admin-course-data.service.ts#L416)  |
| Feedback review/status    | HYBRID | [apps/admin-panel/src/features/feedback/FeedbackManager.tsx](apps/admin-panel/src/features/feedback/FeedbackManager.tsx#L85), [apps/admin-panel/src/features/feedback/FeedbackManager.tsx](apps/admin-panel/src/features/feedback/FeedbackManager.tsx#L91), [apps/admin-panel/src/features/feedback/services/firestore-admin-feedback.service.ts](apps/admin-panel/src/features/feedback/services/firestore-admin-feedback.service.ts#L207)                                                        |
| Vocabulary management     | HYBRID | [apps/admin-panel/src/features/vocabulary/VocabularyManager.tsx](apps/admin-panel/src/features/vocabulary/VocabularyManager.tsx#L53), [apps/admin-panel/src/features/vocabulary/services/admin-vocabulary-data.service.ts](apps/admin-panel/src/features/vocabulary/services/admin-vocabulary-data.service.ts#L212), [apps/admin-panel/src/features/vocabulary/services/admin-vocabulary-data.service.ts](apps/admin-panel/src/features/vocabulary/services/admin-vocabulary-data.service.ts#L367) |
| Grammar management        | HYBRID | [apps/admin-panel/src/features/grammar/GrammarManager.tsx](apps/admin-panel/src/features/grammar/GrammarManager.tsx#L55), [apps/admin-panel/src/features/grammar/services/admin-grammar-data.service.ts](apps/admin-panel/src/features/grammar/services/admin-grammar-data.service.ts#L253), [apps/admin-panel/src/features/grammar/services/admin-grammar-data.service.ts](apps/admin-panel/src/features/grammar/services/admin-grammar-data.service.ts#L459)                                     |
| Lessons management        | HYBRID | [apps/admin-panel/src/features/lessons/LessonsManager.tsx](apps/admin-panel/src/features/lessons/LessonsManager.tsx#L24), [apps/admin-panel/src/features/lessons/LessonBulkCreatePanel.tsx](apps/admin-panel/src/features/lessons/LessonBulkCreatePanel.tsx#L8), [apps/admin-panel/src/features/lessons/services/admin-lesson-data.service.ts](apps/admin-panel/src/features/lessons/services/admin-lesson-data.service.ts#L353)                                                                   |
| Readings management       | HYBRID | [apps/admin-panel/src/features/readings/ReadingsManager.tsx](apps/admin-panel/src/features/readings/ReadingsManager.tsx#L56), [apps/admin-panel/src/features/readings/ReadingsManager.tsx](apps/admin-panel/src/features/readings/ReadingsManager.tsx#L147), [apps/admin-panel/src/features/readings/services/admin-reading-data.service.ts](apps/admin-panel/src/features/readings/services/admin-reading-data.service.ts#L421)                                                                   |
| Exercises management      | HYBRID | [apps/admin-panel/src/features/exercises/ExercisesManager.tsx](apps/admin-panel/src/features/exercises/ExercisesManager.tsx#L57), [apps/admin-panel/src/features/exercises/ExercisesManager.tsx](apps/admin-panel/src/features/exercises/ExercisesManager.tsx#L133), [apps/admin-panel/src/features/exercises/services/admin-exercise-data.service.ts](apps/admin-panel/src/features/exercises/services/admin-exercise-data.service.ts#L431)                                                       |
| Users management          | HYBRID | [apps/admin-panel/src/features/users/UsersManager.tsx](apps/admin-panel/src/features/users/UsersManager.tsx#L8), [apps/admin-panel/src/features/users/UsersManager.tsx](apps/admin-panel/src/features/users/UsersManager.tsx#L58), [apps/admin-panel/src/features/users/services/admin-user-data.service.ts](apps/admin-panel/src/features/users/services/admin-user-data.service.ts#L278)                                                                                                         |
| Media upload + synthesize | HYBRID | [apps/admin-panel/src/features/content/MediaUploadManager.tsx](apps/admin-panel/src/features/content/MediaUploadManager.tsx#L9), [apps/admin-panel/src/features/content/shared/AudioUrlField.tsx](apps/admin-panel/src/features/content/shared/AudioUrlField.tsx#L230), [apps/admin-panel/src/features/content/services/admin-media-data.service.ts](apps/admin-panel/src/features/content/services/admin-media-data.service.ts#L46)                                                               |
| Import/export             | HYBRID | [apps/admin-panel/src/features/content/ImportExportManager.tsx](apps/admin-panel/src/features/content/ImportExportManager.tsx#L78), [apps/admin-panel/src/features/content/shared/courseBulkImport.ts](apps/admin-panel/src/features/content/shared/courseBulkImport.ts#L278), [apps/admin-panel/src/features/content/services/admin-import-export-data.service.ts](apps/admin-panel/src/features/content/services/admin-import-export-data.service.ts#L53)                                        |
| Curriculum options query  | HYBRID | [apps/admin-panel/src/features/content/shared/useCurriculumOptions.ts](apps/admin-panel/src/features/content/shared/useCurriculumOptions.ts#L3), [apps/admin-panel/src/features/content/shared/useCurriculumOptions.ts](apps/admin-panel/src/features/content/shared/useCurriculumOptions.ts#L25), [apps/admin-panel/src/features/readings/services/admin-reading-data.service.ts](apps/admin-panel/src/features/readings/services/admin-reading-data.service.ts#L423)                             |

## Backend Decommission Readiness (Mongo)

Backend is not ready for Mongo removal yet.

- Mongoose runtime dependency is still present in [apps/backend/package.json](apps/backend/package.json#L45).
- Connection lifecycle still requires Mongo in [apps/backend/src/lib/db.ts](apps/backend/src/lib/db.ts#L16).
- Request pipeline still performs DB connect/circuit checks in [apps/backend/src/app.ts](apps/backend/src/app.ts#L44), [apps/backend/src/app.ts](apps/backend/src/app.ts#L143), [apps/backend/src/app.ts](apps/backend/src/app.ts#L149).

## HSKAcademyDB Retention Decision

Do not delete `HSKAcademyDB` yet.

- It is still wired as default import source in [apps/backend/scripts/import-canonical-json-to-firestore.ts](apps/backend/scripts/import-canonical-json-to-firestore.ts#L144).
- It is still documented as source dump in [FIRESTORE_MIGRATION_CHUNK_WORK_PLAN.md](FIRESTORE_MIGRATION_CHUNK_WORK_PLAN.md#L5).

## Phase 1 Implementation Gates (No Behavior Drift)

1. Run `npm run migration:audit:admin-data-sources` and commit the JSON artifact to track progress per phase.
2. Keep backend media/TTS endpoints active while migrating data domains:

- [apps/backend/src/app/modules/media/media.controller.ts](apps/backend/src/app/modules/media/media.controller.ts#L294)
- [apps/backend/src/app/modules/media/media.controller.ts](apps/backend/src/app/modules/media/media.controller.ts#L375)

3. Migrate one admin domain at a time from `BACKEND_ONLY` -> `HYBRID` -> `FIREBASE_ONLY`.
4. Remove Mongo only after:

- no admin features remain `BACKEND_ONLY`,
- login bootstrap no longer depends on backend token path,
- request pipeline no longer requires [apps/backend/src/lib/db.ts](apps/backend/src/lib/db.ts#L16).
