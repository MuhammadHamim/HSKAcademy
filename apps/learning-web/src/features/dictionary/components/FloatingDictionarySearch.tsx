import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { gsap } from "gsap";
import { BookText, Volume2, WifiOff, X } from "lucide-react";
import { GenericForm, TextField, type GenericFormRef } from "@repo/forms";
import { useDebouncedValue } from "@repo/hooks";
import {
  preloadDictionaryDataset,
  preloadDictionarySearch,
  useDictionarySearchQuery,
} from "@repo/queries";
import type { IDictionarySearchItem } from "@repo/types";
import { useWatch } from "react-hook-form";
import { z } from "zod";
import { ScrollArea } from "@/components/ui/scroll-area";
import { prefersReducedMotion } from "@/lib/motion";
import { toLowercasePinyin } from "@/lib/pinyin";
import { DictionaryResultCard } from "./DictionaryResultCard";
import { formatMatchType, formatPinyinWithTone } from "./dictionary-utils";
import {
  getDictionarySearchMetricsSummary,
  recordDictionarySearchMetric,
  type DictionaryMetricsSummary,
} from "./dictionary-search-metrics";
import {
  consumeDictionaryModalOpenRequest,
  DICTIONARY_MODAL_OPEN_EVENT,
  type DictionaryModalOpenRequest,
} from "./dictionary-modal-events";

const HanziStrokeOrderList = lazy(async () => {
  const module = await import("./HanziStrokeOrderList");
  return { default: module.HanziStrokeOrderList };
});

const RESULT_LIMIT = 12;
const DICTIONARY_CHINESE_CHAR_PATTERN = /[\u3400-\u9fff]/;
const DICTIONARY_FULL_DATASET_IDLE_TIMEOUT_MS = 20_000;
const DICTIONARY_FULL_DATASET_FALLBACK_DELAY_MS = 3_500;

const dictionarySearchFormSchema = z.object({
  query: z.string().max(80),
});

type DictionarySearchFormValues = z.infer<typeof dictionarySearchFormSchema>;

const DICTIONARY_FORM_INITIAL_VALUES: DictionarySearchFormValues = {
  query: "",
};

function normalizeRequestedDictionaryQuery(query: string | undefined): string {
  if (typeof query !== "string") {
    return "";
  }

  return query.trim();
}

function hasSufficientDictionaryInput(query: string): boolean {
  const trimmed = query.trim();

  if (trimmed.length === 0) {
    return false;
  }

  if (DICTIONARY_CHINESE_CHAR_PATTERN.test(trimmed)) {
    return true;
  }

  return trimmed.replace(/\s+/g, "").length >= 2;
}

function speakChinese(text: string): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return;
  }

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "zh-CN";
  utterance.rate = 0.9;

  const voices = window.speechSynthesis.getVoices();
  const preferredVoice = voices.find((voice) =>
    voice.lang.toLowerCase().startsWith("zh"),
  );

  if (preferredVoice) {
    utterance.voice = preferredVoice;
  }

  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}

function DictionarySearchFormSync({
  onValuesChange,
}: {
  onValuesChange: (values: DictionarySearchFormValues) => void;
}) {
  const query = useWatch<DictionarySearchFormValues>({ name: "query" }) ?? "";

  useEffect(() => {
    onValuesChange({ query });
  }, [onValuesChange, query]);

  return null;
}

function DictionaryDetailPanel({
  item,
  onPronounce,
}: {
  item: IDictionarySearchItem;
  onPronounce: (text: string) => void;
}) {
  const pinyinWithTone = formatPinyinWithTone(item.pinyinNumbered);
  const displayPinyin = toLowercasePinyin(
    pinyinWithTone || item.pinyinNumbered,
  );
  const numberedPinyin = toLowercasePinyin(item.pinyinNumbered);

  return (
    <article className="grid gap-3 p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-3xl font-black leading-none text-red-700">
            {item.simplified}
          </p>
          {item.traditional !== item.simplified ? (
            <p className="mt-1 text-sm font-semibold text-stone-600">
              {item.traditional}
            </p>
          ) : null}
        </div>

        <button
          type="button"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-stone-200 bg-white text-stone-700 transition hover:border-red-200 hover:text-red-700"
          onClick={() => {
            onPronounce(item.simplified);
          }}
          aria-label={`Pronounce ${item.simplified}`}
        >
          <Volume2 size={15} aria-hidden />
        </button>
      </div>

      <div className="grid gap-1">
        <p className="text-sm font-semibold tracking-[0.04em] text-amber-700">
          {displayPinyin}
        </p>
        <p className="text-xs text-stone-500">{numberedPinyin}</p>
      </div>

      <div className="grid gap-1 text-sm text-stone-700">
        {item.englishDefinitions.slice(0, 8).map((definition) => (
          <p key={`${item.id}:${definition}`}>{definition}</p>
        ))}
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-stone-500">
        <span className="rounded-md border border-stone-200 bg-white px-2 py-1">
          Score {Math.round(item.score)}
        </span>
        <span className="rounded-md border border-stone-200 bg-white px-2 py-1">
          {formatMatchType(item.matchType)}
        </span>
        <span className="rounded-md border border-stone-200 bg-white px-2 py-1">
          {item.hskLevel != null ? `HSK ${item.hskLevel}` : "HSK Unmapped"}
        </span>
      </div>

      <Suspense
        fallback={
          <section className="grid gap-2 rounded-md border border-stone-200 bg-white p-3">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-stone-500">
              Stroke Order
            </p>
            <div className="skeleton-block h-32 w-full rounded-md" />
          </section>
        }
      >
        <HanziStrokeOrderList
          word={item.simplified}
          pinyinNumbered={item.pinyinNumbered}
        />
      </Suspense>
    </article>
  );
}

function DictionaryLoadingSkeleton() {
  return (
    <div className="grid h-full min-h-0 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] gap-3 md:grid-cols-[1.08fr_1fr] md:grid-rows-1">
      <section className="min-h-0 rounded-md border border-stone-200 bg-stone-50 p-2">
        <div className="grid gap-2">
          {Array.from({ length: 5 }).map((_, index) => (
            <article
              key={`dictionary-skeleton-item-${index}`}
              className="grid gap-2 rounded-md border border-stone-200 bg-white p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="skeleton-block h-7 w-full max-w-20 rounded-md" />
                <div className="skeleton-block h-7 w-7 rounded-md" />
              </div>
              <div className="skeleton-block h-4 w-full max-w-44 rounded-md" />
              <div className="skeleton-block h-3 w-full max-w-32 rounded-md" />
            </article>
          ))}
        </div>
      </section>

      <section className="hidden min-h-0 rounded-md border border-stone-200 bg-stone-50 p-3 md:grid md:content-start md:gap-2">
        <div className="skeleton-block h-8 w-full max-w-28 rounded-md" />
        <div className="skeleton-block h-4 w-full max-w-40 rounded-md" />
        <div className="skeleton-block h-4 w-full max-w-56 rounded-md" />
        <div className="skeleton-block h-4 w-full max-w-48 rounded-md" />
        <div className="skeleton-block h-4 w-full max-w-60 rounded-md" />
        <div className="mt-2 grid grid-cols-2 gap-2">
          <div className="skeleton-block h-7 rounded-md" />
          <div className="skeleton-block h-7 rounded-md" />
          <div className="skeleton-block h-7 rounded-md" />
          <div className="skeleton-block h-7 rounded-md" />
        </div>
      </section>
    </div>
  );
}

type FloatingDictionarySearchProps = {
  hideTriggerButton?: boolean;
};

export function FloatingDictionarySearch({
  hideTriggerButton = false,
}: FloatingDictionarySearchProps) {
  const queryClient = useQueryClient();
  const modalBackdropRef = useRef<HTMLDivElement | null>(null);
  const modalPanelRef = useRef<HTMLElement | null>(null);
  const modalTimelineRef = useRef<gsap.core.Timeline | null>(null);
  const isClosingRef = useRef(false);
  const formRef = useRef<GenericFormRef<DictionarySearchFormValues> | null>(
    null,
  );
  const pendingQueryRef = useRef<string | null>(null);
  const searchStartedAtRef = useRef<number | null>(null);
  const lastRecordedDataUpdatedAtRef = useRef(0);
  const [open, setOpen] = useState(false);
  const [isModalMounted, setIsModalMounted] = useState(false);
  const [formValues, setFormValues] = useState<DictionarySearchFormValues>(
    DICTIONARY_FORM_INITIAL_VALUES,
  );
  const [activeIndex, setActiveIndex] = useState(-1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const hasPreparedDictionary = useRef(false);
  const hasScheduledFullDatasetPreload = useRef(false);
  const [metricsSummary, setMetricsSummary] =
    useState<DictionaryMetricsSummary>(() =>
      getDictionarySearchMetricsSummary(),
    );
  const [offline, setOffline] = useState(
    typeof navigator !== "undefined" ? !navigator.onLine : false,
  );

  const debouncedQuery = useDebouncedValue(formValues.query, 280);

  const searchQuery = useDictionarySearchQuery({
    query: debouncedQuery,
    limit: RESULT_LIMIT,
  });

  const items = searchQuery.data?.items ?? [];

  const selectedItem = useMemo(() => {
    const byId = items.find((item) => item.id === selectedId);
    if (byId) {
      return byId;
    }
    if (activeIndex >= 0) {
      return items[activeIndex] ?? null;
    }
    return items[0] ?? null;
  }, [activeIndex, items, selectedId]);

  const hasSearchText = debouncedQuery.trim().length > 0;
  const hasSufficientSearchInput = hasSufficientDictionaryInput(debouncedQuery);
  const statusLabel = searchQuery.isError
    ? "Search unavailable"
    : !hasSearchText
      ? "Ready"
      : !hasSufficientSearchInput
        ? "Type more"
        : !searchQuery.data
        ? "Searching"
        : searchQuery.data.source === "offline-cache"
          ? "Offline cache"
          : searchQuery.data.source === "redis-cache"
            ? "Redis cache"
            : searchQuery.data.source === "memory-cache"
              ? "Memory cache"
              : "Live results";

  const errorMessage = !searchQuery.error
    ? null
    : searchQuery.error instanceof Error && searchQuery.error.message
      ? searchQuery.error.message
      : "Unable to fetch dictionary results right now.";

  const mountAndOpenModal = useCallback(() => {
    setIsModalMounted(true);
    setOpen(true);
  }, []);

  const handleCloseDictionary = useCallback(() => {
    if (isClosingRef.current) {
      return;
    }

    const backdrop = modalBackdropRef.current;
    const panel = modalPanelRef.current;

    if (
      !isModalMounted ||
      prefersReducedMotion() ||
      !backdrop ||
      !panel ||
      typeof window === "undefined"
    ) {
      setOpen(false);
      setIsModalMounted(false);
      return;
    }

    isClosingRef.current = true;
    modalTimelineRef.current?.kill();

    const closeTargets = [backdrop, panel];
    gsap.killTweensOf(closeTargets);

    const closeTimeline = gsap.timeline({
      defaults: {
        ease: "power3.in",
      },
      onComplete: () => {
        isClosingRef.current = false;
        modalTimelineRef.current = null;
        // Do not clear styles before unmount, otherwise the panel can flash visible for a frame.
        setOpen(false);
        setIsModalMounted(false);
      },
    });

    modalTimelineRef.current = closeTimeline;

    closeTimeline.to(
      panel,
      {
        autoAlpha: 0,
        y: 22,
        scale: 0.9,
        rotateX: -8,
        filter: "blur(10px)",
        duration: 0.18,
      },
      0,
    );

    closeTimeline.to(
      backdrop,
      {
        autoAlpha: 0,
        backgroundColor: "rgba(2, 8, 23, 0)",
        duration: 0.16,
      },
      0.02,
    );
  }, [isModalMounted]);

  const applyDictionaryOpenRequest = (
    request: DictionaryModalOpenRequest | null,
  ) => {
    const nextQuery = normalizeRequestedDictionaryQuery(request?.query);

    if (isClosingRef.current) {
      isClosingRef.current = false;
      modalTimelineRef.current?.kill();
      modalTimelineRef.current = null;
    }

    mountAndOpenModal();

    if (!nextQuery) {
      return;
    }

    pendingQueryRef.current = nextQuery;
    setFormValues({ query: nextQuery });
    setActiveIndex(-1);
    setSelectedId(null);

    if (formRef.current) {
      formRef.current.reset({ query: nextQuery });
      pendingQueryRef.current = null;
    }
  };

  useEffect(() => {
    if (!hasSufficientSearchInput) {
      searchStartedAtRef.current = null;
      return;
    }

    if (searchStartedAtRef.current == null) {
      searchStartedAtRef.current = Date.now();
    }
  }, [hasSufficientSearchInput]);

  useEffect(() => {
    if (!hasSufficientSearchInput || !searchQuery.data) {
      return;
    }

    const dataUpdatedAt = searchQuery.dataUpdatedAt;
    if (
      !Number.isFinite(dataUpdatedAt) ||
      dataUpdatedAt <= 0 ||
      dataUpdatedAt === lastRecordedDataUpdatedAtRef.current
    ) {
      return;
    }

    lastRecordedDataUpdatedAtRef.current = dataUpdatedAt;

    const startedAt = searchStartedAtRef.current;
    const firstResultLatencyMs =
      startedAt == null ? undefined : Math.max(0, Date.now() - startedAt);
    searchStartedAtRef.current = null;

    const summary = recordDictionarySearchMetric({
      source: searchQuery.data.source,
      firstResultLatencyMs,
    });

    setMetricsSummary(summary);
  }, [hasSufficientSearchInput, searchQuery.data, searchQuery.dataUpdatedAt]);

  useEffect(() => {
    if (
      !isModalMounted ||
      typeof window === "undefined" ||
      typeof document === "undefined"
    ) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        handleCloseDictionary();
      }
    };

    window.addEventListener("keydown", closeOnEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [handleCloseDictionary, isModalMounted]);

  useEffect(() => {
    if (!isModalMounted || hasPreparedDictionary.current) {
      return;
    }

    let cancelled = false;

    void Promise.allSettled([
      preloadDictionarySearch(queryClient),
      preloadDictionaryDataset({ hskOnly: true }),
    ]).finally(() => {
      if (cancelled) {
        return;
      }

      hasPreparedDictionary.current = true;
    });

    return () => {
      cancelled = true;
    };
  }, [isModalMounted, queryClient]);

  useEffect(() => {
    if (!isModalMounted || hasScheduledFullDatasetPreload.current) {
      return;
    }

    hasScheduledFullDatasetPreload.current = true;

    let cancelled = false;

    const runFullDatasetPreload = () => {
      if (cancelled) {
        return;
      }

      void preloadDictionaryDataset({ hskOnly: false }).catch(() => {
        // Keep dictionary responsive with hsk-only/on-demand search when full preload fails.
      });
    };

    const idleWindow = window as Window & {
      requestIdleCallback?: (
        callback: () => void,
        options?: { timeout: number },
      ) => number;
      cancelIdleCallback?: (handle: number) => void;
    };

    if (typeof idleWindow.requestIdleCallback === "function") {
      const idleHandle = idleWindow.requestIdleCallback(
        () => {
          runFullDatasetPreload();
        },
        { timeout: DICTIONARY_FULL_DATASET_IDLE_TIMEOUT_MS },
      );

      return () => {
        cancelled = true;
        if (typeof idleWindow.cancelIdleCallback === "function") {
          idleWindow.cancelIdleCallback(idleHandle);
        }
      };
    }

    const timeoutHandle = window.setTimeout(
      runFullDatasetPreload,
      DICTIONARY_FULL_DATASET_FALLBACK_DELAY_MS,
    );

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutHandle);
    };
  }, [isModalMounted]);

  useEffect(() => {
    if (
      !isModalMounted ||
      pendingQueryRef.current == null ||
      !formRef.current
    ) {
      return;
    }

    formRef.current.reset({ query: pendingQueryRef.current });
    pendingQueryRef.current = null;
  }, [isModalMounted]);

  useLayoutEffect(() => {
    if (!open || !isModalMounted) {
      return;
    }

    const backdrop = modalBackdropRef.current;
    const panel = modalPanelRef.current;

    if (!backdrop || !panel) {
      return;
    }

    const motionItems = Array.from(
      panel.querySelectorAll<HTMLElement>("[data-dictionary-motion-item]"),
    );

    const animationTargets = [backdrop, panel, ...motionItems];

    modalTimelineRef.current?.kill();
    gsap.killTweensOf(animationTargets);

    if (prefersReducedMotion()) {
      gsap.set(animationTargets, {
        clearProps: "opacity,visibility,transform,filter,backgroundColor",
      });
      return;
    }

    gsap.set(panel, {
      transformPerspective: 1200,
      transformOrigin: "50% 55%",
    });

    const timeline = gsap.timeline();
    modalTimelineRef.current = timeline;

    timeline.fromTo(
      backdrop,
      {
        autoAlpha: 0,
        backgroundColor: "rgba(2, 8, 23, 0)",
      },
      {
        autoAlpha: 1,
        backgroundColor: "rgba(2, 8, 23, 0.42)",
        duration: 0.24,
        ease: "power2.out",
      },
      0,
    );

    timeline.fromTo(
      panel,
      {
        autoAlpha: 0,
        y: 36,
        scale: 0.82,
        rotateX: -10,
        filter: "blur(12px)",
      },
      {
        autoAlpha: 1,
        y: 0,
        scale: 1.028,
        rotateX: 0,
        filter: "blur(0px)",
        duration: 0.4,
        ease: "power3.out",
      },
      0.02,
    );

    timeline.to(
      panel,
      {
        scale: 1,
        duration: 0.2,
        ease: "power2.out",
      },
      ">-0.02",
    );

    if (motionItems.length > 0) {
      timeline.fromTo(
        motionItems,
        {
          autoAlpha: 0,
          y: 14,
        },
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.28,
          stagger: 0.045,
          ease: "power2.out",
          clearProps: "opacity,visibility,transform",
        },
        0.2,
      );
    }

    timeline.eventCallback("onComplete", () => {
      gsap.set([backdrop, panel], {
        clearProps: "opacity,visibility,transform,filter,backgroundColor",
      });
    });

    return () => {
      timeline.kill();
      if (modalTimelineRef.current === timeline) {
        modalTimelineRef.current = null;
      }
      gsap.killTweensOf(animationTargets);
    };
  }, [isModalMounted, open]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const initialRequest = consumeDictionaryModalOpenRequest();
    if (initialRequest) {
      applyDictionaryOpenRequest(initialRequest);
    }

    const handleOpenRequest = (event: Event) => {
      const eventRequest = (event as CustomEvent<DictionaryModalOpenRequest>)
        .detail;
      const queuedRequest = consumeDictionaryModalOpenRequest();
      applyDictionaryOpenRequest(queuedRequest ?? eventRequest ?? {});
    };

    window.addEventListener(DICTIONARY_MODAL_OPEN_EVENT, handleOpenRequest);

    return () => {
      window.removeEventListener(
        DICTIONARY_MODAL_OPEN_EVENT,
        handleOpenRequest,
      );
    };
  }, []);

  useEffect(() => {
    if (items.length === 0) {
      setActiveIndex(-1);
      setSelectedId(null);
      return;
    }

    setActiveIndex((current) => {
      if (current >= 0 && current < items.length) {
        return current;
      }
      return 0;
    });

    setSelectedId((current) => {
      if (current && items.some((item) => item.id === current)) {
        return current;
      }

      return items[0]?.id ?? null;
    });
  }, [items]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const handleOnline = () => {
      setOffline(false);
    };

    const handleOffline = () => {
      setOffline(true);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const isLoading = searchQuery.isFetching && hasSufficientSearchInput;
  const shouldShowLoadingSkeleton = false;

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((current) =>
        items.length === 0 ? -1 : Math.min(current + 1, items.length - 1),
      );
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((current) => Math.max(current - 1, 0));
      return;
    }

    if (event.key === "Enter") {
      const focusedItem = items[activeIndex] ?? items[0];
      if (!focusedItem) {
        return;
      }

      event.preventDefault();
      setSelectedId(focusedItem.id);
      speakChinese(focusedItem.simplified);
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      handleCloseDictionary();
    }
  };

  return (
    <>
      {!hideTriggerButton ? (
        <div className="fixed bottom-22 right-3 z-40 lg:bottom-6 lg:right-6">
          <button
            type="button"
            className="group relative inline-flex h-12 w-12 items-center justify-center rounded-md border border-orange-300/80 bg-linear-to-br from-amber-300 via-orange-400 to-red-500 text-white shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:scale-105"
            onClick={() => {
              mountAndOpenModal();
            }}
            aria-label="Open Chinese dictionary"
            title="Open Chinese dictionary"
            aria-haspopup="dialog"
            aria-expanded={isModalMounted}
            aria-controls="dictionary-search-modal"
          >
            <span
              className="pointer-events-none absolute -inset-1 rounded-md bg-linear-to-br from-amber-200 via-orange-300 to-red-400 opacity-65 blur-sm transition-opacity duration-200 group-hover:opacity-95"
              aria-hidden
            />
            <span
              className="pointer-events-none absolute -inset-1 rounded-md border border-amber-300/80 animate-pulse"
              aria-hidden
            />
            <BookText
              size={18}
              className="relative drop-shadow-xs"
              aria-hidden
            />
          </button>
        </div>
      ) : null}

      {isModalMounted ? (
        <div className="fixed inset-0 z-120 flex items-end justify-center p-2 sm:items-center sm:p-5">
          <div
            ref={modalBackdropRef}
            className="absolute inset-0 bg-black/40"
            onClick={() => {
              handleCloseDictionary();
            }}
            aria-hidden
          />

          <section
            ref={modalPanelRef}
            id="dictionary-search-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Chinese dictionary search"
            className="relative z-10 grid h-[min(100dvh-1rem,56rem)] w-full max-w-5xl grid-rows-[auto_auto_auto_minmax(0,1fr)_auto] gap-3 overflow-hidden rounded-md border border-stone-200 bg-white p-3 shadow-2xl sm:h-[min(92dvh,46rem)] sm:p-5"
          >
            <header
              className="flex items-start justify-between gap-2 border-b border-stone-200 pb-2 sm:pb-3"
              data-dictionary-motion-item
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-stone-900 sm:text-lg">
                  Chinese Dictionary
                </p>
                <p className="text-[11px] leading-tight text-stone-500 sm:text-sm">
                  Search by Hanzi, pinyin (tone and tone-free), initials, and
                  English definitions.
                </p>
              </div>

              <button
                type="button"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-stone-200 bg-white text-stone-600 transition hover:border-red-200 hover:text-red-700"
                onClick={() => {
                  handleCloseDictionary();
                }}
                aria-label="Close dictionary modal"
              >
                <X size={14} aria-hidden />
              </button>
            </header>

            <div data-dictionary-motion-item>
              <GenericForm<DictionarySearchFormValues>
                ref={formRef}
                schema={dictionarySearchFormSchema}
                initialValues={DICTIONARY_FORM_INITIAL_VALUES}
                onSubmit={() => undefined}
                className="grid gap-2"
              >
                <DictionarySearchFormSync onValuesChange={setFormValues} />

                <TextField<DictionarySearchFormValues>
                  name="query"
                  label="Search"
                  placeholder="Type 你好, nǐ hǎo, ni hao, nh, or hello"
                  autoFocus
                  onKeyDown={handleInputKeyDown}
                  inputClass="h-10"
                />
              </GenericForm>
            </div>

            <div
              className="flex flex-wrap items-center gap-2 text-[11px] text-stone-500"
              data-dictionary-motion-item
            >
              <span className="rounded-md border border-stone-200 bg-stone-50 px-2 py-1">
                {statusLabel}
              </span>
              <span className="rounded-md border border-stone-200 bg-stone-50 px-2 py-1">
                {searchQuery.data?.durationMs ?? 0} ms
              </span>
              <span className="rounded-md border border-stone-200 bg-stone-50 px-2 py-1">
                P95 {metricsSummary.p95Ms} ms
              </span>
              <span className="rounded-md border border-stone-200 bg-stone-50 px-2 py-1">
                &lt;200ms {metricsSummary.under200Rate}%
              </span>
              {offline ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-amber-700">
                  <WifiOff size={12} aria-hidden />
                  Offline
                </span>
              ) : null}
            </div>

            <main className="min-h-0" data-dictionary-motion-item>
              {debouncedQuery.trim().length === 0 ? (
                <div className="rounded-md border border-dashed border-stone-300 bg-stone-50 px-3 py-3 text-sm text-stone-600">
                  Start typing to get autocomplete suggestions. Use arrow keys and Enter to navigate with keyboard.
                  <p className="mt-1 text-xs text-stone-500">
                    Dictionary preloads automatically after app launch for realtime results.
                  </p>
                </div>
              ) : null}

              {hasSearchText && !hasSufficientSearchInput ? (
                <div className="rounded-md border border-dashed border-stone-300 bg-stone-50 px-3 py-3 text-sm text-stone-600">
                  Type at least 2 letters for pinyin/English search. Single Hanzi search is supported.
                </div>
              ) : null}

              {hasSufficientSearchInput &&
              items.length === 0 &&
              !isLoading &&
              !searchQuery.isError ? (
                <div className="rounded-md border border-dashed border-stone-300 bg-stone-50 px-3 py-3 text-sm text-stone-600">
                  No dictionary entries matched your search.
                </div>
              ) : null}

              {hasSufficientSearchInput && searchQuery.isError ? (
                <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-3 text-sm text-amber-800">
                  {errorMessage ??
                    "Live dictionary search failed. If you are in local dev, start the backend API and retry."}
                </div>
              ) : null}

              {shouldShowLoadingSkeleton ? <DictionaryLoadingSkeleton /> : null}

              {items.length > 0 && !shouldShowLoadingSkeleton ? (
                <div className="grid h-full min-h-0 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] gap-3 md:grid-cols-[1.08fr_1fr] md:grid-rows-1">
                  <section className="min-h-0 rounded-md border border-stone-200 bg-stone-50">
                    <ScrollArea className="h-full">
                      <ul
                        className="grid gap-2 p-2 pr-3"
                        role="listbox"
                        aria-label="Dictionary autocomplete results"
                      >
                        {items.map((item, index) => (
                          <DictionaryResultCard
                            key={item.id}
                            item={item}
                            active={index === activeIndex}
                            selected={item.id === selectedItem?.id}
                            onHover={() => {
                              setActiveIndex(index);
                            }}
                            onSelect={() => {
                              setSelectedId(item.id);
                            }}
                            onPronounce={() => {
                              speakChinese(item.simplified);
                            }}
                          />
                        ))}
                      </ul>
                    </ScrollArea>
                  </section>

                  {selectedItem ? (
                    <section className="min-h-0 rounded-md border border-stone-200 bg-stone-50">
                      <ScrollArea className="h-full">
                        <DictionaryDetailPanel
                          item={selectedItem}
                          onPronounce={speakChinese}
                        />
                      </ScrollArea>
                    </section>
                  ) : null}
                </div>
              ) : null}
            </main>
          </section>
        </div>
      ) : null}
    </>
  );
}
