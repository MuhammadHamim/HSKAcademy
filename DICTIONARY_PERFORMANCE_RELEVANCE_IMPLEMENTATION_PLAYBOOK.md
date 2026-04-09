# Dictionary Performance + Relevance Implementation Playbook

## 1) Scope and goal

This playbook turns the high-level plan into executable tasks for HSKAcademy, with concrete procedures, required tools, data inputs, and delivery checkpoints.

Primary goals:

1. Make dictionary search feel instant for learners.
2. Improve relevance so common and level-appropriate words appear first.
3. Remove runtime dependency on database lookups for dictionary enrichment.
4. Keep safe rollback and operational visibility.

## 2) Current codebase baseline (already implemented)

These are already in place and should be preserved:

1. Runtime indexing and search orchestration: apps/backend/src/app/modules/dictionary/dictionary.service.ts
2. Query normalization and ranking heuristics: apps/backend/src/app/modules/dictionary/dictionary.search.ts
3. Search API + reindex API: apps/backend/src/app/modules/dictionary/dictionary.controller.ts
4. Warm endpoint: apps/backend/src/app/modules/ping/ping.controller.ts
5. Redis publish script: apps/backend/scripts/reindex-dictionary-redis.ts
6. Dictionary query + offline cache + preload helpers: packages/queries/src/index.ts
7. Frontend debounce and modal warmup behavior: apps/learning-web/src/features/dictionary/components/FloatingDictionarySearch.tsx and apps/learning-web/src/layouts/RootLayout.tsx

## 3) Target architecture

1. Offline artifact build pipeline generates normalized dictionary entries with HSK and frequency metadata.
2. Runtime loads from artifact, builds in-memory indexes, and publishes to Redis.
3. Search scoring combines lexical match quality + HSK signal + frequency signal.
4. Frontend keeps debounce, preload, and offline fallback behaviors.
5. Deployment favors persistent compute for always-hot behavior, with Vercel + Redis as fallback mode.

## 4) Task-by-task implementation procedure

## Task A: Requirements lock and KPI contract

Objective:
Freeze quality and latency targets before code changes.

Procedure:

1. Define search quality KPIs using a golden query set.
2. Define latency SLOs for p50 and p95.
3. Define acceptance thresholds for beginner-first relevance.
4. Record all thresholds in a versioned spec document.

Tools to use:

1. Markdown spec in repo docs.
2. Spreadsheet for scoring review (manual annotation).
3. Existing local metrics in dictionary UI for quick checks.

Data/resources needed:

1. Curated learner query set (at least 200 queries).
2. Annotation sheet with expected top-3 candidates.
3. Product owner approval for ranking behavior.

Deliverables:

1. docs/dictionary-kpi-spec.md
2. Golden query CSV/JSON in apps/backend/scripts/dictionary/data/

Definition of done:

1. KPI contract approved and committed.

## Task B: Data source acquisition and licensing

Objective:
Prepare reliable, legal input datasets for offline build.

Procedure:

1. Keep CC-CEDICT from existing dependency for dictionary core.
2. Add official HSK vocabulary list files to repository data folder.
3. Add frequency dataset files (preferred: SUBTLEX-CH or equivalent licensed list).
4. Add source manifest with version/date/license URL.

Tools to use:

1. Existing npm dependency cc-cedict (already installed).
2. File checksum tool (sha256sum or equivalent) to lock dataset integrity.
3. Optional zod schema for dataset row validation.

Data/resources needed:

1. HSK list files by level.
2. Frequency list file with at least term and rank/frequency columns.
3. License review and approval record.

Deliverables:

1. apps/backend/scripts/dictionary/data/sources-manifest.json
2. apps/backend/scripts/dictionary/data/hsk/_.txt or _.csv
3. apps/backend/scripts/dictionary/data/frequency/\*.csv

Definition of done:

1. All datasets versioned and checksummed.
2. License metadata recorded.

## Task C: Offline artifact build pipeline

Objective:
Generate pre-joined dictionary artifact so runtime no longer depends on DB lookups for enrichment.

Procedure:

1. Create build script: apps/backend/scripts/dictionary/build-artifacts.ts
2. Load CC-CEDICT rows from cc-cedict package.
3. Normalize text fields (simplified, traditional, pinyin, english definitions).
4. Join HSK levels by simplified with fallback to traditional.
5. Join frequency rank/score by simplified with fallback aliases.
6. Compute deterministic entry id and canonical row hash.
7. Emit artifacts:
   - dictionary.entries.v1.ndjson
   - dictionary.meta.v1.json
   - dictionary.stats.v1.json
8. Write validation warnings for unmatched HSK/frequency rows.

Tools to use:

1. tsx to run TypeScript scripts.
2. Node stream APIs for memory-safe writing.
3. Optional csv-parse package if frequency list is CSV and complex.

Data/resources needed:

1. CC-CEDICT source rows.
2. HSK dataset files.
3. Frequency dataset files.

Deliverables:

1. apps/backend/scripts/dictionary/out/dictionary.entries.v1.ndjson
2. apps/backend/scripts/dictionary/out/dictionary.meta.v1.json
3. Script command added to apps/backend/package.json:
   - dictionary:build:artifacts

Definition of done:

1. Build completes with deterministic output.
2. Counts and checksums are stable across repeated runs.

## Task D: Artifact validation and integrity checks

Objective:
Prevent bad artifacts from reaching runtime.

Procedure:

1. Create validator script: apps/backend/scripts/dictionary/validate-artifacts.ts
2. Validate required fields and type contracts.
3. Validate uniqueness of id and token consistency.
4. Validate hskLevel and frequency ranges.
5. Fail CI on validation errors above threshold.

Tools to use:

1. zod schema validation.
2. Vitest for validation test harness.

Data/resources needed:

1. Generated artifact files from Task C.
2. Threshold configuration file.

Deliverables:

1. Validation script and tests.
2. package.json script:
   - dictionary:validate:artifacts

Definition of done:

1. Validation runs in CI and blocks invalid builds.

## Task E: Runtime integration with artifact-first indexing

Objective:
Switch dictionary runtime enrichment from DB-derived HSK mapping to artifact-driven metadata.

Procedure:

1. Introduce artifact loader module:
   - apps/backend/src/app/modules/dictionary/dictionary.artifact-loader.ts
2. Refactor reindex flow in apps/backend/src/app/modules/dictionary/dictionary.service.ts:
   - prefer artifact rows for candidate generation
   - keep index structures unchanged to minimize regression risk
3. Keep Redis persistence logic and cache key strategy.
4. Preserve API response shape in interfaces.
5. Keep memory fallback behavior if Redis is unavailable.

Tools to use:

1. Existing DictionaryService and Redis code paths.
2. Node fs streaming for artifact loading.
3. Existing logger and AppError patterns.

Data/resources needed:

1. Validated artifact output.
2. Redis instance for publish and search read path.

Deliverables:

1. Refactored dictionary.service.ts + new loader module.
2. Reindex works in both local and production modes.

Definition of done:

1. Search behavior remains stable.
2. Runtime no longer requires Course/Vocabulary DB scan for HSK mapping.

## Task F: Ranking V2 with frequency signal

Objective:
Improve relevance by adding frequency-aware scoring without sacrificing existing exact-match quality.

Procedure:

1. Extend dictionary interfaces with optional frequency fields:
   - apps/backend/src/app/modules/dictionary/dictionary.interface.ts
   - packages/types/src/index.ts
2. Add frequency signals into scorer:
   - apps/backend/src/app/modules/dictionary/dictionary.search.ts
3. Keep exact-hanzi and exact-pinyin dominance.
4. Add weighted formula:
   - lexical match base (existing)
   - HSK boost (existing, tune)
   - frequency boost (new)
5. Add config constants for tunable weights.
6. Add score debug output in internal evaluation script (not API response by default).

Tools to use:

1. Existing scoring function and matchType model.
2. Unit tests for scorer scenarios.

Data/resources needed:

1. Frequency rank data in artifact rows.
2. Golden query labels from Task A.

Deliverables:

1. Ranking code update + tests.
2. Tuning report showing baseline vs V2 delta.

Definition of done:

1. Top-3 relevance improves on golden set.
2. No major latency regression.

## Task G: Redis publish, warmup, and operational runbook

Objective:
Make indexing and warmup repeatable for deploys.

Procedure:

1. Keep existing reindex script and extend it to optionally consume artifact version.
2. Ensure warm endpoint continues to trigger ensureDictionaryIndexed.
3. Create deploy runbook:
   - build artifacts
   - validate artifacts
   - publish redis index
   - warm service
4. Add health checks for index status and backend mode.

Tools to use:

1. Existing script: apps/backend/scripts/reindex-dictionary-redis.ts
2. Existing warm endpoint: apps/backend/src/app/modules/ping/ping.controller.ts
3. Existing package script: dictionary:reindex:redis

Data/resources needed:

1. Redis connectivity and credentials.
2. Deployment secrets and environment variables.

Deliverables:

1. docs/dictionary-ops-runbook.md
2. Optional endpoint for index metadata visibility (admin/internal only).

Definition of done:

1. Deployment team can publish and warm dictionary index in one checklist.

## Task H: Hosting strategy execution

Objective:
Reduce cold-start impact for dictionary workloads.

Procedure option 1 (recommended):

1. Move backend API to persistent host (Railway/Render/VPS).
2. Keep Redis as shared index source.
3. Configure process startup to warm dictionary index once.

Procedure option 2 (if staying on Vercel):

1. Keep Redis-backed runtime as primary.
2. Trigger warm endpoint externally on a schedule.
3. Monitor cold-start and warmup latency.

Tools to use:

1. Existing backend service.
2. Existing warm endpoint.
3. External scheduler for periodic warm calls.

Data/resources needed:

1. Hosting account.
2. Redis instance with sufficient memory.
3. Observability dashboards.

Deliverables:

1. Hosting decision record.
2. Deployment config and runbook updates.

Definition of done:

1. p95 latency target met in production traffic windows.

## Task I: Evaluation and performance benchmarking

Objective:
Ship with measured improvements, not assumptions.

Procedure:

1. Create evaluation script: apps/backend/scripts/dictionary/eval-ranking.ts
2. Run baseline scorer and V2 scorer over golden query set.
3. Compute metrics:
   - top-1 hit rate
   - top-3 hit rate
   - mean reciprocal rank
4. Create latency benchmark script using local load tool.
5. Compare results by query type: hanzi, pinyin, english.

Tools to use:

1. Node script + JSON report generation.
2. Autocannon or k6 for latency/load checks.
3. Existing client-side dictionary metrics for sanity check.

Data/resources needed:

1. Golden query set and expected outcomes.
2. Staging environment matching production shape.

Deliverables:

1. reports/dictionary-ranking-baseline.json
2. reports/dictionary-ranking-v2.json
3. reports/dictionary-latency-benchmark.json

Definition of done:

1. Metrics exceed KPI thresholds from Task A.

## Task J: Rollout, safeguards, and rollback

Objective:
Deploy safely and recover fast if relevance drifts.

Procedure:

1. Add feature flag for Ranking V2.
2. Stage rollout percentages and monitor metrics.
3. Keep rollback toggle to previous scoring behavior.
4. Document emergency steps and owner contacts.

Tools to use:

1. Environment-driven feature flags.
2. Production logs and dashboards.

Data/resources needed:

1. Alert thresholds and on-call ownership.
2. Previous stable artifact and scorer version.

Deliverables:

1. docs/dictionary-rollout-plan.md
2. Feature flag config documentation.

Definition of done:

1. Controlled rollout with verified stability.

## 5) Specific tools/data/resources matrix

### Backend code tools

1. TypeScript + tsx for build/eval scripts.
2. zod for artifact row validation.
3. redis client for index storage and reads.
4. Existing dictionary modules and interfaces.

### Data assets

1. CC-CEDICT rows from cc-cedict package.
2. Official HSK lists (versioned files).
3. Frequency corpus (licensed and versioned).
4. Golden query set with expected outcomes.

### Infrastructure resources

1. Redis memory budget (recommended start: 512MB to 1GB).
2. Node backend instance memory (recommended start: 1GB+ if memory fallback must be safe).
3. Persistent host preferred for always-hot behavior.

### Human resources

1. Backend engineer for pipeline/runtime/scoring.
2. Product/linguistic reviewer for query relevance labeling.
3. DevOps owner for deploy runbook and warm strategy.

## 6) Execution order (recommended)

1. Task A -> Task B -> Task C -> Task D
2. Task E -> Task F
3. Task I baseline and V2 comparison
4. Task G operationalization
5. Task H hosting finalization
6. Task J rollout and monitoring

## 7) Milestone timeline (practical)

Week 1:

1. Tasks A-B-C complete.
2. Artifact generated and validated locally.

Week 2:

1. Tasks D-E-F complete.
2. Scoring V2 implemented and tested.

Week 3:

1. Tasks G-I complete.
2. Staging benchmarks and evaluation reports ready.

Week 4:

1. Tasks H-J complete.
2. Production rollout with guardrails.

## 8) Known risks and mitigation

1. Risk: Frequency dataset mismatch with learner vocabulary.
   Mitigation: keep tunable weights and validate with golden queries.

2. Risk: Hosting cold starts still visible on serverless.
   Mitigation: persistent host or aggressive warm strategy with Redis primary.

3. Risk: Over-boosting frequency harms exact educational intent.
   Mitigation: preserve exact-hanzi/exact-pinyin dominance and evaluate by query type.

4. Risk: Artifact corruption or stale versions.
   Mitigation: checksums, validator, and versioned metadata in CI.

## 9) Immediate next actions in this codebase

1. Create Task A KPI spec and golden query dataset in repository.
2. Implement Task C build-artifacts script and Task D validator script.
3. Wire artifact-first runtime path in dictionary.service.ts.
4. Add frequency-aware scoring in dictionary.search.ts behind a feature flag.
5. Run ranking and latency benchmarks before enabling V2 in production.
