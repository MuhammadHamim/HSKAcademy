# Firestore Collection Schema Map (Locked v1)

Date: 2026-04-13
Status: locked for Chunk 3

## Global conventions

- Firestore document ID reuses Mongo \_id hex string for migrated records.
- Reference fields remain string IDs using existing names to minimize API churn:
  - course
  - lesson
  - reading
  - user
- All timestamps are Firestore Timestamp values.
- Keep \_id in API responses at application layer; do not duplicate \_id inside each Firestore document unless required by downstream code.

## Target collections

### courses/{courseId}

Primary fields:

- name
- slug
- level
- titleZh
- titleEn
- titlePinyin
- description
- isPublished
- order
- createdAt
- updatedAt

Query role:

- course listing
- course by slug
- public course filtering

### lessons/{lessonId}

Primary fields:

- course
- slug
- type
- titleZh
- titleEn
- titlePinyin
- order
- isPublished
- listeningAudioUrl
- createdAt
- updatedAt

Denormalized fields (required):

- courseSlug
- courseLevel
- courseOrder

Query role:

- list lessons by course
- published lesson listing by course
- lesson bootstrap by course and order

### vocabularies/{vocabularyId}

Primary fields:

- course
- lesson
- reading
- titleZh
- pinyin
- titleEn
- partsOfSpeech
- order
- audioUrl
- createdAt
- updatedAt

Denormalized fields (required):

- lessonOrder
- courseLevel

### readings/{readingId}

Primary fields:

- course
- lesson
- titleZh
- titleEn
- titlePinyin
- order
- content[]
- listeningUrl
- createdAt
- updatedAt

Denormalized fields (required):

- lessonOrder
- courseLevel

### grammar/{grammarId}

Primary fields:

- course
- lesson
- title
- order
- explanation
- structure
- examples[]
- createdAt
- updatedAt

Denormalized fields (required):

- lessonOrder
- courseLevel

### exercises/{exerciseId}

Primary fields:

- course
- lesson
- type
- section
- title
- order
- example
- questions[]
- options[]
- legacyOptions[]
- createdAt
- updatedAt

Denormalized fields (required):

- lessonOrder
- courseLevel

### users/{userId}

Primary fields:

- email
- name
- role
- status
- tokenVersion
- themePreference
- createdAt
- updatedAt
- lastLoginAt

Sensitive fields handling:

- passwordHash from Mongo is not persisted in client-readable user docs.
- Firebase Auth becomes credential source.

### admins/{adminId}

Primary fields:

- email
- name
- role
- status
- tokenVersion
- createdBy
- createdAt
- updatedAt
- lastLoginAt

### progress/{userId_courseId}

Document ID strategy:

- {user}\_{course}

Primary fields:

- user
- course
- completedTabs[]
- exerciseAttempts[]
- lessonProgress[]
- lastVisitedLesson
- createdAt
- updatedAt

Decision:

- Keep nested arrays for v1 import compatibility.
- Re-evaluate split subcollections after load testing.

### userStats/{userId}

Primary fields:

- user stats payload fields from existing model
- createdAt
- updatedAt

### feedback/{feedbackId}

Primary fields:

- category
- status
- message fields
- user display fields
- createdAt
- updatedAt

### dictionaryEntries/{entryId} (phase 2 optional)

- Not required for phase-1 migration runtime.
- Keep current dictionary subsystem unchanged in early migration phases.

### leaderboardWeekly/{hskLevel}/entries/{userId}

- Optional target for leaderboard redesign phase.
- Not required for chunk-3 importer scope.

## Uniqueness strategy

- course slug uniqueness: enforced in application logic / migration checks.
- lesson uniqueness per course and slug: enforced in application logic / migration checks.
- progress uniqueness per user-course: enforced via deterministic progress doc ID.

## Backward compatibility strategy

- Keep collection names aligned with existing contracts where practical.
- Preserve source identifiers to avoid remapping complexity across references.
