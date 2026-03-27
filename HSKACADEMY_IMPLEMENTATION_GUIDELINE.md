# HSKAcademy Implementation Guideline (MERN + RoyalAquatic Style)

## 1. Purpose

Build a modern, interactive HSK learning platform inspired by [hskuniversity.com](https://hskuniversity.com/en), following the exact engineering patterns of the **RoyalAquatic** monorepo:

- Decorator-based OOP backend (`tsyringe`, `@Controller`, `@Get`, etc.)
- `BaseRepository` / `BaseService` / `QueryBuilder` framework in `src/lib/`
- Shared packages: `forms`, `hooks`, `queries`, `types`, `ui`, `utils`
- TanStack Query + Zustand state model
- Zod-first validation everywhere
- Docker-first delivery (Railway/Render → VPS escalation path)

---

## 2. Confirmed Product Decisions

All decisions are locked from requirements clarification:

| #   | Decision                  | Confirmed Value                                                             |
| --- | ------------------------- | --------------------------------------------------------------------------- |
| 1   | HSK levels                | Admin-managed, HSK 1–9 supported                                            |
| 2   | Vocabulary display        | Inline: hanzi, pinyin, EN, audio play, POS tag — **no modal**               |
| 3   | Characters tab            | HanziWriter stroke-order animation per character in the lesson              |
| 4   | Pronunciation tab         | **Removed from MVP**                                                        |
| 5   | Culture tab               | AI-powered summary — **demo placeholder in MVP**, real AI service later     |
| 6   | Flashcards tab            | Card-flip mode like hskuniversity.com, uses lesson vocabulary               |
| 7   | Exercises tab             | All 11 defined exercise types in MVP learner rendering                      |
| 8   | Admin exercise management | Full type-specific form UI **and** JSON import/export                       |
| 9   | Audio storage             | Cloudinary (compress-then-store); **Web TTS as primary fallback**           |
| 10  | JSON import scope         | Per lesson, per content type (vocab / reading / grammar independently)      |
| 11  | `exercisedata/` folder    | Demo/prototype only; migrate into backend module during monorepo setup      |
| 12  | Learner UI language       | English only now; multi-language option scaffolded for later                |
| 13  | Deployment                | Railway / Render first; VPS migration path for production scale             |
| 14  | Extra shared packages     | Add `packages/hsk` if pinyin/tone utilities or content display helpers grow |

---

## 3. RoyalAquatic Alignment Rules (Must Follow)

### 3.1 Frontend

- React + TypeScript + Vite
- Tailwind CSS v4 + shadcn/ui
- Route loaders for initial data fetches (no `useEffect` for first load)
- Modular feature folders: each feature has its own `components/`, `hooks/`, `schemas/`, `api/`
- Design tokens and spacing identical approach to RoyalAquatic `index.css` baseline
- `rounded-md` style when rounding is used

### 3.2 State and Data

- **TanStack Query** — all server/content state
- **Zustand** — UI-only state: sidebar, display preferences (show/hide pinyin), active scope/tab
- Never duplicate server state in Zustand

### 3.3 Forms and Validation

- Shared form framework package: `@repo/forms` (GenericForm + field components)
- Every form has a Zod schema
- Every API request/response validated with Zod at both ends

### 3.4 API Layer

- Shared `createApiClient` factory from `packages/utils`
- Cookie-based auth + refresh token flow
- Thin API service functions + TanStack Query hooks from `packages/queries`

### 3.5 Backend OOP Pattern (Critical)

Follow the exact RoyalAquatic `apps/backend/src/lib/` framework — no exceptions:

| Layer         | Class / Pattern                                          | Notes                                               |
| ------------- | -------------------------------------------------------- | --------------------------------------------------- |
| Controller    | `@singleton()` + `@Controller(path)` + method decorators | `@Get`, `@Post`, `@Patch`, `@Delete`                |
| DI            | `tsyringe` — `@inject(Service)` in constructor           | Same as RoyalAquatic                                |
| Service       | Extends `BaseService`                                    | Centralized error handling, filter builder          |
| Repository    | Extends `BaseRepository`                                 | `findAll`, `findById`, `create`, `update`, `delete` |
| Query utils   | `QueryBuilder`                                           | Search, filter, sort, pagination, populate          |
| Response      | `sendResponse(res, {...})` helper                        | Uniform API response shape                          |
| Async         | `catchAsync` wrapper                                     | No try/catch in controllers                         |
| Errors        | Extend `AppError`                                        | Global error middleware handles all                 |
| Validation MW | `validateRequest(schema)` decorator                      | Zod schema per route                                |

---

## 4. Monorepo Structure

```
HSKAcademy/
  apps/
    learning-web/          ← Learner-facing content consumption
    admin-panel/           ← Content management and publishing
    backend/               ← REST API, auth, media, import pipeline
  packages/
    forms/                 ← GenericForm + shared field components
    hooks/                 ← Reusable custom hooks
    queries/               ← Query key factory + hook factories
    types/                 ← Domain interfaces, DTOs, API response types
    ui/                    ← Shared UI primitives (shadcn/ui extensions)
    utils/                 ← API client factory, helpers, constants
    hsk/                   ← [Add if needed] Pinyin utils, tone helpers, content display
  docker-compose.yml
  docker-compose.local.yml
  turbo.json
  package.json            ← npm workspaces, turbo, prettier
  tsconfig.base.json
```

### 4.1 App Responsibilities

| App            | Role                                                                 |
| -------------- | -------------------------------------------------------------------- |
| `learning-web` | Learner: browse courses/lessons, view tabs, do exercises, flashcards |
| `admin-panel`  | Admin: create/edit all content, JSON import, audio upload, publish   |
| `backend`      | REST API: auth, CRUD, media pipeline, JSON import/export, Cloudinary |

---

## 5. Domain Data Model

### 5.1 Core Collections

#### `courses`

| Field         | Type     | Notes                  |
| ------------- | -------- | ---------------------- |
| `_id`         | ObjectId |                        |
| `name`        | String   | Display name           |
| `slug`        | String   | URL slug (e.g. `hsk1`) |
| `level`       | Number   | 1–9, admin-assigned    |
| `titleZh`     | String   | Chinese title          |
| `titleEn`     | String   | English title          |
| `titlePinyin` | String   | Pinyin pronunciation   |
| `description` | String   | Course description     |
| `isPublished` | Boolean  | Publish control        |
| `order`       | Number   | Sort order             |

#### `lessons`

| Field         | Type                    | Notes                       |
| ------------- | ----------------------- | --------------------------- |
| `_id`         | ObjectId                |                             |
| `course`      | ObjectId (FK → courses) |                             |
| `slug`        | String                  |                             |
| `type`        | String                  | `standard` \| `workbook`    |
| `titleZh`     | String                  |                             |
| `titleEn`     | String                  |                             |
| `titlePinyin` | String                  |                             |
| `order`       | Number                  | Lesson number within course |
| `isPublished` | Boolean                 |                             |

#### `vocabulary`

| Field           | Type                     | Notes                                              |
| --------------- | ------------------------ | -------------------------------------------------- |
| `_id`           | ObjectId                 |                                                    |
| `course`        | ObjectId (FK)            |                                                    |
| `lesson`        | ObjectId (FK)            |                                                    |
| `reading`       | ObjectId (FK → readings) |                                                    |
| `titleZh`       | String                   | Hanzi                                              |
| `pinyin`        | String                   |                                                    |
| `titleEn`       | String                   |                                                    |
| `partsOfSpeech` | String                   | noun, verb, adj, etc.                              |
| `audioUrl`      | String                   | Cloudinary URL (optional — Web TTS used if absent) |
| `order`         | Number                   |                                                    |

#### `readings`

| Field          | Type             | Notes                                              |
| -------------- | ---------------- | -------------------------------------------------- |
| `_id`          | ObjectId         |                                                    |
| `course`       | ObjectId (FK)    |                                                    |
| `lesson`       | ObjectId (FK)    |                                                    |
| `titleZh`      | String           |                                                    |
| `titleEn`      | String           |                                                    |
| `titlePinyin`  | String           |                                                    |
| `listeningUrl` | String           | Cloudinary audio URL (optional — Web TTS fallback) |
| `order`        | Number           |                                                    |
| `content`      | Array (embedded) | See `ContentBlock` below                           |

#### `grammar`

| Field         | Type                     | Notes                                       |
| ------------- | ------------------------ | ------------------------------------------- |
| `_id`         | ObjectId                 |                                             |
| `course`      | ObjectId (FK)            |                                             |
| `lesson`      | ObjectId (FK)            |                                             |
| `reading`     | ObjectId (FK → readings) |                                             |
| `title`       | String                   | Grammar point title                         |
| `order`       | Number                   |                                             |
| `explanation` | String                   |                                             |
| `structure`   | String                   | Pattern string e.g. `Subject + 是 + Object` |
| `examples`    | Array (embedded)         | See `GrammarExample` below                  |

### 5.2 Embedded Sub-Documents

#### `ContentBlock` (inside `readings.content[]`)

| Field        | Type   | Notes                                        |
| ------------ | ------ | -------------------------------------------- |
| `narrator`   | String | Speaker label                                |
| `textZh`     | String |                                              |
| `textEn`     | String |                                              |
| `textPinyin` | String |                                              |
| `textAudio`  | String | Cloudinary URL (optional — Web TTS fallback) |
| `order`      | Number |                                              |

#### `GrammarExample` (inside `grammar.examples[]`)

| Field        | Type   | Notes                     |
| ------------ | ------ | ------------------------- |
| `textZh`     | String |                           |
| `textEn`     | String |                           |
| `textPinyin` | String |                           |
| `textAudio`  | String | Cloudinary URL (optional) |
| `order`      | Number |                           |

### 5.3 Exercises Collection

Uses **Mongoose discriminator pattern** on a single `exercises` collection.

Base fields on every exercise document:

| Field     | Type                         | Notes                            |
| --------- | ---------------------------- | -------------------------------- |
| `_id`     | ObjectId                     |                                  |
| `course`  | ObjectId (FK)                |                                  |
| `lesson`  | ObjectId (FK)                |                                  |
| `type`    | String (discriminator key)   | One of 11 types (see below)      |
| `section` | String                       | Section label (e.g. "Section A") |
| `title`   | `{ zh, en }`                 |                                  |
| `order`   | Number                       |                                  |
| `example` | `{ zh, en, pinyin, audio? }` | Optional shared example          |

**11 Exercise Types (all in MVP):**

| Type String                         | Category |
| ----------------------------------- | -------- |
| `listen-choose-picture`             | Listen   |
| `listen-decide-true-false-picture`  | Listen   |
| `listen-decide-true-false-sentence` | Listen   |
| `listen-choose-options`             | Listen   |
| `read-choose-picture`               | Read     |
| `read-decide-true-false-sentence`   | Read     |
| `read-choose-options`               | Read     |
| `fill-the-blanks`                   | Read     |
| `match-sentences`                   | Read     |
| `rearrange-words`                   | Writing  |
| `choose-right-answers`              | Read     |

> **Note:** The `exercisedata/` folder at the project root is a prototype. During monorepo setup, migrate these files into `apps/backend/src/app/modules/exercise/` and `packages/types/` accordingly.

### 5.4 Future Collections (Deferred)

- `workbookReadings`, `workbookListening`, `workbookWriting`
- `userProgress`, `lessonAttempts`, `exerciseSubmissions`
- `flashcardDecks` (if spaced repetition is added)
- `cultureContent` (when AI generation service is integrated)

---

## 6. Learner Web App (`apps/learning-web`)

### 6.1 Route Structure

```
/                            ← Homepage (course grid)
/courses                     ← All courses listing
/course/:courseSlug          ← Course detail + lesson list
/course/:courseSlug/lesson/:lessonOrder ← Lesson view
```

### 6.2 Lesson Page Layout

```
┌──────────────────────────────────────────────────────┐
│  Lesson Header: Course > Lesson N  |  Standard | Workbook │
├──────────────────────────────────────────────────────┤
│  Tab Bar: Vocabulary | Reading | Grammar | Characters | Culture | Flashcards | Exercises │
├──────────────────────────────────────────────────────┤
│  Tab Content Panel                                   │
└──────────────────────────────────────────────────────┘
```

### 6.3 Standard Tabs — Full MVP Implementation

#### Tab 1: Vocabulary

- Inline table/grid display (no modal)
- Per row: Hanzi, Pinyin, English, POS badge, Audio button
- Audio: plays Cloudinary URL if present, else Web Speech API TTS fallback
- Pinyin visibility toggle (Zustand preference)

#### Tab 2: Reading

- Ordered `ContentBlock` items rendered as dialogue/narrative
- Per block: narrator label, Chinese text, Pinyin, English translation
- Audio per block (Cloudinary URL or TTS)
- Lesson-level listening audio player at the top

#### Tab 3: Grammar

- Grammar point cards (one per `grammar` document)
- Shows: title, structure pattern, explanation, ordered examples
- Each example: Zh / Pinyin / EN + audio button

#### Tab 4: Characters

- All unique characters from lesson vocabulary rendered as cards
- Clicking a character card → opens **HanziWriter** stroke-order animation overlay
- Show stroke count, radical, and pinyin per character
- Library: [`hanzi-writer`](https://hanziwriter.org/) (or `react-hanzi-writer` wrapper)

#### Tab 5: Culture

- **AI-powered — Demo placeholder in MVP**
- Shows a styled placeholder card: "AI Cultural Analysis — Coming Soon"
- Internal structure ready to receive AI-generated `{ title, body, relatedTopics[] }` payload
- When AI service is integrated, backend generates and caches culture content per lesson

#### Tab 6: Flashcards

- Card-flip mode using lesson vocabulary
- Front: Hanzi (+ audio button)
- Back: Pinyin + English + POS
- Controls: Previous / Flip / Next / Shuffle
- Progress indicator (e.g. "Card 3 of 18")
- Design reference: [hskuniversity.com](https://hskuniversity.com/en/course/hsk3/lesson/1)

#### Tab 7: Exercises

- Groups exercises by `section` label
- Renders correct UI component per `type` discriminator
- All 11 types implemented for learner interaction
- Correct/incorrect feedback on submission; score shown at section end
- Listen exercises: plays Cloudinary audio or TTS

### 6.4 Workbook Tabs — Placeholder Only (MVP)

Each placeholder tab should:

- Render a styled empty-state card with icon and label
- Keep the route and data contract stable for future drop-in implementation

| Tab       | Placeholder Label                  |
| --------- | ---------------------------------- |
| Listening | "Workbook Listening — Coming Soon" |
| Reading   | "Workbook Reading — Coming Soon"   |
| Writing   | "Workbook Writing — Coming Soon"   |

### 6.5 Learner Search and Filter

- Search vocabulary by hanzi / pinyin / English
- Filter by course, lesson, POS
- URL query params as source of truth (shareable links)
- Client-side filtering for small datasets; server-side API for large

### 6.6 Display Preferences (Zustand)

| Preference                       | Default    |
| -------------------------------- | ---------- |
| Show/hide pinyin                 | Show       |
| Show/hide English                | Show       |
| Active scope (standard/workbook) | Standard   |
| Active tab                       | Vocabulary |

---

## 7. Admin Panel (`apps/admin-panel`)

### 7.1 Admin Modules

| Module          | Features                                                            |
| --------------- | ------------------------------------------------------------------- |
| Courses         | CRUD, publish/unpublish, HSK level assignment (1–9)                 |
| Lessons         | CRUD per course, type (standard/workbook), order                    |
| Vocabulary      | Form-based CRUD + per-lesson JSON import                            |
| Reading         | Form-based CRUD + content block management + per-lesson JSON import |
| Grammar         | Form-based CRUD + examples management + per-lesson JSON import      |
| Exercises       | Type-specific form builder per exercise type + JSON import          |
| Audio           | Upload to Cloudinary via admin; URL auto-written to content records |
| Publish Control | Per-course and per-lesson publish toggle                            |

### 7.2 JSON Import Strategy

**Scope: per lesson, per content type** — one import payload at a time:

```json
// Vocabulary import payload (for one lesson)
{
  "schemaVersion": 1,
  "courseSlug": "hsk3",
  "lessonOrder": 1,
  "contentType": "vocabulary",
  "items": [
    {
      "titleZh": "你好",
      "pinyin": "nǐ hǎo",
      "titleEn": "Hello",
      "partsOfSpeech": "interjection",
      "order": 1
    }
  ]
}
```

Import pipeline requirements:

- Validate JSON against Zod schema pre-DB write
- Return per-item validation errors when possible
- Support `dryRun: true` mode for previewing before commit
- Upsert by natural keys (slug + order) — idempotent
- `audioUrl` is optional in import; Web TTS used when absent

### 7.3 Audio Strategy

| Scenario                 | Behavior                                                       |
| ------------------------ | -------------------------------------------------------------- |
| No audio uploaded        | Web Speech API (TTS) plays word/sentence in learner's browser  |
| Audio uploaded via admin | Stored in Cloudinary (compressed), URL saved to content record |
| Import without audio     | Accepted; audio can be added later via admin update            |

Cloudinary pipeline:

- Compress audio on upload (e.g. `quality: "auto"`, `format: "mp3"`)
- Store `publicId` and `url` in content record
- Backend abstracts provider — swappable to S3 later

---

## 8. Backend API Design (`apps/backend`)

### 8.1 Module File Pattern

Follow the exact per-module structure from RoyalAquatic:

```
src/app/modules/<domain>/
  <domain>.controller.ts     ← @Controller decorators, tsyringe @singleton
  <domain>.service.ts        ← extends BaseService
  <domain>.repository.ts     ← extends BaseRepository
  <domain>.model.ts          ← Mongoose schema + model
  <domain>.interface.ts      ← TypeScript interfaces for this domain
  <domain>.validation.ts     ← Zod schemas for request/response
  <domain>.constant.ts       ← Enums, string constants (if needed)
```

Modules to create:

- `course`, `lesson`, `vocabulary`, `reading`, `grammar`, `exercise`
- `auth`, `admin`, `user`
- `media` (Cloudinary upload abstraction)
- `import-export` (JSON ingest pipeline)
- `progress` (foundation-only for MVP)
- `culture` (placeholder + AI hook for later)

### 8.2 Backend Framework Layer (`src/lib/`)

Same as RoyalAquatic — do not deviate:

```
src/lib/
  core/
    BaseRepository.ts
    BaseService.ts
    FilterBuilder.ts
    QueryBuilder.ts
    IBaseRepository.ts
    registerControllers.ts
  decorator/          ← @Controller, @Get, @Post, @Patch, @Delete
  errors/             ← AppError + global error middleware
  middlewares/        ← validateRequest, auth, cacheFor, rateLimiter
  utils/
    sendResponse.ts
    catchAsync.ts
  db.ts
  logger.ts
```

### 8.3 API Route Groups

```
GET    /api/v1/courses                    ← public
GET    /api/v1/courses/:slug              ← public
GET    /api/v1/courses/:slug/lessons      ← public
GET    /api/v1/lessons/:id                ← public
GET    /api/v1/lessons/:id/vocabulary     ← public
GET    /api/v1/lessons/:id/readings       ← public
GET    /api/v1/lessons/:id/grammar        ← public
GET    /api/v1/lessons/:id/exercises      ← public
GET    /api/v1/lessons/:id/characters     ← public (derives from vocabulary)

POST   /api/v1/admin/courses              ← admin auth
PATCH  /api/v1/admin/courses/:id          ← admin auth
...    (full CRUD for all domains)

POST   /api/v1/admin/import/vocabulary    ← admin: per-lesson JSON import
POST   /api/v1/admin/import/reading       ← admin: per-lesson JSON import
POST   /api/v1/admin/import/grammar       ← admin: per-lesson JSON import
POST   /api/v1/admin/import/exercises     ← admin: per-lesson JSON import

POST   /api/v1/media/upload               ← admin: Cloudinary upload

POST   /api/v1/auth/login
POST   /api/v1/auth/refresh
POST   /api/v1/auth/logout

GET    /api/v1/progress/me                ← learner auth (optional)
POST   /api/v1/progress/lesson-tab        ← learner auth (optional)
```

### 8.4 Progress Tracking Foundation

Define now, implement fully later:

```typescript
// Track per user, even if UI is minimal in MVP
interface IUserProgress {
  user: ObjectId;
  course: ObjectId;
  lastVisitedLesson: ObjectId;
  completedTabs: Array<{ lesson: ObjectId; tab: string }>;
  updatedAt: Date;
}
```

---

## 9. Frontend Engineering Conventions

### 9.1 Feature Folder Structure

```
src/features/<domain>/
  components/     ← Presentational components for this feature
  hooks/          ← Domain-specific hooks (useLesson, useVocabulary)
  schemas/        ← Zod schemas for forms
  api/            ← API call functions (thin, no query logic)
```

### 9.2 Componentization (Learning Web)

Key shared components:

| Component             | Purpose                                              |
| --------------------- | ---------------------------------------------------- |
| `LessonHeader`        | Breadcrumb + scope toggle (Standard / Workbook)      |
| `ScopeTabs`           | Standard / Workbook switcher                         |
| `ModuleTabs`          | Tab navigation within a scope                        |
| `VocabularyRow`       | Single vocab item: hanzi + pinyin + EN + POS + audio |
| `AudioButton`         | Plays Cloudinary URL or falls back to Web TTS        |
| `PinyinToggle`        | Show/hide pinyin preference toggle                   |
| `ReadingBlock`        | Dialogue/narrative content block with audio          |
| `GrammarCard`         | Grammar point with structure + examples              |
| `CharacterCard`       | Character card → opens HanziWriter modal             |
| `FlashCard`           | Flip card UI for vocab review                        |
| `ExerciseRenderer`    | Discriminator-aware exercise renderer                |
| `WorkbookPlaceholder` | Styled "Coming Soon" empty state                     |
| `CulturePlaceholder`  | AI Culture tab placeholder                           |

### 9.3 Exercise Renderer Pattern

```typescript
// Discriminator-aware — no switch statement sprawl
const EXERCISE_RENDERERS: Record<ExerciseType, React.FC<ExerciseProps>> = {
  'listen-choose-picture': ListenChoosePictureExercise,
  'fill-the-blanks': FillTheBlanksExercise,
  // ...all 11 types
};

export const ExerciseRenderer = ({ exercise }: { exercise: IExercise }) => {
  const Renderer = EXERCISE_RENDERERS[exercise.type];
  return <Renderer exercise={exercise} />;
};
```

### 9.4 HanziWriter Integration

```tsx
// packages/ui or learning-web/src/components/CharacterWriter.tsx
import HanziWriter from "hanzi-writer";

// Usage: animated stroke order on character click
// Fallback: static character display if library fails to load
```

---

## 10. Package and Version Policy

- Install with `@latest` tags; workspace packages use `"*"` reference
- No pinned exact versions in source
- `npm workspaces` + `turbo` for monorepo orchestration
- `packageManager: "npm@11.x"` in root `package.json`

### Key Package Selections

| Package                 | Purpose                    |
| ----------------------- | -------------------------- |
| `react`, `react-dom`    | Frontend framework         |
| `vite`                  | Frontend build tool        |
| `tailwindcss` v4        | Styling                    |
| `shadcn/ui`             | Component library          |
| `@tanstack/react-query` | Server state               |
| `zustand`               | UI/client state            |
| `react-router-dom`      | Routing (with loaders)     |
| `react-hook-form`       | Form management            |
| `@hookform/resolvers`   | Zod ↔ RHF bridge           |
| `zod`                   | Validation (both ends)     |
| `hanzi-writer`          | Character stroke animation |
| `express`               | Backend framework          |
| `mongoose`              | MongoDB ODM                |
| `tsyringe`              | DI container               |
| `cloudinary`            | Media storage              |
| `jsonwebtoken`          | JWT auth                   |
| `vitest`                | Testing                    |

---

## 11. Deployment

### 11.1 Local Development

Docker Compose services:

```yaml
services:
  learning-web: # Vite dev server
  admin-panel: # Vite dev server
  backend: # Node.js Express
  mongodb: # MongoDB
```

### 11.2 Staging (Railway / Render)

- Deploy each app as an independent service
- Environment variables via platform secrets
- MongoDB: MongoDB Atlas (free tier or shared)
- Cloudinary: shared dev account

### 11.3 Production (VPS — Future)

- Build Docker images per app
- Nginx reverse proxy
- PM2 or Docker Compose orchestration
- Self-hosted MongoDB or Atlas M10+
- Health checks on backend and frontend containers
- HTTPS via Let's Encrypt / Cloudflare

---

## 12. Quality Gates

### 12.1 Required for MVP

- Zod schema on every API route and form
- TypeScript strict mode — no `any`
- Unit tests for pure logic and utilities (Vitest)
- API integration tests for core content routes and import pipeline
- Lint (`eslint`) + typecheck in CI (turbo pipeline)

### 12.2 Recommended Additions

- E2E smoke tests (Playwright or Vitest browser):
  - Open course → open lesson → switch tabs
  - Admin import success/failure path
- A11y: keyboard nav, WCAG contrast check
- Performance: LCP budget tracking, Cloudinary responsive image/audio loading

---

## 13. Phased Implementation Plan

### Phase 0: Foundation

- Monorepo bootstrap (turbo, npm workspaces, tsconfig.base.json)
- Shared packages skeleton (`types`, `forms`, `queries`, `utils`, `ui`, `hooks`)
- API client + query system + GenericForm wiring
- Auth baseline (admin required; learner optional)
- RoyalAquatic `src/lib/` framework copied/adapted for HSKAcademy backend
- Migrate `exercisedata/` prototype into proper backend module + types package

### Phase 1: Admin Panel + Data Ingestion (Start Here)

**Build admin first so content can be ingested before learner UI.**

- Course/Lesson CRUD (with HSK level 1–9)
- Vocabulary, Reading, Grammar CRUD (form + JSON import per lesson)
- Exercise type-specific form builder (all 11 types) + JSON import
- Audio upload → Cloudinary (compress + store URL)
- Publish/unpublish controls
- Content export (JSON per lesson)

### Phase 2: Learner Web App

- Standard lesson tabs: Vocabulary, Reading, Grammar, Characters, Flashcards, Exercises
- Culture tab: AI placeholder card
- Workbook tabs: placeholder empty-state
- Course and lesson navigation
- Search and filter (URL-based)
- HanziWriter stroke animation integration
- Web TTS fallback for all audio

### Phase 3: Progress Foundation

- Optional learner login flow
- Track `lastVisitedLesson` and `completedTabs`
- Basic progress indicator in UI (% complete per lesson)

### Phase 4: Extended Features

- Culture tab: integrate AI service (generate lesson cultural analysis)
- Workbook: real listening / reading / writing content
- Advanced exercises: scoring history, retry flow
- Spaced repetition for flashcards
- Multi-language UI (if needed)

---

## 14. Hard Constraints Checklist

- [ ] Follow RoyalAquatic folder and package patterns exactly
- [ ] No `useEffect` for initial data loads—use route loaders
- [ ] No raw CRUD in controllers—always go through `BaseService`/`BaseRepository`
- [ ] Every API input validated by Zod before touching DB
- [ ] `exercises` use discriminator model—never add type-specific fields to base schema
- [ ] `audioUrl` always optional—Web TTS is the fallback, never block content on missing audio
- [ ] Workbook lesson type: structurally present, routes stable, never removed
- [ ] Culture tab: always renders something (demo or AI content), never blank
- [ ] HSK level (1–9): stored on `course`, displayed in UI, filterable

---

## 15. Definition of Done for MVP

MVP is complete when all are true:

- [ ] Learner can browse all courses (no login required)
- [ ] Standard lesson tabs are fully functional: Vocabulary, Reading, Grammar, Characters, Flashcards, Exercises
- [ ] All 11 exercise types render and accept learner interaction
- [ ] HanziWriter stroke animation works on Characters tab
- [ ] Culture tab shows styled placeholder
- [ ] Workbook tabs show styled placeholders
- [ ] Admin can create/edit/delete courses, lessons, vocabulary, readings, grammar
- [ ] Admin can import vocabulary/reading/grammar per lesson via JSON
- [ ] Admin can build all 11 exercise types via form
- [ ] Audio plays via Cloudinary URL when present, Web TTS when absent
- [ ] Backend routes and forms validated by Zod
- [ ] Unit + API integration tests cover core content routes
- [ ] Stack runs with `docker compose up`
- [ ] Deployed to Railway or Render staging environment

---

## 16. Next Implementation Artifacts

Create in order after this guideline is approved:

| #   | File                               | Purpose                                                                 |
| --- | ---------------------------------- | ----------------------------------------------------------------------- |
| 1   | `HSKACADEMY_API_SPEC.md`           | Full API contract: routes, request/response shapes, Zod schema sketches |
| 2   | `HSKACADEMY_DATA_CONTRACTS.md`     | TypeScript interfaces + Zod schemas for all collections                 |
| 3   | `HSKACADEMY_EXERCISE_SPEC.md`      | Exercise type renderer specs + admin form field map per type            |
| 4   | `HSKACADEMY_MVP_TASK_BREAKDOWN.md` | Executable engineering tickets by phase                                 |
