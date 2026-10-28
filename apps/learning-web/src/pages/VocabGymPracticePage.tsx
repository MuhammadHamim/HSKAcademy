import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ArrowLeft } from "lucide-react";
import type {
  IVocabGymPracticeConfig,
  IVocabGymWordReview,
  IVocabulary,
  VocabGymWordRating,
  VocabGymFlashDirection,
} from "@repo/types";
import { FlashcardsTab } from "@/features/lesson/components/FlashcardsTab";
import { FlashcardDirectionSelector } from "@/features/vocab-gym/components/FlashcardDirectionSelector";
import {
  patchVocabGymCloudState,
  preloadVocabGymCloudState,
} from "@/features/vocab-gym/queries";
import { VOCAB_GYM_WORD_LIMIT } from "@/features/vocab-gym/services/firestore-vocab-gym-progress.service";
import {
  fetchLessonsByCourseIds,
  fetchVocabularyByCourseIds,
} from "@/features/vocab-gym/services/vocab-gym-deck.service";
import {
  readLocalPracticeState,
  writeLocalPracticeState,
} from "@/features/vocab-gym/services/vocab-gym-practice-local-state.service";
import {
  buildPracticeDeck,
  filterPracticeVocabulary,
} from "@/features/vocab-gym/utils/practice-deck";
import {
  type FlashcardReview,
  type FlashcardRating,
  getFlashcardReviewScopeKey,
  useFlashcardReviewStore,
} from "@/stores/flashcardReview.store";
import {
  isAccessTokenActive,
  useLearnerAuthStore,
} from "@/stores/learnerAuth.store";
import { useLearnerToastStore } from "@/stores/learner-toast-store";

const EMPTY_REVIEWS: Record<string, FlashcardReview> = {};
const PRACTICE_UI_STORAGE_PREFIX = "hsk.vocabGym.practiceUi.";

type PersistedPracticeUi = {
  direction?: VocabGymFlashDirection;
  reviewFilter?: FlashcardRating | null;
  unratedOnly?: boolean;
};

function readPracticeUi(
  userId: string,
  practiceId: string,
): PersistedPracticeUi {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(
      `${PRACTICE_UI_STORAGE_PREFIX}${encodeURIComponent(userId)}.${encodeURIComponent(practiceId)}`,
    );
    if (!raw) return {};
    const value = JSON.parse(raw) as PersistedPracticeUi;
    return {
      direction:
        value.direction === "en-zh" || value.direction === "pinyin-zh"
          ? value.direction
          : value.direction === "zh-en"
            ? "zh-en"
            : undefined,
      reviewFilter:
        value.reviewFilter === null ||
        value.reviewFilter === "again" ||
        value.reviewFilter === "hard" ||
        value.reviewFilter === "good" ||
        value.reviewFilter === "easy"
          ? value.reviewFilter
          : undefined,
      unratedOnly: value.unratedOnly === true,
    };
  } catch {
    return {};
  }
}

export default function VocabGymPracticePage() {
  const navigate = useNavigate();
  const params = useParams();
  const practiceId = params.practiceId?.trim() ?? "";

  const accessToken = useLearnerAuthStore((state) => state.accessToken.trim());
  const userId = useLearnerAuthStore((state) => state.user?._id ?? "");

  const toastError = useLearnerToastStore((state) => state.error);
  const toastSuccess = useLearnerToastStore((state) => state.success);

  const isAuthenticated = useMemo(
    () => isAccessTokenActive(accessToken) && Boolean(userId.trim()),
    [accessToken, userId],
  );

  const [practice, setPractice] = useState<IVocabGymPracticeConfig | null>(
    null,
  );
  const [practiceSnapshot, setPracticeSnapshot] = useState<
    IVocabGymPracticeConfig[]
  >([]);
  const [deck, setDeck] = useState<IVocabulary[]>([]);
  const [availableCount, setAvailableCount] = useState(0);
  const [direction, setDirection] = useState<VocabGymFlashDirection>(
    () => readPracticeUi(userId, practiceId).direction ?? "zh-en",
  );
  const [isLoading, setIsLoading] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [reviewFilter, setReviewFilter] = useState<FlashcardRating | null>(
    () => readPracticeUi(userId, practiceId).reviewFilter ?? null,
  );
  const [unratedOnly, setUnratedOnly] = useState(
    () => readPracticeUi(userId, practiceId).unratedOnly ?? false,
  );
  const wordReviewsRef = useRef<Record<string, IVocabGymWordReview>>({});
  const latestPracticeRef = useRef<IVocabGymPracticeConfig | null>(null);
  const shuffleSaveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  const reviewScopeKey = practice
    ? getFlashcardReviewScopeKey(`vocab-gym:${userId}`, practice.id)
    : "";
  const reviews = useFlashcardReviewStore(
    (state) => state.reviewsByScope[reviewScopeKey] ?? EMPTY_REVIEWS,
  );

  const loadPractice = useCallback(async () => {
    if (!isAuthenticated || !practiceId) {
      setPractice(null);
      setDeck([]);
      setErrorMessage(
        practiceId
          ? "Sign in is required to open practice."
          : "Practice ID is missing.",
      );
      return;
    }

    setIsLoading(true);
    setErrorMessage("");
    latestPracticeRef.current = null;

    try {
      const cloudState = await preloadVocabGymCloudState({
        userId,
      });
      const cloudWordReviews = cloudState?.wordReviews ?? {};
      const practices = cloudState?.practices ?? [];
      setPracticeSnapshot(practices);
      const cloudPractice =
        practices.find((entry) => {
          return entry.id === practiceId || practiceId.endsWith(`-${entry.id}`);
        }) ?? null;

      if (!cloudPractice) {
        setPractice(null);
        setDeck([]);
        setErrorMessage("This practice no longer exists.");
        return;
      }

      const localPracticeState = readLocalPracticeState(
        userId,
        cloudPractice.id,
      );
      const targetPractice = localPracticeState
        ? {
            ...cloudPractice,
            ...(localPracticeState.updatedAt > cloudPractice.updatedAt
              ? localPracticeState
              : {}),
          }
        : cloudPractice;
      latestPracticeRef.current = targetPractice;
      const reviewStore = useFlashcardReviewStore.getState();
      reviewStore.hydrateScope("vocab-gym", targetPractice.id);
      const legacyLocalReviews =
        useFlashcardReviewStore.getState().reviewsByScope[
          getFlashcardReviewScopeKey("vocab-gym", targetPractice.id)
        ] ?? {};
      reviewStore.hydrateScope(`vocab-gym:${userId}`, targetPractice.id);
      wordReviewsRef.current = cloudWordReviews;

      const requiresLessons = targetPractice.lessonSelectionMode === "range";

      const [vocabularyPool, lessonsPool] = await Promise.all([
        fetchVocabularyByCourseIds({
          courseIds: targetPractice.courseIds,
          maxFetchPerCourse: null,
        }),
        requiresLessons
          ? fetchLessonsByCourseIds(targetPractice.courseIds)
          : Promise.resolve([]),
      ]);

      const nextDeck = buildPracticeDeck({
        practice: targetPractice,
        vocabularyPool,
        lessonsPool,
      });
      const nextAvailableCount = filterPracticeVocabulary({
        practice: targetPractice,
        vocabularyPool,
        lessonsPool,
      }).length;

      const practiceRatings: Record<string, VocabGymWordRating> = {
        ...(targetPractice.wordRatings ?? {}),
      };
      const practiceReviews: Record<string, IVocabGymWordReview> = {};
      const emptyReview: IVocabGymWordReview = {
        repetitions: 0,
        intervalDays: 0,
        easeFactor: 2.5,
        dueAt: new Date(0).toISOString(),
        lastReviewedAt: new Date(0).toISOString(),
      };

      for (const vocabulary of nextDeck) {
        const cloudReview = cloudWordReviews[vocabulary._id];
        const localReview = legacyLocalReviews[vocabulary._id];
        const legacyReview =
          localReview &&
          (!cloudReview ||
            localReview.lastReviewedAt > cloudReview.lastReviewedAt)
            ? localReview
            : cloudReview;
        const rating =
          practiceRatings[vocabulary._id] ?? legacyReview?.lastRating;
        if (!rating) continue;

        practiceRatings[vocabulary._id] = rating;
        practiceReviews[vocabulary._id] = {
          ...(legacyReview ?? emptyReview),
          lastRating: rating,
        };
      }

      const ratingsChanged =
        JSON.stringify(practiceRatings) !==
        JSON.stringify(targetPractice.wordRatings ?? {});
      const practiceWithMigratedRatings = ratingsChanged
        ? {
            ...targetPractice,
            wordRatings: practiceRatings,
            updatedAt: new Date().toISOString(),
          }
        : targetPractice;

      reviewStore.mergeReviews(
        `vocab-gym:${userId}`,
        targetPractice.id,
        practiceReviews,
      );

      const localPracticeIsNewer = Boolean(
        localPracticeState &&
        localPracticeState.updatedAt > cloudPractice.updatedAt,
      );
      if (ratingsChanged || localPracticeIsNewer) {
        latestPracticeRef.current = practiceWithMigratedRatings;
        writeLocalPracticeState(userId, targetPractice.id, {
          vocabularyOrder: practiceWithMigratedRatings.vocabularyOrder,
          currentVocabularyId: practiceWithMigratedRatings.currentVocabularyId,
          wordRatings: practiceWithMigratedRatings.wordRatings,
          updatedAt: practiceWithMigratedRatings.updatedAt,
        });
        await patchVocabGymCloudState({
          userId,
          patch: {
            practices: practices.map((entry) =>
              entry.id === targetPractice.id
                ? practiceWithMigratedRatings
                : entry,
            ),
          },
        });
      }

      setPractice(practiceWithMigratedRatings);
      latestPracticeRef.current = practiceWithMigratedRatings;
      const savedPracticeUi = readPracticeUi(userId, targetPractice.id);
      setDirection(savedPracticeUi.direction ?? targetPractice.direction);
      setReviewFilter(savedPracticeUi.reviewFilter ?? null);
      setUnratedOnly(savedPracticeUi.unratedOnly ?? false);
      setAvailableCount(nextAvailableCount);
      setDeck(nextDeck);
    } catch (caughtError) {
      setPractice(null);
      setDeck([]);
      const message =
        caughtError instanceof Error
          ? caughtError.message
          : "Could not open this practice deck.";
      setErrorMessage(message);
      toastError("Practice load failed", message);
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, practiceId, toastError, userId]);

  useEffect(() => {
    void loadPractice();
  }, [loadPractice]);

  useEffect(() => {
    if (!practice || typeof window === "undefined") return;
    try {
      window.localStorage.setItem(
        `${PRACTICE_UI_STORAGE_PREFIX}${encodeURIComponent(userId)}.${encodeURIComponent(practice.id)}`,
        JSON.stringify({
          direction,
          reviewFilter,
          unratedOnly,
        } satisfies PersistedPracticeUi),
      );
    } catch {
      // Keep current practice controls usable when local storage is unavailable.
    }
  }, [direction, practice, reviewFilter, unratedOnly, userId]);

  const persistPracticeState = useCallback(
    (updates: Partial<IVocabGymPracticeConfig>) => {
      const current = latestPracticeRef.current;
      if (!current || !isAuthenticated) return;

      const nextPractice = {
        ...current,
        ...updates,
        updatedAt: new Date().toISOString(),
      };
      latestPracticeRef.current = nextPractice;
      setPractice(nextPractice);
      setPracticeSnapshot((snapshot) =>
        snapshot.map((entry) =>
          entry.id === nextPractice.id ? nextPractice : entry,
        ),
      );
      writeLocalPracticeState(userId, nextPractice.id, {
        vocabularyOrder: nextPractice.vocabularyOrder,
        currentVocabularyId: nextPractice.currentVocabularyId,
        wordRatings: nextPractice.wordRatings,
        updatedAt: nextPractice.updatedAt,
      });

      if (shuffleSaveTimeoutRef.current) {
        clearTimeout(shuffleSaveTimeoutRef.current);
      }
      shuffleSaveTimeoutRef.current = setTimeout(() => {
        const latestPractice = latestPracticeRef.current;
        if (!latestPractice) return;

        void (async () => {
          try {
            const cloudPractices =
              (await preloadVocabGymCloudState({ userId, force: true }))
                ?.practices ?? [];
            const nextPractices = cloudPractices.some(
              (entry) => entry.id === latestPractice.id,
            )
              ? cloudPractices.map((entry) =>
                  entry.id === latestPractice.id ? latestPractice : entry,
                )
              : [...cloudPractices, latestPractice];
            await patchVocabGymCloudState({
              userId,
              patch: {
                practices: nextPractices,
                wordReviews: wordReviewsRef.current,
              },
            });
            setPracticeSnapshot(nextPractices);
          } catch (caughtError) {
            toastError(
              "Practice sync failed",
              caughtError instanceof Error
                ? caughtError.message
                : "Your changes are saved on this device and will sync after retrying.",
            );
          }
        })();
      }, 350);
    },
    [isAuthenticated, toastError, userId],
  );

  const persistWordReview = useCallback(
    (vocabularyId: string, review: IVocabGymWordReview) => {
      const nextReviews = { ...wordReviewsRef.current, [vocabularyId]: review };
      const boundedReviews = Object.fromEntries(
        Object.entries(nextReviews)
          .sort((left, right) =>
            right[1].lastReviewedAt.localeCompare(left[1].lastReviewedAt),
          )
          .slice(0, VOCAB_GYM_WORD_LIMIT),
      );
      wordReviewsRef.current = boundedReviews;
      const currentPractice = latestPracticeRef.current;
      if (!currentPractice || !review.lastRating) return;
      const practiceRatings = {
        ...(currentPractice.wordRatings ?? {}),
        [vocabularyId]: review.lastRating,
      };
      persistPracticeState({ wordRatings: practiceRatings });
    },
    [persistPracticeState],
  );

  const ratingCounts = useMemo(() => {
    const counts: Record<FlashcardRating, number> = {
      again: 0,
      hard: 0,
      good: 0,
      easy: 0,
    };
    const deckIds = new Set(deck.map((item) => item._id));

    for (const [vocabularyId, review] of Object.entries(reviews)) {
      if (deckIds.has(vocabularyId) && review.lastRating) {
        counts[review.lastRating] += 1;
      }
    }

    return counts;
  }, [deck, reviews]);

  const completePractice = useCallback(async () => {
    if (!practice || !isAuthenticated) {
      navigate("/vocab-gym");
      return;
    }

    setIsCompleting(true);

    try {
      if (shuffleSaveTimeoutRef.current) {
        clearTimeout(shuffleSaveTimeoutRef.current);
        shuffleSaveTimeoutRef.current = null;
      }
      const latestPractice = latestPracticeRef.current ?? practice;
      const currentPractices =
        (await preloadVocabGymCloudState({ userId, force: true }))?.practices ??
        practiceSnapshot;
      const nowIso = new Date().toISOString();

      const nextPractices = currentPractices.map((entry) => {
        if (entry.id !== latestPractice.id) {
          return entry;
        }

        const nextPractice = {
          ...entry,
          ...latestPractice,
          completedAt: nowIso,
          updatedAt: nowIso,
        };
        latestPracticeRef.current = nextPractice;
        return nextPractice;
      });

      if (!nextPractices.some((entry) => entry.id === latestPractice.id)) {
        nextPractices.push({
          ...latestPractice,
          completedAt: nowIso,
          updatedAt: nowIso,
        });
      }

      await patchVocabGymCloudState({
        userId,
        patch: {
          practices: nextPractices,
          wordReviews: wordReviewsRef.current,
        },
      });

      setPracticeSnapshot(nextPractices);
      setPractice(
        nextPractices.find((entry) => entry.id === latestPractice.id) ??
          latestPractice,
      );

      toastSuccess("Practice completed", `${latestPractice.name} completed.`);
      navigate("/vocab-gym");
    } catch (caughtError) {
      toastError(
        "Complete practice failed",
        caughtError instanceof Error
          ? caughtError.message
          : "Could not mark this practice as completed.",
      );
    } finally {
      setIsCompleting(false);
    }
  }, [
    isAuthenticated,
    navigate,
    practice,
    practiceSnapshot,
    toastError,
    toastSuccess,
    userId,
  ]);

  const persistDeckOrder = useCallback(
    async (orderedVocabulary: IVocabulary[]) => {
      persistPracticeState({
        vocabularyOrder: orderedVocabulary.map((item) => item._id),
        currentVocabularyId: orderedVocabulary[0]?._id ?? null,
      });
    },
    [persistPracticeState],
  );

  const persistCurrentVocabulary = useCallback(
    (vocabularyId: string) => {
      if (latestPracticeRef.current?.currentVocabularyId === vocabularyId)
        return;
      persistPracticeState({ currentVocabularyId: vocabularyId });
    },
    [persistPracticeState],
  );

  if (!isAuthenticated) {
    return (
      <section className="grid min-w-0 gap-4">
        <article className="min-w-0 rounded-md border border-border bg-card p-5 shadow-sm">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Practice deck
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Please sign in to continue your saved vocabulary practice.
          </p>
          <div className="mt-4">
            <Link
              to="/login"
              className="inline-flex h-9 items-center rounded-md border border-primary bg-primary px-3 text-xs font-semibold text-primary-foreground transition hover:opacity-95"
            >
              Login
            </Link>
          </div>
        </article>
      </section>
    );
  }

  return (
    <section className="grid min-w-0 gap-4">
      <article className="min-w-0 rounded-md border border-border bg-card p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <nav className="mb-2 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
              <Link to="/" className="transition hover:text-foreground">
                Workspace
              </Link>
              <span>/</span>
              <Link
                to="/vocab-gym"
                className="transition hover:text-foreground"
              >
                Vocab Gym
              </Link>
              <span>/</span>
              <span className="font-semibold text-foreground">Practice</span>
            </nav>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Vocab Gym
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
              {practice ? practice.name : "Practice deck"}
            </h1>
            {practice ? (
              <p className="mt-2 text-sm text-muted-foreground">
                {deck.length} cards in this run · {availableCount} available in
                the selected scope
              </p>
            ) : null}
          </div>

          <div className="grid w-full grid-cols-1 gap-2 min-[380px]:grid-cols-2 sm:w-auto sm:grid-cols-none sm:auto-cols-max sm:grid-flow-col sm:justify-end">
            <Link
              to="/vocab-gym"
              className="inline-flex h-9 w-full items-center justify-center gap-1 whitespace-nowrap rounded-md border border-border bg-card px-3 text-xs font-semibold text-foreground transition hover:bg-muted"
            >
              <ArrowLeft size={12} aria-hidden />
              Back
            </Link>

            {practice ? (
              <button
                type="button"
                onClick={() => {
                  void completePractice();
                }}
                disabled={isCompleting}
                className="inline-flex h-9 w-full items-center justify-center whitespace-nowrap rounded-md border border-primary bg-primary px-3 text-xs font-semibold text-primary-foreground transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isCompleting ? (
                  "Completing..."
                ) : (
                  <>
                    <span className="min-[420px]:hidden">Complete</span>
                    <span className="hidden min-[420px]:inline">
                      Complete practice
                    </span>
                  </>
                )}
              </button>
            ) : null}
          </div>
        </div>
      </article>

      {isLoading ? (
        <article className="rounded-md border border-border bg-card p-5 shadow-sm sm:p-6">
          <div className="animate-pulse space-y-4">
            <div className="h-4 w-40 rounded-md bg-muted/70" />
            <div className="h-14 rounded-md bg-muted/50" />
            <div className="h-48 rounded-md bg-muted/40" />
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            Preparing your practice deck...
          </p>
        </article>
      ) : null}

      {errorMessage && !isLoading ? (
        <article className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {errorMessage}
        </article>
      ) : null}

      {!isLoading && !errorMessage && practice ? (
        deck.length < 1 ? (
          <article className="rounded-md border border-border bg-card p-4 text-sm text-muted-foreground shadow-sm">
            This practice has no matching vocabulary right now.
          </article>
        ) : (
          <article className="rounded-md border border-border bg-card p-4 shadow-sm sm:p-5">
            {deck.length < practice.targetCount ? (
              <p className="mb-3 rounded-md border border-amber-300/60 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-200">
                This scope contains {availableCount} available words, so this
                run contains {deck.length} cards instead of the requested{" "}
                {practice.targetCount}.
              </p>
            ) : null}
            <FlashcardDirectionSelector
              value={direction}
              onChange={setDirection}
              className="mb-3"
            />

            <FlashcardsTab
              vocabulary={deck}
              courseId={`vocab-gym:${userId}`}
              lessonId={practice.id}
              direction={direction}
              reviewFilter={reviewFilter}
              unratedOnly={unratedOnly}
              fixedPracticeDeck
              defaultDueOnly={false}
              currentVocabularyId={practice.currentVocabularyId}
              onCurrentVocabularyChange={persistCurrentVocabulary}
              onReviewChange={persistWordReview}
              onDeckOrderChange={persistDeckOrder}
            />

            <div className="mt-3 grid gap-2 rounded-md border border-border bg-muted/20 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Practice queues
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Rate cards while studying, then return to a queue for
                    focused review.
                  </p>
                </div>
                <span className="text-xs text-muted-foreground">
                  {Object.values(ratingCounts).reduce(
                    (total, count) => total + count,
                    0,
                  )}{" "}
                  rated
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                {(
                  [
                    { key: "all", label: "All cards", count: deck.length },
                    {
                      key: "unrated",
                      label: "Unrated",
                      count: Math.max(
                        0,
                        deck.length -
                          Object.values(ratingCounts).reduce(
                            (total, count) => total + count,
                            0,
                          ),
                      ),
                    },
                    { key: "again", label: "Again", count: ratingCounts.again },
                    { key: "hard", label: "Hard", count: ratingCounts.hard },
                    { key: "good", label: "Good", count: ratingCounts.good },
                    { key: "easy", label: "Easy", count: ratingCounts.easy },
                  ] as const
                ).map(({ key, label, count }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      if (key === "unrated") {
                        setReviewFilter(null);
                        setUnratedOnly(true);
                      } else {
                        setUnratedOnly(false);
                        setReviewFilter(key === "all" ? null : key);
                      }
                    }}
                    className={[
                      "inline-flex min-w-0 items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-xs font-semibold transition",
                      (
                        key === "unrated"
                          ? unratedOnly
                          : key === "all"
                            ? !unratedOnly && reviewFilter === null
                            : !unratedOnly && reviewFilter === key
                      )
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-foreground hover:border-primary/40 hover:bg-primary/5",
                    ].join(" ")}
                  >
                    <span className="truncate">{label}</span>
                    <span className="shrink-0 opacity-75">{count}</span>
                  </button>
                ))}
              </div>
            </div>
          </article>
        )
      ) : null}
    </section>
  );
}
