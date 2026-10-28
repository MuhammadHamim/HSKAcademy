import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { gsap } from "gsap";
import { RotateCw, Sparkles, Volume2 } from "lucide-react";
import type { IVocabulary, VocabGymFlashDirection } from "@repo/types";
import { playAudioOrTts, preloadAudioUrls } from "@/lib/audio";
import { prefersReducedMotion, smoothScrollToElement } from "@/lib/motion";
import { toLowercasePinyin } from "@/lib/pinyin";
import { CreatePracticeButton } from "@/features/vocab-gym/components/CreatePracticeButton";
import {
  type FlashcardReview,
  type FlashcardRating,
  getFlashcardReviewScopeKey,
  useFlashcardReviewStore,
} from "@/stores/flashcardReview.store";

type FlashcardsTabProps = {
  vocabulary: IVocabulary[];
  courseId: string;
  lessonId: string;
  direction?: VocabGymFlashDirection;
  reviewFilter?: FlashcardRating | null;
  unratedOnly?: boolean;
  fixedPracticeDeck?: boolean;
  defaultDueOnly?: boolean;
  onCreatePractice?: () => void;
  onDeckOrderChange?: (orderedVocabulary: IVocabulary[]) => Promise<void>;
  currentVocabularyId?: string | null;
  onCurrentVocabularyChange?: (vocabularyId: string) => void;
  onReviewChange?: (vocabularyId: string, review: FlashcardReview) => void;
};

type Difficulty = FlashcardRating;

type FlashcardViewState = {
  index: number;
  currentVocabularyId?: string;
  flipped: boolean;
  deckSeed: number;
  dueOnly: boolean;
};

type PersistedFlashcardProgress = {
  index: number;
  currentVocabularyId?: string;
  flipped: boolean;
  deckSeed: number;
  dueOnly: boolean;
  viewsByFilter: Record<string, FlashcardViewState>;
};

function getFlashcardProgressKey(courseId: string, lessonId: string): string {
  return `hsk.flashcards.progress.${encodeURIComponent(courseId)}.${encodeURIComponent(lessonId)}`;
}

function readFlashcardProgress(
  courseId: string,
  lessonId: string,
): PersistedFlashcardProgress | null {
  if (typeof window === "undefined") return null;
  try {
    const currentKey = getFlashcardProgressKey(courseId, lessonId);
    let raw = window.localStorage.getItem(currentKey);
    if (!raw && courseId.startsWith("vocab-gym:")) {
      raw = window.localStorage.getItem(
        getFlashcardProgressKey("vocab-gym", lessonId),
      );
    }
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<PersistedFlashcardProgress>;
    if (!Number.isFinite(value.index) || !Number.isFinite(value.deckSeed))
      return null;
    return {
      index: Math.max(0, Math.trunc(value.index ?? 0)),
      currentVocabularyId:
        typeof value.currentVocabularyId === "string"
          ? value.currentVocabularyId
          : undefined,
      flipped: value.flipped === true,
      deckSeed: Math.max(0, Math.trunc(value.deckSeed ?? 0)),
      dueOnly: value.dueOnly === true,
      viewsByFilter:
        value.viewsByFilter && typeof value.viewsByFilter === "object"
          ? value.viewsByFilter
          : {},
    };
  } catch {
    return null;
  }
}

function shuffle<T>(items: T[]): T[] {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [
      shuffled[swapIndex]!,
      shuffled[index]!,
    ];
  }

  if (
    shuffled.length > 1 &&
    shuffled.every((item, index) => item === items[index])
  ) {
    shuffled.push(shuffled.shift()!);
  }
  return shuffled;
}

function computeNextReview(
  previous: FlashcardReview | undefined,
  difficulty: Difficulty,
): FlashcardReview {
  const now = new Date();
  const previousEase = previous?.easeFactor ?? 2.5;
  const previousInterval = previous?.intervalDays ?? 0;
  const previousReps = previous?.repetitions ?? 0;

  let repetitions = previousReps;
  let intervalDays = previousInterval;
  let easeFactor = previousEase;

  if (difficulty === "again") {
    repetitions = 0;
    intervalDays = 1;
    easeFactor = Math.max(1.3, previousEase - 0.2);
  }

  if (difficulty === "hard") {
    repetitions = previousReps + 1;
    intervalDays = Math.max(1, Math.round((previousInterval || 1) * 1.2));
    easeFactor = Math.max(1.3, previousEase - 0.12);
  }

  if (difficulty === "good") {
    repetitions = previousReps + 1;
    if (repetitions <= 1) intervalDays = 1;
    else if (repetitions === 2) intervalDays = 3;
    else
      intervalDays = Math.max(
        4,
        Math.round((previousInterval || 3) * previousEase),
      );
  }

  if (difficulty === "easy") {
    repetitions = previousReps + 1;
    easeFactor = previousEase + 0.15;
    if (repetitions <= 1) intervalDays = 4;
    else
      intervalDays = Math.max(
        6,
        Math.round((previousInterval || 4) * easeFactor * 1.1),
      );
  }

  const dueDate = new Date(now);
  dueDate.setDate(dueDate.getDate() + intervalDays);

  return {
    repetitions,
    intervalDays,
    easeFactor,
    dueAt: dueDate.toISOString(),
    lastReviewedAt: now.toISOString(),
  };
}

const EMPTY_REVIEWS: Record<string, FlashcardReview> = {};
const SMALL_SCREEN_QUERY = "(max-width: 1023px)";

function resolveFrontText(
  item: IVocabulary,
  direction: VocabGymFlashDirection,
): string {
  if (direction === "en-zh") {
    return item.titleEn;
  }

  if (direction === "pinyin-zh") {
    return toLowercasePinyin(item.pinyin);
  }

  return item.titleZh;
}

function resolveBackPrimaryText(
  item: IVocabulary,
  direction: VocabGymFlashDirection,
): string {
  if (direction === "zh-en") {
    return item.titleEn;
  }

  return item.titleZh;
}

function resolveBackSecondaryText(
  item: IVocabulary,
  direction: VocabGymFlashDirection,
): string {
  if (direction === "pinyin-zh") {
    return item.titleEn;
  }

  return toLowercasePinyin(item.pinyin);
}

function resolveFrontHint(direction: VocabGymFlashDirection): string {
  if (direction === "en-zh") {
    return "Tap to reveal Chinese + pinyin";
  }

  if (direction === "pinyin-zh") {
    return "Tap to reveal hanzi + meaning";
  }

  return "Tap to reveal pinyin + meaning";
}

function resolveDirectionLabel(direction: VocabGymFlashDirection): string {
  if (direction === "en-zh") {
    return "EN -> ZH";
  }

  if (direction === "pinyin-zh") {
    return "Pinyin -> ZH";
  }

  return "ZH -> EN";
}

export function FlashcardsTab({
  vocabulary,
  courseId,
  lessonId,
  direction = "zh-en",
  reviewFilter = null,
  unratedOnly = false,
  fixedPracticeDeck = false,
  defaultDueOnly = true,
  onCreatePractice,
  onDeckOrderChange,
  currentVocabularyId,
  onCurrentVocabularyChange,
  onReviewChange,
}: FlashcardsTabProps) {
  const initialProgress = useMemo(
    () => readFlashcardProgress(courseId, lessonId),
    [courseId, lessonId],
  );
  const [richMotionEnabled, setRichMotionEnabled] = useState(() => {
    if (typeof window === "undefined") {
      return !prefersReducedMotion();
    }

    return (
      !prefersReducedMotion() && !window.matchMedia(SMALL_SCREEN_QUERY).matches
    );
  });
  const [index, setIndex] = useState(initialProgress?.index ?? 0);
  const [flipped, setFlipped] = useState(initialProgress?.flipped ?? false);
  const [deckSeed, setDeckSeed] = useState(initialProgress?.deckSeed ?? 0);
  const [dueOnly, setDueOnly] = useState(
    initialProgress?.dueOnly ?? defaultDueOnly,
  );
  const previousDirectionRef = useRef(direction);
  const viewStateByFilterRef = useRef<Record<string, FlashcardViewState>>(
    initialProgress?.viewsByFilter ?? {},
  );
  const pendingRestoreVocabularyIdRef = useRef(
    currentVocabularyId ?? initialProgress?.currentVocabularyId,
  );
  const [shuffledVocabulary, setShuffledVocabulary] = useState<
    IVocabulary[] | null
  >(null);
  const reviewFilterKey = unratedOnly ? "unrated" : (reviewFilter ?? "all");
  const previousReviewFilterKeyRef = useRef(reviewFilterKey);
  const isReviewFilterChanging =
    previousReviewFilterKeyRef.current !== reviewFilterKey;
  const cardButtonRef = useRef<HTMLButtonElement | null>(null);
  const cardFaceRef = useRef<HTMLDivElement | null>(null);
  const cardViewportRef = useRef<HTMLDivElement | null>(null);
  const ratingButtonsRef = useRef<HTMLDivElement | null>(null);
  const hasMountedCardRef = useRef(false);

  const ensureFrontFace = useCallback(() => {
    setFlipped(false);

    const face = cardFaceRef.current;
    if (!face) {
      return;
    }

    gsap.killTweensOf(face);
    gsap.set(face, {
      rotateY: 0,
    });
  }, []);

  const moveToCard = useCallback(
    (computeNextIndex: (currentIndex: number) => number) => {
      ensureFrontFace();
      setIndex((currentIndex) => computeNextIndex(currentIndex));
    },
    [ensureFrontFace],
  );

  const scopeKey = useMemo(
    () => getFlashcardReviewScopeKey(courseId, lessonId),
    [courseId, lessonId],
  );
  const reviews = useFlashcardReviewStore(
    (state) => state.reviewsByScope[scopeKey] ?? EMPTY_REVIEWS,
  );
  const hydrateScope = useFlashcardReviewStore((state) => state.hydrateScope);
  const setReview = useFlashcardReviewStore((state) => state.setReview);

  useEffect(() => {
    hydrateScope(courseId, lessonId);
    const savedProgress = readFlashcardProgress(courseId, lessonId);
    viewStateByFilterRef.current = savedProgress?.viewsByFilter ?? {};
    previousReviewFilterKeyRef.current = reviewFilterKey;
    pendingRestoreVocabularyIdRef.current = savedProgress?.currentVocabularyId;
    setIndex(savedProgress?.index ?? 0);
    setFlipped(savedProgress?.flipped ?? false);
    setDeckSeed(savedProgress?.deckSeed ?? 0);
    setDueOnly(savedProgress?.dueOnly ?? defaultDueOnly);
  }, [courseId, defaultDueOnly, hydrateScope, lessonId]);

  useEffect(() => {
    if (currentVocabularyId) {
      pendingRestoreVocabularyIdRef.current = currentVocabularyId;
    }
  }, [currentVocabularyId]);

  useEffect(() => {
    setShuffledVocabulary(null);
  }, [vocabulary]);

  useEffect(() => {
    if (previousDirectionRef.current !== direction) {
      ensureFrontFace();
      previousDirectionRef.current = direction;
    }
  }, [direction, ensureFrontFace]);

  const dueCardIds = useMemo(() => {
    const now = Date.now();
    const due = new Set<string>();

    for (const item of vocabulary) {
      const review = reviews[item._id];
      if (!review) {
        due.add(item._id);
        continue;
      }

      const dueAt = new Date(review.dueAt).getTime();
      if (!dueAt || dueAt <= now) {
        due.add(item._id);
      }
    }

    return due;
  }, [reviews, vocabulary]);

  // Keep a shuffled practice order stable when a rating updates the review
  // store; ratings should filter this order, never reshuffle its cards.
  const orderedVocabulary = useMemo(
    () =>
      shuffledVocabulary ?? (deckSeed === 0 ? vocabulary : shuffle(vocabulary)),
    [deckSeed, shuffledVocabulary, vocabulary],
  );

  const deck = useMemo(() => {
    if (!vocabulary.length) return [];
    const source = orderedVocabulary;
    if (unratedOnly) {
      return source.filter((item) => !reviews[item._id]?.lastRating);
    }

    if (reviewFilter) {
      return source.filter(
        (item) => reviews[item._id]?.lastRating === reviewFilter,
      );
    }

    if (fixedPracticeDeck || !dueOnly) return source;

    const filtered = source.filter((item) => dueCardIds.has(item._id));
    return filtered.length ? filtered : source;
  }, [
    dueCardIds,
    dueOnly,
    fixedPracticeDeck,
    orderedVocabulary,
    reviewFilter,
    reviews,
    unratedOnly,
    vocabulary.length,
  ]);

  useEffect(() => {
    if (isReviewFilterChanging) {
      return;
    }

    if (index < deck.length) return;
    ensureFrontFace();
    setIndex(0);
  }, [
    deck.length,
    ensureFrontFace,
    index,
    isReviewFilterChanging,
    unratedOnly,
  ]);

  const current = deck[index];
  const nextCard =
    deck.length > 1 ? deck[(index + 1) % deck.length] : undefined;
  const dueCount = dueCardIds.size;
  const deckProgressPercent =
    deck.length > 0 ? ((index + 1) / deck.length) * 100 : 0;

  useEffect(() => {
    const savedVocabularyId = pendingRestoreVocabularyIdRef.current;
    if (!savedVocabularyId || deck.length === 0) return;
    const restoredIndex = deck.findIndex(
      (item) => item._id === savedVocabularyId,
    );
    pendingRestoreVocabularyIdRef.current = undefined;
    if (restoredIndex >= 0) setIndex(restoredIndex);
  }, [deck]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const currentView: FlashcardViewState = {
      index,
      currentVocabularyId: current?._id,
      flipped,
      deckSeed,
      dueOnly,
    };
    viewStateByFilterRef.current[reviewFilterKey] = currentView;
    try {
      window.localStorage.setItem(
        getFlashcardProgressKey(courseId, lessonId),
        JSON.stringify({
          ...currentView,
          viewsByFilter: viewStateByFilterRef.current,
        }),
      );
    } catch {
      // Local progress is best effort when storage is unavailable or full.
    }
    if (current?._id) onCurrentVocabularyChange?.(current._id);
  }, [
    courseId,
    current?._id,
    deckSeed,
    dueOnly,
    flipped,
    index,
    lessonId,
    onCurrentVocabularyChange,
    reviewFilterKey,
  ]);

  useEffect(() => {
    preloadAudioUrls([current?.audioUrl, nextCard?.audioUrl]);
  }, [current?.audioUrl, nextCard?.audioUrl]);

  useEffect(() => {
    if (!isReviewFilterChanging) {
      return;
    }

    viewStateByFilterRef.current[previousReviewFilterKeyRef.current] = {
      index,
      flipped,
      deckSeed,
      dueOnly,
    };

    const nextState = viewStateByFilterRef.current[reviewFilterKey];
    previousReviewFilterKeyRef.current = reviewFilterKey;

    setIndex(nextState?.index ?? 0);
    setFlipped(nextState?.flipped ?? false);
    setDeckSeed(nextState?.deckSeed ?? 0);
    setDueOnly(nextState?.dueOnly ?? defaultDueOnly);
  }, [
    deckSeed,
    defaultDueOnly,
    dueOnly,
    flipped,
    index,
    isReviewFilterChanging,
    reviewFilterKey,
  ]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const mediaQuery = window.matchMedia(SMALL_SCREEN_QUERY);
    const updateMotionMode = () => {
      setRichMotionEnabled(!prefersReducedMotion() && !mediaQuery.matches);
    };

    updateMotionMode();

    if (typeof mediaQuery.addEventListener === "function") {
      mediaQuery.addEventListener("change", updateMotionMode);
      return () => {
        mediaQuery.removeEventListener("change", updateMotionMode);
      };
    }

    mediaQuery.addListener(updateMotionMode);
    return () => {
      mediaQuery.removeListener(updateMotionMode);
    };
  }, []);

  useEffect(() => {
    const cardButton = cardButtonRef.current;

    if (!cardButton || !richMotionEnabled) {
      return;
    }

    gsap.killTweensOf(cardButton);
    gsap.fromTo(
      cardButton,
      {
        autoAlpha: 0,
        y: 14,
        scale: 0.985,
        rotateX: 10,
      },
      {
        autoAlpha: 1,
        y: 0,
        scale: 1,
        rotateX: 0,
        duration: 0.44,
        ease: "power3.out",
        clearProps: "opacity,visibility,transform",
      },
    );
  }, [current?._id, richMotionEnabled]);

  useEffect(() => {
    const face = cardFaceRef.current;
    if (!face) {
      return;
    }

    const targetRotationY = flipped ? 180 : 0;
    gsap.killTweensOf(face);

    if (!richMotionEnabled) {
      gsap.set(face, {
        rotateY: targetRotationY,
      });
      return;
    }

    gsap.to(face, {
      rotateY: targetRotationY,
      duration: 0.56,
      ease: "power3.inOut",
    });
  }, [flipped, current?._id, richMotionEnabled]);

  useEffect(() => {
    const ratingGroup = ratingButtonsRef.current;

    if (!ratingGroup || !flipped || !richMotionEnabled) {
      return;
    }

    const buttons = Array.from(
      ratingGroup.querySelectorAll<HTMLButtonElement>("button"),
    );

    if (buttons.length === 0) {
      return;
    }

    gsap.killTweensOf(buttons);
    gsap.fromTo(
      buttons,
      {
        autoAlpha: 0,
        y: 8,
        scale: 0.96,
      },
      {
        autoAlpha: 1,
        y: 0,
        scale: 1,
        duration: 0.34,
        stagger: 0.045,
        ease: "power2.out",
        clearProps: "opacity,visibility,transform",
      },
    );
  }, [flipped, current?._id, richMotionEnabled]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    if (!hasMountedCardRef.current) {
      hasMountedCardRef.current = true;
      return;
    }

    if (!window.matchMedia(SMALL_SCREEN_QUERY).matches) {
      return;
    }

    const viewport = cardViewportRef.current;
    if (!viewport) {
      return;
    }

    const bounds = viewport.getBoundingClientRect();
    const topSafeZone = 80;
    const bottomSafeZone = window.innerHeight - 88;
    const isCardViewportVisible =
      bounds.top >= topSafeZone && bounds.top <= bottomSafeZone;

    if (isCardViewportVisible) {
      return;
    }

    smoothScrollToElement(viewport, {
      offsetTop: 88,
      minDurationMs: 220,
      maxDurationMs: 420,
    });
  }, [index]);

  const handleFlipCard = () => {
    if (!current) {
      return;
    }

    setFlipped((value) => !value);
    void playAudioOrTts(current.audioUrl, current.titleZh, { restart: true });

    if (!richMotionEnabled || !cardButtonRef.current) {
      return;
    }

    gsap.fromTo(
      cardButtonRef.current,
      {
        scale: 0.985,
      },
      {
        scale: 1,
        duration: 0.26,
        ease: "power2.out",
      },
    );
  };

  const moveToNextCard = useCallback(() => {
    if (deck.length === 0) {
      return;
    }

    const nextIndex = (index + 1) % deck.length;
    moveToCard(() => nextIndex);
  }, [deck, index, moveToCard]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const handleKeyboard = (event: KeyboardEvent) => {
      if (event.repeat) {
        return;
      }

      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.tagName === "INPUT" ||
          target.tagName === "SELECT" ||
          target.tagName === "TEXTAREA")
      ) {
        return;
      }

      if (event.key === " ") {
        event.preventDefault();
        handleFlipCard();
        return;
      }

      if (event.key === "ArrowRight") {
        event.preventDefault();
        moveToNextCard();
        return;
      }

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        moveToCard(
          (value) =>
            (value - 1 + Math.max(deck.length, 1)) % Math.max(deck.length, 1),
        );
      }
    };

    window.addEventListener("keydown", handleKeyboard);
    return () => {
      window.removeEventListener("keydown", handleKeyboard);
    };
  }, [deck.length, handleFlipCard, moveToNextCard, moveToCard]);

  const applyReview = (difficulty: Difficulty) => {
    if (!current) return;

    const nextReview = {
      ...computeNextReview(reviews[current._id], difficulty),
      lastRating: difficulty,
    } satisfies FlashcardReview;
    setReview(courseId, lessonId, current._id, nextReview);
    onReviewChange?.(current._id, nextReview);

    const staysInCurrentQueue =
      !unratedOnly && (!reviewFilter || reviewFilter === difficulty);
    if (staysInCurrentQueue) {
      moveToNextCard();
    } else if (reviewFilter && index === deck.length - 1 && deck.length > 1) {
      moveToCard(() => 0);
    }
  };

  if (!current) {
    return (
      <div className="rounded-md border border-stone-200 bg-white/90 p-4 text-sm text-stone-600 shadow-sm dark:border-border dark:bg-card/90 dark:text-muted-foreground">
        {unratedOnly
          ? "All cards in this practice have been rated. Choose a rating category to review those words."
          : fixedPracticeDeck && deck.length > 0
            ? `You've reviewed all ${deck.length} cards in this queue.`
            : reviewFilter
              ? `No ${reviewFilter} cards in this practice yet.`
              : "No vocabulary in this lesson yet."}
      </div>
    );
  }

  return (
    <div className="grid min-w-0 gap-3 rounded-md border border-indigo-200/80 bg-linear-to-br from-white via-slate-50 to-indigo-50/60 p-4 shadow-sm sm:p-5 dark:border-indigo-900/70 dark:from-slate-800 dark:via-slate-800/95 dark:to-indigo-950/35">
      {/* Top controls bar - more compact */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/55 dark:text-indigo-100">
            <Sparkles size={12} aria-hidden />
            {index + 1}/{deck.length}
          </span>

          <span className="inline-flex h-7 items-center rounded-md border border-stone-200 bg-white px-2 text-[11px] font-semibold text-stone-600 dark:border-slate-600 dark:bg-slate-900/75 dark:text-slate-200">
            {resolveDirectionLabel(direction)}
          </span>

          <span className="hidden text-[11px] text-muted-foreground sm:inline">
            ←/→ move · Space flip
          </span>
        </div>

        {/* Keep the flashcard actions together across narrow viewports. */}
        <div className="flex w-full min-w-0 flex-wrap items-center justify-start gap-2 sm:w-auto sm:justify-end">
          {onCreatePractice ? (
            <CreatePracticeButton
              onClick={onCreatePractice}
              className="w-full sm:w-auto"
            />
          ) : null}

          {!fixedPracticeDeck ? (
            <label className="inline-flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-stone-700 transition-colors hover:border-sky-300 hover:bg-sky-50 dark:border-slate-600 dark:bg-slate-900/75 dark:text-slate-100 dark:hover:border-blue-400/45 dark:hover:bg-blue-500/15 sm:flex-none">
              <input
                className="accent-sky-600"
                type="checkbox"
                checked={dueOnly}
                onChange={(event) => {
                  setDueOnly(event.target.checked);
                  moveToCard(() => 0);
                }}
              />
              <span className="min-[420px]:hidden">Due</span>
              <span className="hidden min-[420px]:inline">
                Due ({dueCount})
              </span>
            </label>
          ) : null}

          <button
            type="button"
            className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1 rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-stone-700 shadow-sm transition-all duration-200 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800 active:translate-y-0.5 dark:border-slate-600 dark:bg-slate-900/75 dark:text-slate-100 dark:hover:border-blue-400/45 dark:hover:bg-blue-500/15 dark:hover:text-blue-200"
            onClick={() => {
              const nextOrder = shuffle(orderedVocabulary);
              setShuffledVocabulary(nextOrder);
              setDeckSeed((seed) => seed + 1);
              void onDeckOrderChange?.(nextOrder);
              moveToCard(() => 0);
            }}
          >
            <RotateCw size={12} aria-hidden />
            <span className="min-[380px]:hidden">Shuffle</span>
            <span className="hidden min-[380px]:inline">Shuffle</span>
          </button>
        </div>
      </div>

      {/* Progress bar */}
      <div className="h-1 overflow-hidden rounded-md bg-indigo-100 dark:bg-slate-600/80">
        <div
          className="h-full rounded-md bg-linear-to-r from-indigo-500 via-blue-600 to-violet-600 transition-[width] duration-300 ease-out"
          style={{ width: `${deckProgressPercent}%` }}
        />
      </div>

      {/* Card container */}
      <div
        ref={cardViewportRef}
        className="grid min-w-0 gap-2 rounded-md border border-indigo-200/80 bg-indigo-50/45 p-3 dark:border-indigo-900/70 dark:bg-slate-700/60"
      >
        <div className="text-center text-[10px] font-semibold uppercase tracking-[0.14em] text-stone-500 dark:text-muted-foreground">
          Vocabulary card
        </div>
        <div className="flex justify-center">
          <button
            ref={cardButtonRef}
            type="button"
            className="group relative grid min-h-56 w-full max-w-3xl cursor-pointer place-items-center rounded-md border border-indigo-200 bg-linear-to-br from-indigo-100 via-sky-100 to-violet-100 p-4 text-center shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-lg active:translate-y-0.5 perspective-[1400px] sm:min-h-64 sm:p-5 dark:border-indigo-400/40 dark:from-indigo-950/85 dark:via-slate-800 dark:to-violet-950/70 dark:hover:border-indigo-300/60 dark:hover:shadow-[0_16px_32px_rgba(79,70,229,0.22)]"
            onClick={handleFlipCard}
          >
            <span className="absolute right-3 top-3 inline-flex h-7 w-7 items-center justify-center rounded-md border border-indigo-200 bg-white/85 text-indigo-800 transition-colors group-hover:border-indigo-300 group-hover:bg-indigo-100 dark:border-indigo-700 dark:bg-slate-800/85 dark:text-indigo-100 dark:group-hover:border-indigo-500 dark:group-hover:bg-indigo-900/70 dark:group-hover:text-white">
              <Volume2 size={13} aria-hidden />
            </span>

            <div
              ref={cardFaceRef}
              className="relative h-full w-full transform-3d"
            >
              <div className="absolute inset-0 grid place-items-center backface-hidden">
                <div className="grid justify-items-center gap-2 px-1">
                  <div
                    className={[
                      "wrap-break-word font-normal leading-tight tracking-tight text-indigo-950 dark:text-indigo-50",
                      direction === "zh-en"
                        ? "hanzi-text text-5xl sm:text-7xl lg:text-8xl"
                        : direction === "en-zh"
                          ? "text-3xl sm:text-5xl"
                          : "text-2xl sm:text-4xl lowercase",
                    ].join(" ")}
                  >
                    {resolveFrontText(current, direction)}
                  </div>
                  <div className="text-[10px] font-semibold lowercase tracking-[0.14em] text-indigo-700 dark:text-indigo-200">
                    {resolveFrontHint(direction)}
                  </div>
                </div>
              </div>

              <div className="absolute inset-0 grid place-items-center backface-hidden transform-[rotateY(180deg)]">
                <div className="grid justify-items-center gap-2 px-1">
                  <div className="text-lg font-medium text-stone-700 sm:text-xl dark:text-stone-200">
                    {resolveBackPrimaryText(current, direction)}
                  </div>
                  <div className="text-xl font-medium lowercase tracking-[0.08em] text-violet-800 sm:text-2xl dark:text-violet-200">
                    {resolveBackSecondaryText(current, direction)}
                  </div>
                  <span className="inline-flex rounded-md border border-stone-200 bg-white px-3 py-1 text-xs font-semibold text-stone-700 dark:border-border dark:bg-card/80 dark:text-foreground">
                    {current.partsOfSpeech}
                  </span>
                </div>
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* Rating buttons - compact grid */}
      <div
        ref={ratingButtonsRef}
        aria-hidden={!flipped}
        className={`grid grid-cols-2 gap-1.5 transition-opacity duration-200 sm:flex sm:flex-wrap sm:items-center sm:justify-center sm:gap-2 ${flipped ? "opacity-100" : "pointer-events-none opacity-0"}`}
      >
        <button
          type="button"
          className="inline-flex h-8 cursor-pointer items-center justify-center rounded-md border border-stone-300 bg-white px-2.5 text-[11px] font-semibold text-stone-700 shadow-sm transition-all duration-200 hover:border-red-200 hover:bg-red-50 hover:text-red-700 active:translate-y-0.5 sm:w-auto dark:border-red-400/45 dark:bg-red-950/45 dark:text-red-200 dark:hover:border-red-300/60 dark:hover:bg-red-500/18 dark:hover:text-red-100"
          disabled={!flipped}
          onClick={() => applyReview("again")}
        >
          Again
        </button>
        <button
          type="button"
          className="inline-flex h-8 cursor-pointer items-center justify-center rounded-md border border-stone-300 bg-white px-2.5 text-[11px] font-semibold text-stone-700 shadow-sm transition-all duration-200 hover:border-orange-300 hover:bg-orange-50 hover:text-orange-700 active:translate-y-0.5 sm:w-auto dark:border-amber-400/45 dark:bg-amber-950/45 dark:text-amber-200 dark:hover:border-amber-300/60 dark:hover:bg-amber-500/18 dark:hover:text-amber-100"
          disabled={!flipped}
          onClick={() => applyReview("hard")}
        >
          Hard
        </button>
        <button
          type="button"
          className="inline-flex h-8 cursor-pointer items-center justify-center rounded-md border border-amber-300 bg-amber-50 px-2.5 text-[11px] font-semibold text-amber-700 shadow-sm transition-all duration-200 hover:bg-amber-100 active:translate-y-0.5 sm:w-auto dark:border-blue-400/50 dark:bg-blue-950/55 dark:text-blue-200 dark:hover:border-blue-300/65 dark:hover:bg-blue-500/20 dark:hover:text-blue-100"
          disabled={!flipped}
          onClick={() => applyReview("good")}
        >
          Good
        </button>
        <button
          type="button"
          className="inline-flex h-8 cursor-pointer items-center justify-center rounded-md border border-red-700 bg-red-600 px-2.5 text-[11px] font-semibold text-white shadow-sm transition-all duration-200 hover:bg-red-700 active:translate-y-0.5 sm:w-auto dark:border-emerald-400/50 dark:bg-emerald-950/45 dark:text-emerald-200 dark:hover:border-emerald-300/65 dark:hover:bg-emerald-500/18 dark:hover:text-emerald-100"
          disabled={!flipped}
          onClick={() => applyReview("easy")}
        >
          Easy
        </button>
      </div>

      {/* Navigation buttons - compact */}
      <div className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:items-center sm:justify-center sm:gap-2">
        <button
          type="button"
          className="inline-flex h-8 min-w-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-md border border-stone-300 bg-white px-2 text-[10px] font-semibold text-stone-700 shadow-sm transition-all duration-200 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800 active:translate-y-0.5 sm:w-auto sm:px-2.5 sm:text-[11px] dark:border-slate-600 dark:bg-slate-900/75 dark:text-slate-100 dark:hover:border-blue-400/45 dark:hover:bg-blue-500/15 dark:hover:text-blue-200"
          onClick={() => {
            moveToCard((value) => (value - 1 + deck.length) % deck.length);
          }}
        >
          ← Previous
        </button>
        <button
          type="button"
          className="inline-flex h-8 min-w-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-md border border-indigo-300 bg-indigo-50 px-2 text-[10px] font-semibold text-indigo-800 shadow-sm transition-all duration-200 hover:bg-indigo-100 active:translate-y-0.5 sm:w-auto sm:px-2.5 sm:text-[11px] dark:border-indigo-700 dark:bg-indigo-900/55 dark:text-indigo-100 dark:hover:border-indigo-500 dark:hover:bg-indigo-800/70 dark:hover:text-white"
          onClick={handleFlipCard}
        >
          Flip
        </button>
        <button
          type="button"
          className="inline-flex h-8 min-w-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-md border border-stone-300 bg-white px-2 text-[10px] font-semibold text-stone-700 shadow-sm transition-all duration-200 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800 active:translate-y-0.5 sm:w-auto sm:px-2.5 sm:text-[11px] dark:border-slate-600 dark:bg-slate-900/75 dark:text-slate-100 dark:hover:border-blue-400/45 dark:hover:bg-blue-500/15 dark:hover:text-blue-200"
          onClick={() => {
            moveToNextCard();
          }}
        >
          Next →
        </button>
      </div>
    </div>
  );
}
