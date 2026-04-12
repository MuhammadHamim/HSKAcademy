import {
  Suspense,
  lazy,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BookText, LoaderCircle, Volume2, WifiOff, X } from "lucide-react";
import { GenericForm, TextField } from "@repo/forms";
import { useDebouncedValue } from "@repo/hooks";
import {
  preloadDictionarySearch,
  useDictionarySearchQuery,
} from "@repo/queries";
import type { IDictionarySearchItem } from "@repo/types";
import { useWatch } from "react-hook-form";
import { z } from "zod";
import { ScrollArea } from "@/components/ui/scroll-area";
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
} from "./dictionary-modal-events";

const HanziStrokeOrderList = lazy(async () => {
  const module = await import("./HanziStrokeOrderList");
  return { default: module.HanziStrokeOrderList };
});

const RESULT_LIMIT = 12;

const dictionarySearchFormSchema = z.object({
  query: z.string().max(80),
});

type DictionarySearchFormValues = z.infer<typeof dictionarySearchFormSchema>;

const DICTIONARY_FORM_INITIAL_VALUES: DictionarySearchFormValues = {
  query: "",
};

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
  const searchStartedAtRef = useRef<number | null>(null);
  const lastRecordedDataUpdatedAtRef = useRef(0);
  const [open, setOpen] = useState(false);
  const [formValues, setFormValues] = useState<DictionarySearchFormValues>(
    DICTIONARY_FORM_INITIAL_VALUES,
  );
  const [activeIndex, setActiveIndex] = useState(-1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isPreparingDictionary, setIsPreparingDictionary] = useState(false);
  const hasPreparedDictionary = useRef(false);
  const [metricsSummary, setMetricsSummary] =
    useState<DictionaryMetricsSummary>(() =>
      getDictionarySearchMetricsSummary(),
    );
  const [offline, setOffline] = useState(
    typeof navigator !== "undefined" ? !navigator.onLine : false,
  );

  const debouncedQuery = useDebouncedValue(formValues.query, 300);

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

  const statusLabel = searchQuery.isError
    ? "Search unavailable"
    : isPreparingDictionary && debouncedQuery.trim().length === 0
      ? "Preparing dictionary"
      : !searchQuery.data
        ? "Awaiting input"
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

  useEffect(() => {
    const hasSearchText = debouncedQuery.trim().length > 0;
    if (!hasSearchText) {
      searchStartedAtRef.current = null;
      return;
    }

    if (searchStartedAtRef.current == null) {
      searchStartedAtRef.current = Date.now();
    }
  }, [debouncedQuery]);

  useEffect(() => {
    const hasSearchText = debouncedQuery.trim().length > 0;
    if (!hasSearchText || !searchQuery.data) {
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
  }, [debouncedQuery, searchQuery.data, searchQuery.dataUpdatedAt]);

  useEffect(() => {
    if (
      !open ||
      typeof window === "undefined" ||
      typeof document === "undefined"
    ) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    window.addEventListener("keydown", closeOnEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  useEffect(() => {
    if (!open || hasPreparedDictionary.current) {
      return;
    }

    let cancelled = false;
    setIsPreparingDictionary(true);

    void preloadDictionarySearch(queryClient)
      .catch(() => {
        // Search still works through on-demand fallback if preload fails.
      })
      .finally(() => {
        if (cancelled) {
          return;
        }

        hasPreparedDictionary.current = true;
        setIsPreparingDictionary(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, queryClient]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    if (consumeDictionaryModalOpenRequest()) {
      setOpen(true);
    }

    const handleOpenRequest = () => {
      consumeDictionaryModalOpenRequest();
      setOpen(true);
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

  const isLoading = searchQuery.isFetching && debouncedQuery.trim().length > 0;
  const shouldShowLoadingSkeleton = isLoading && items.length === 0;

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
      setOpen(false);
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
              setOpen(true);
            }}
            aria-label="Open Chinese dictionary"
            title="Open Chinese dictionary"
            aria-haspopup="dialog"
            aria-expanded={open}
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

      {open ? (
        <div className="fixed inset-0 z-[120] flex items-end justify-center p-2 sm:items-center sm:p-5">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => {
              setOpen(false);
            }}
            aria-hidden
          />

          <section
            id="dictionary-search-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Chinese dictionary search"
            className="relative z-10 grid h-[min(100dvh-1rem,56rem)] w-full max-w-5xl grid-rows-[auto_auto_auto_minmax(0,1fr)_auto] gap-3 overflow-hidden rounded-md border border-stone-200 bg-white p-3 shadow-2xl sm:h-[min(92dvh,46rem)] sm:p-5"
          >
            <header className="flex items-start justify-between gap-2 border-b border-stone-200 pb-2 sm:pb-3">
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
                  setOpen(false);
                }}
                aria-label="Close dictionary modal"
              >
                <X size={14} aria-hidden />
              </button>
            </header>

            <GenericForm<DictionarySearchFormValues>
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

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-500">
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

            <main className="min-h-0">
              {debouncedQuery.trim().length === 0 ? (
                <div className="rounded-md border border-dashed border-stone-300 bg-stone-50 px-3 py-3 text-sm text-stone-600">
                  {isPreparingDictionary ? (
                    <span className="inline-flex items-center gap-2 text-stone-700">
                      <LoaderCircle
                        size={14}
                        className="animate-spin"
                        aria-hidden
                      />
                      Preparing dictionary in the background...
                    </span>
                  ) : (
                    "Start typing to get autocomplete suggestions. Use arrow keys and Enter to navigate with keyboard."
                  )}
                  <p className="mt-1 text-xs text-stone-500">
                    Preloading runs before your first query to reduce cold-start
                    wait time.
                  </p>
                </div>
              ) : null}

              {debouncedQuery.trim().length > 0 &&
              items.length === 0 &&
              !isLoading &&
              !searchQuery.isError ? (
                <div className="rounded-md border border-dashed border-stone-300 bg-stone-50 px-3 py-3 text-sm text-stone-600">
                  No dictionary entries matched your search.
                </div>
              ) : null}

              {debouncedQuery.trim().length > 0 && searchQuery.isError ? (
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

            {isLoading && items.length > 0 ? (
              <div className="inline-flex items-center gap-2 text-xs text-stone-500">
                <LoaderCircle size={14} className="animate-spin" aria-hidden />
                Searching dictionary...
              </div>
            ) : null}
          </section>
        </div>
      ) : null}
    </>
  );
}
