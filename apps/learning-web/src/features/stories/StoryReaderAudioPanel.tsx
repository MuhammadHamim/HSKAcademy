import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Pause, Play, X } from "lucide-react";
import { gsap } from "gsap";
import {
  lookupCourseVocabulary,
  type CourseVocabulary,
} from "@/features/my-words/my-words.service";
import type { IStoryChapter } from "./types";

type Props = {
  chapter: IStoryChapter;
  chapters: IStoryChapter[];
  playing: boolean;
  currentTime: number;
  duration: number;
  hasAudio: boolean;
  playbackRate: number;
  onToggle: () => void;
  onSeek: (value: number) => void;
  onRateChange: (value: number) => void;
  onNavigate: (chapter: IStoryChapter) => void;
  onClose: () => void;
};

export function StoryReaderAudioPanel({
  chapter,
  chapters,
  playing,
  currentTime,
  duration,
  hasAudio,
  playbackRate,
  onToggle,
  onSeek,
  onRateChange,
  onNavigate,
  onClose,
}: Props) {
  const panelRef = useRef<HTMLElement>(null);
  const detailsRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [tab, setTab] = useState<"chapters" | "focused">("chapters");
  const [focusedEntries, setFocusedEntries] = useState<
    Array<{ word: string; vocabulary: CourseVocabulary }>
  >([]);
  const [focusedLoading, setFocusedLoading] = useState(false);
  const [focusedError, setFocusedError] = useState("");
  const orderedChapters = [...chapters].sort(
    (left, right) => left.chapterNumber - right.chapterNumber,
  );
  const currentIndex = orderedChapters.findIndex(
    (item) => item._id === chapter._id,
  );
  const previous = currentIndex > 0 ? orderedChapters[currentIndex - 1] : null;
  const next =
    currentIndex >= 0 && currentIndex < orderedChapters.length - 1
      ? orderedChapters[currentIndex + 1]
      : null;
  const hasFocusedWords = chapter.focusedWords !== undefined;

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const media = gsap.matchMedia();
    media.add(
      { reduceMotion: "(prefers-reduced-motion: reduce)" },
      ({ conditions }) => {
        gsap.fromTo(
          panel,
          { y: conditions?.reduceMotion ? 0 : 18, scale: conditions?.reduceMotion ? 1 : 0.96, autoAlpha: 0 },
          {
            y: 0,
            scale: 1,
            autoAlpha: 1,
            duration: conditions?.reduceMotion ? 0 : 0.42,
            ease: "back.out(1.2)",
          },
        );
      },
    );
    return () => media.revert();
  }, []);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    const details = detailsRef.current;
    if (!panel || !details) return;

    const media = gsap.matchMedia();
    media.add(
      { reduceMotion: "(prefers-reduced-motion: reduce)" },
      ({ conditions }) => {
        const reducedMotion = Boolean(conditions?.reduceMotion);
        const duration = reducedMotion ? 0 : 0.38;
        const targetHeight = expanded
          ? Math.min(
              panel.querySelector<HTMLElement>("[data-audio-shell]")!
                .offsetHeight + details.scrollHeight,
              window.innerHeight - 32,
            )
          : 64;

        gsap
          .timeline({
            defaults: { overwrite: "auto" },
          })
          .to(
            panel,
            {
              height: targetHeight,
              duration,
              ease: expanded ? "back.out(1.08)" : "power2.inOut",
            },
            0,
          )
          .to(
            details,
            {
              autoAlpha: expanded ? 1 : 0,
              y: expanded ? 0 : -4,
              duration: reducedMotion ? 0 : 0.18,
              ease: "power2.out",
            },
            expanded ? "<0.06" : 0,
          );
      },
    );
    return () => media.revert();
  }, [expanded]);

  useEffect(() => {
    if (!expanded || tab !== "focused" || !chapter.focusedWords?.length) return;
    let active = true;
    setFocusedLoading(true);
    setFocusedError("");
    void Promise.all(
      chapter.focusedWords.map(async (word) => ({
        word,
        vocabulary: await lookupCourseVocabulary(word, [word]),
      })),
    )
      .then((entries) => {
        if (active) {
          setFocusedEntries(
            entries.filter(
              (entry): entry is { word: string; vocabulary: CourseVocabulary } =>
                Boolean(entry.vocabulary?.meaning || entry.vocabulary?.matches.length),
            ),
          );
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setFocusedError(
            error instanceof Error
              ? error.message
              : "Focused word meanings could not be loaded.",
          );
        }
      })
      .finally(() => {
        if (active) setFocusedLoading(false);
      });
    return () => {
      active = false;
    };
  }, [chapter.focusedWords, expanded, tab]);

  return (
    <aside
      ref={panelRef}
      aria-label="Story audio player"
      className="fixed bottom-4 left-1/2 z-[60] h-16 w-[calc(100vw-1rem)] -translate-x-1/2 overflow-hidden rounded-2xl border border-border/60 bg-gradient-to-br from-primary/25 via-card/90 to-card/70 shadow-[0_8px_24px_-12px_rgba(15,23,42,0.45),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-2xl dark:shadow-[0_8px_24px_-12px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.12)] sm:w-[min(38rem,calc(100vw-2rem))] lg:left-[calc(17rem+((100vw-17rem)/2))]"
    >
      <div
        data-audio-shell
        className="flex h-16 items-center gap-1.5 p-1.5 text-foreground sm:gap-2 sm:p-2"
      >
        <button
          type="button"
          disabled={!hasAudio}
          aria-label={playing ? "Pause story audio" : "Play story audio"}
          onClick={onToggle}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-sky-300/80 bg-sky-50 text-sky-800 shadow-sm transition duration-200 hover:-translate-y-px hover:bg-sky-100 disabled:opacity-40 dark:border-sky-400/35 dark:bg-sky-400/12 dark:text-sky-200 dark:hover:bg-sky-400/20 sm:h-10 sm:w-10"
        >
          {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
        </button>
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <input
            type="range"
            aria-label="Seek story audio"
            min="0"
            max={duration || 1}
            step="0.1"
            value={Math.min(currentTime, duration || currentTime)}
            onChange={(event) => onSeek(Number(event.target.value))}
            className="h-1.5 min-w-0 flex-1 cursor-pointer accent-cyan-400"
          />
          <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>
        </div>
        <button
          type="button"
          aria-label="Previous chapter"
          disabled={!previous}
          onClick={() => previous && onNavigate(previous)}
          className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-30"
        >
          <ChevronLeft size={17} />
        </button>
        <button
          type="button"
          aria-label="Next chapter"
          disabled={!next}
          onClick={() => next && onNavigate(next)}
          className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-30"
        >
          <ChevronRight size={17} />
        </button>
        <button
          type="button"
          aria-label={expanded ? "Collapse audio player" : "Expand audio player"}
          onClick={() => setExpanded((value) => !value)}
          className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ChevronDown className={expanded ? "rotate-180 transition-transform" : "transition-transform"} size={17} />
        </button>
        <button
          type="button"
          aria-label="Close audio player"
          onClick={onClose}
          className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X size={16} />
        </button>
      </div>
      <div
        ref={detailsRef}
        aria-hidden={!expanded}
        className={`border-t border-border/70 p-3 text-foreground ${
          expanded ? "pointer-events-auto" : "pointer-events-none"
        }`}
      >
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setTab("chapters")}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ${tab === "chapters" ? "bg-stone-950 text-white dark:bg-white dark:text-stone-950" : "text-muted-foreground hover:bg-muted"}`}
              >
                Chapters
              </button>
              {hasFocusedWords ? (
                <button
                  type="button"
                  onClick={() => setTab("focused")}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ${tab === "focused" ? "bg-stone-950 text-white dark:bg-white dark:text-stone-950" : "text-muted-foreground hover:bg-muted"}`}
                >
                  Focused words
                </button>
              ) : null}
            </div>
            <select
              aria-label="Playback speed"
              value={playbackRate}
              onChange={(event) => onRateChange(Number(event.target.value))}
              className="rounded-full border border-border bg-background px-2 py-1 text-xs text-foreground"
            >
              {[0.75, 1, 1.25, 1.5, 2].map((rate) => (
                <option key={rate} value={rate}>{rate}×</option>
              ))}
            </select>
          </div>
          {tab === "chapters" ? (
            <div className="mt-3 grid max-h-40 gap-1 overflow-y-auto">
              {orderedChapters.map((item) => (
                <button
                  type="button"
                  key={item._id}
                  onClick={() => onNavigate(item)}
                  className={`rounded-md px-3 py-2 text-left text-xs ${item._id === chapter._id ? "bg-primary/10 font-bold text-primary" : "text-muted-foreground hover:bg-muted"}`}
                >
                  {item.chapterNumber}. {item.titleEn}
                </button>
              ))}
            </div>
          ) : (
            <div className="mt-3 max-h-40 overflow-y-auto">
              {focusedLoading ? (
                <p className="text-sm text-muted-foreground">Loading vocabulary…</p>
              ) : focusedError ? (
                <p className="text-sm text-destructive">{focusedError}</p>
              ) : focusedEntries.length ? (
                <div className="grid gap-2">
                  {focusedEntries.map(({ word, vocabulary }) => (
                    <div key={word} className="rounded-md border border-primary/20 bg-primary/5 p-2.5">
                      <p className="font-semibold">{word}</p>
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        {vocabulary.meaning ||
                          vocabulary.matches.map((match) => match.meaning).join("; ")}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No focused words with vocabulary meanings were found.
                </p>
              )}
            </div>
          )}
      </div>
    </aside>
  );
}

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}
