# Vocab Gym Implementation Backlog

## 1) Product Decision (Final)

### Naming

- Main hub: Vocab Gym
- Daily habit mode: Daily Dose
- Flashcard quiz mode: Flash Flow
- Weak-word recovery mode: Weak Words Bootcamp
- Internal engine label (not a visible tab): Smart Vocab Booster

### Why this revision

- Reuses current progress storage model instead of creating new user subcollections.
- Keeps cloud writes and document count minimal.
- Preserves room for richer analytics later without committing to heavy schema now.

## 2) Scope, Goals, Non-Goals

### MVP goals

- Add Vocab Gym flow outside lesson pages.
- Let learners set Daily Dose preferences.
- Show in-app reminder popup using local device time plus Firestore state.
- Run Daily Dose, Flash Flow, and Weak Words Bootcamp with persisted progress.
- Keep cloud data compact and bounded.

### Non-goals for MVP

- Push notifications.
- Email reminders.
- Unbounded per-day or per-session cloud logs.
- Unbounded per-word cloud mastery documents.

## 3) Current Codebase Reuse Map

### Routing and preload foundations

- Existing routes: apps/learning-web/src/Route/routes.tsx
- Lazy page mapping: apps/learning-web/src/Route/lazy-pages.ts
- Route preload strategy: apps/learning-web/src/Route/route-preload.ts

### Existing vocabulary and flashcard UI to reuse

- Lesson vocabulary UI: apps/learning-web/src/features/lesson/components/VocabularyTab.tsx
- Lesson flashcards UI: apps/learning-web/src/features/lesson/components/FlashcardsTab.tsx
- Local review store pattern: apps/learning-web/src/stores/flashcardReview.store.ts

### Existing progress and Firestore patterns to follow

- Firestore hooks: apps/learning-web/src/hooks/useFirestore.ts
- Progress transaction service: apps/learning-web/src/features/progress/services/firestore-progress.service.ts
- Firestore rules baseline: firestore.rules
- Index catalog: firestore.indexes.json

## 4) Target Architecture (Lean Storage)

### Frontend module structure

Create:

- apps/learning-web/src/features/vocab-gym/components/
- apps/learning-web/src/features/vocab-gym/hooks/
- apps/learning-web/src/features/vocab-gym/queries/
- apps/learning-web/src/features/vocab-gym/services/
- apps/learning-web/src/features/vocab-gym/stores/
- apps/learning-web/src/features/vocab-gym/utils/

Create pages:

- apps/learning-web/src/pages/VocabGymPage.tsx
- apps/learning-web/src/pages/VocabGymDailyDosePage.tsx
- apps/learning-web/src/pages/VocabGymFlashFlowPage.tsx
- apps/learning-web/src/pages/VocabGymBootcampPage.tsx

### Data strategy

- Keep learner content reads from vocabularies as-is.
- Persist Vocab Gym cloud state in existing progress path only:
  users/{uid}/progress/vocab-gym
- Do not create new users/{uid}/vocabGym\* subcollections.
- Use bounded arrays and rolling windows to control document size.
- Keep detailed per-word mastery local-first, with only compact weak-word summary synced to cloud.

## 5) Data Model (Cloud + Local Hybrid)

### Cloud document

Path:

- users/{uid}/progress/vocab-gym

Required base fields to stay compatible with current rules:

- user: string
- course: string (value: vocab-gym)
- createdAt: timestamp
- updatedAt: timestamp

Vocab Gym payload in lessons map (to stay under existing progress shape):

- lessons.\_\_vocabGym.settings
  - reminderEnabled: boolean
  - reminderTimeHHmm: string
  - reminderTimezone: string
  - dailyLimit: number
  - orderMode: lesson | random | alpha-asc | alpha-desc
  - sourceMode: single-course | course-range | mixed
  - sourceCourseIds: string[]
  - flashDefaultDirection: zh-en | en-zh | pinyin-zh
- lessons.\_\_vocabGym.today
  - dateKey: string
  - plannedWordIds: string[] (cap 80)
  - completedWordIds: string[] (cap 80)
  - wrongWordIds: string[] (cap 80)
  - reminderSnoozedUntil: timestamp | null
  - reminderLastShownDateKey: string | null
- lessons.\_\_vocabGym.history14
  - array capped at 14
  - item: { dateKey, goalCount, completedCount, mode, updatedAt }
- lessons.\_\_vocabGym.streak
  - current: number
  - best: number
  - lastCompletedDateKey: string | null
- lessons.\_\_vocabGym.weakQueue
  - array capped at 200
  - item: { wordId, courseId, lessonId, score, updatedAt }

### Local storage (device)

- Detailed mastery map per word, local-first:
  - seenCount, correctCount, wrongCount, dueAt, difficulty, consecutiveEasyCount
- Key example:
  - hsk.vocab.gym.mastery.{uid}

### Why hybrid

- Cloud stays small and query-free.
- Reminder, streak, and weak queue remain available cross-device.
- Heavy per-word history does not inflate Firestore storage.

## 6) Rules and Index Updates (Minimal)

### Firestore rules

- No new match paths are required.
- Existing /users/{uid}/progress/{courseId} owner rule already covers progress/vocab-gym.
- Optional hardening: extend hasValidProgressShape to allow and validate lessons.\_\_vocabGym bounds.

### Firestore indexes

- No new indexes required for MVP.
- Reads are direct document reads or existing vocabularies queries.

## 7) Reminder Logic (No push, no cron)

### Trigger points

- On app startup.
- On tab visibility return to foreground.
- Every 60 seconds while app is visible.

### Show popup when all are true

- settings.reminderEnabled is true.
- local time >= settings.reminderTimeHHmm in settings.reminderTimezone.
- today.completedWordIds.length < today target.
- today.reminderSnoozedUntil is null or expired.
- today.reminderLastShownDateKey != local today date key.

### Popup actions

- Start now: navigate Daily Dose and set reminderLastShownDateKey.
- Snooze 1 hour: set reminderSnoozedUntil.
- Later: set reminderLastShownDateKey.

## 8) Deck Selection Strategy (MVP-safe)

### Daily Dose

- Target size from settings.dailyLimit.
- 70 percent review from local mastery due words.
- 30 percent new from selected course pool.
- If one bucket is short, backfill from the other.

### Order modes

- lesson: by course level, lesson order, vocabulary order.
- random: seeded by local date key.
- alpha-asc and alpha-desc: by pinyin lowercase.

### Weak-word capture

- Wrong answers increase weak score.
- weakQueue stays bounded at 200, newest/highest-priority retained.
- Bootcamp pulls from weakQueue first.

## 9) Growth Controls (Hard Limits)

- Keep exactly one cloud doc for Vocab Gym state per user.
- history14 max length 14.
- weakQueue max length 200.
- today word arrays max length 80.
- No cloud session logs in MVP.
- No cloud per-word mastery docs in MVP.
- Add guard in service: if payload would exceed safe threshold, prune before write.

## 10) Build Order Backlog (Implementation-ready)

## Phase 0: Foundations (0.5 day)

### Tasks

- Add Vocab Gym routes and lazy pages.
- Add Vocab Gym nav entry.
- Add shared types for Vocab Gym settings and summary.

### Files

- packages/types/src/index.ts
- apps/learning-web/src/Route/lazy-pages.ts
- apps/learning-web/src/Route/routes.tsx
- apps/learning-web/src/layouts/RootLayout.tsx
- apps/learning-web/src/Route/route-preload.ts

### Acceptance

- Vocab Gym route loads and preloads.

## Phase 1: Firestore integration on existing progress doc (1 day)

### Tasks

- Implement read/write service to users/{uid}/progress/vocab-gym.
- Reuse progress-style normalizers and optimistic handling.
- Add pruning helpers for bounded arrays.
- Optional hardening in rules validator for lessons.\_\_vocabGym shape.

### Files

- apps/learning-web/src/features/vocab-gym/services/firestore-vocab-gym-progress.service.ts
- apps/learning-web/src/features/vocab-gym/queries/firestore-vocab-gym.queries.ts
- apps/learning-web/src/features/vocab-gym/queries/index.ts
- firestore.rules (optional hardening)

### Acceptance

- Owner can read/write progress/vocab-gym.
- No new collection paths introduced.

## Phase 2: Hub + Daily Dose setup (1 day)

### Tasks

- Build 4-card Vocab Gym hub.
- Build Daily Dose setup form.
- Persist setup into lessons.\_\_vocabGym.settings.

### Files

- apps/learning-web/src/pages/VocabGymPage.tsx
- apps/learning-web/src/features/vocab-gym/components/VocabGymModeGrid.tsx
- apps/learning-web/src/features/vocab-gym/components/DailyDoseSetupCard.tsx
- apps/learning-web/src/features/vocab-gym/hooks/useVocabGymSettings.ts

### Acceptance

- Settings persist and reload from progress/vocab-gym.

## Phase 3: Reminder popup (0.5 to 1 day)

### Tasks

- Implement reminder scheduler.
- Add popup with Start now, Snooze 1 hour, Later.
- Update today reminder fields in progress/vocab-gym.

### Files

- apps/learning-web/src/features/vocab-gym/hooks/useDailyDoseReminder.ts
- apps/learning-web/src/features/vocab-gym/components/DailyDoseReminderModal.tsx
- apps/learning-web/src/layouts/RootLayout.tsx

### Acceptance

- Reminder is reliable and non-spammy.

## Phase 4: Daily Dose session and local mastery (1.5 days)

### Tasks

- Build deck resolver from selected courses.
- Implement local mastery store with capped persistence.
- Sync compact today/history14/weakQueue summary to cloud.

### Files

- apps/learning-web/src/pages/VocabGymDailyDosePage.tsx
- apps/learning-web/src/features/vocab-gym/stores/vocabGymMastery.store.ts
- apps/learning-web/src/features/vocab-gym/services/vocab-gym-deck.service.ts
- apps/learning-web/src/features/vocab-gym/hooks/useDailyDoseSession.ts
- apps/learning-web/src/features/vocab-gym/components/VocabPracticeCard.tsx
- apps/learning-web/src/features/vocab-gym/components/VocabSessionProgressBar.tsx

### Acceptance

- Daily session progress updates cloud summary and local mastery.

## Phase 5: Vocabulary Library mode (1 day)

### Tasks

- Build all-vocabulary browser with filters.
- Add Add to Today action writing only today plannedWordIds.

### Files

- apps/learning-web/src/features/vocab-gym/components/VocabularyLibraryPanel.tsx
- apps/learning-web/src/features/vocab-gym/hooks/useVocabularyLibraryFilters.ts
- apps/learning-web/src/pages/VocabGymPage.tsx

### Acceptance

- Library browsing is fast and filtered state is stable.

## Phase 6: Flash Flow mode (1 to 1.5 days)

### Tasks

- Build Flash Flow setup and deck.
- Track wrong answers into weakQueue.
- Do not persist per-session cloud documents.

### Files

- apps/learning-web/src/pages/VocabGymFlashFlowPage.tsx
- apps/learning-web/src/features/vocab-gym/components/FlashFlowSetupCard.tsx
- apps/learning-web/src/features/vocab-gym/components/FlashFlowDeck.tsx
- apps/learning-web/src/features/vocab-gym/hooks/useFlashFlowSession.ts

### Acceptance

- Wrong words immediately influence Bootcamp queue.

## Phase 7: Weak Words Bootcamp mode (1 day)

### Tasks

- Build bootcamp from weakQueue plus local mastery tie-break.
- Require two easy outcomes before dropping a word from weak priority.

### Files

- apps/learning-web/src/pages/VocabGymBootcampPage.tsx
- apps/learning-web/src/features/vocab-gym/hooks/useWeakWordsDeck.ts
- apps/learning-web/src/features/vocab-gym/services/vocab-gym-mastery.service.ts

### Acceptance

- Bootcamp remains focused and bounded.

## Phase 8: Motivation polish (0.5 to 1 day)

### Tasks

- Add One More Rep action.
- Add streak badges from history14 and streak state.
- Add playful completion microcopy and progress animation.

### Files

- apps/learning-web/src/features/vocab-gym/components/VocabSessionSummary.tsx
- apps/learning-web/src/features/vocab-gym/hooks/useVocabGymStreaks.ts
- apps/learning-web/src/index.css

### Acceptance

- Playful UX is visible without adding heavy storage.

## 11) QA Matrix

### Functional checks

- Reminder due logic works with timezone and snooze.
- Daily progress writes only to progress/vocab-gym.
- Flash Flow wrong answers affect weakQueue.
- Bootcamp consumes weakQueue and updates correctly.

### Growth checks

- Only one Vocab Gym cloud doc per learner.
- Array caps are enforced after every write.
- No per-session and per-day document growth.

### Security checks

- Learner cannot access other users progress docs.
- Admin override remains unchanged.

### Regression checks

- Existing lesson vocabulary and flashcards unchanged.
- Existing course progress docs remain compatible.

## 12) Suggested Sprint Cut

### Sprint A

- Phase 0 to Phase 4
- Outcome: Daily Dose + Reminder + compact persistence

### Sprint B

- Phase 5 and Phase 6
- Outcome: Library + Flash Flow

### Sprint C

- Phase 7 and Phase 8
- Outcome: Bootcamp + motivation polish

## 13) Success Metrics

- Daily Dose adoption rate.
- Reminder-to-session conversion.
- Weekly words practiced per active learner.
- Weak-word recovery rate over 14 days.
- Average cloud payload size of progress/vocab-gym.

## 14) Final Product Decision

- Keep detailed per-word mastery local-first for MVP and near-term releases to minimize Firestore growth.
- Revisit optional cross-device mastery sync only if retention analysis proves strong value and only with strict caps.
