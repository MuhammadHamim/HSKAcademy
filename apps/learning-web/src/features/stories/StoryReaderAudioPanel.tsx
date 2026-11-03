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
    if (!expanded || !detailsRef.current) return;
    const media = gsap.matchMedia();
    media.add(
      { reduceMotion: "(prefers-reduced-motion: reduce)" },
      ({ conditions }) => {
        gsap.fromTo(
          detailsRef.current,
          { y: conditions?.reduceMotion ? 0 : -8, autoAlpha: 0 },
          {
            y: 0,
            autoAlpha: 1,
            duration: conditions?.reduceMotion ? 0 : 0.25,
            ease: "power2.out",
          },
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
      className={`fixed bottom-4 left-1/2 z-[60] w-[calc(100vw-1.5rem)] -translate-x-1/2 overflow-hidden rounded-[1.35rem] border border-white/10 bg-gray-950/90 shadow-2xl shadow-black/30 backdrop-blur-2xl transition-[max-height,box-shadow] duration-300 sm:w-[min(38rem,calc(100vw-2rem))] ${
        expanded ? "max-h-[min(32rem,calc(100dvh-2rem))] shadow-black/40" : "max-h-24"
      }`}
    >
      <div className="flex items-center gap-2 p-2.5 text-white">
        <button
          type="button"
          disabled={!hasAudio}
          aria-label={playing ? "Pause story audio" : "Play story audio"}
          onClick={onToggle}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-cyan-500 text-gray-950 shadow-lg shadow-cyan-500/25 transition-transform hover:scale-105 disabled:opacity-40"
        >
          {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold">{chapter.titleEn}</p>
          <p className="truncate text-xs text-gray-400">
            Chapter {chapter.chapterNumber} · {formatTime(currentTime)} / {formatTime(duration)}
          </p>
        </div>
        <button
          type="button"
          aria-label="Previous chapter"
          disabled={!previous}
          onClick={() => previous && onNavigate(previous)}
          className="grid h-8 w-8 place-items-center rounded-full text-gray-400 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-30"
        >
          <ChevronLeft size={17} />
        </button>
        <button
          type="button"
          aria-label="Next chapter"
          disabled={!next}
          onClick={() => next && onNavigate(next)}
          className="grid h-8 w-8 place-items-center rounded-full text-gray-400 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-30"
        >
          <ChevronRight size={17} />
        </button>
        <button
          type="button"
          aria-label={expanded ? "Collapse audio player" : "Expand audio player"}
          onClick={() => setExpanded((value) => !value)}
          className="grid h-8 w-8 place-items-center rounded-full text-gray-400 transition-colors hover:bg-white/10 hover:text-white"
        >
          <ChevronDown className={expanded ? "rotate-180 transition-transform" : "transition-transform"} size={17} />
        </button>
        <button
          type="button"
          aria-label="Close audio player"
          onClick={onClose}
          className="grid h-8 w-8 place-items-center rounded-full text-gray-400 transition-colors hover:bg-white/10 hover:text-white"
        >
          <X size={16} />
        </button>
      </div>
      <div className="px-3 pb-2">
        <input
          type="range"
          aria-label="Seek story audio"
          min="0"
          max={duration || 1}
          step="0.1"
          value={Math.min(currentTime, duration || currentTime)}
          onChange={(event) => onSeek(Number(event.target.value))}
          className="h-1.5 w-full cursor-pointer accent-cyan-400"
        />
      </div>
      {expanded ? (
        <div ref={detailsRef} className="border-t border-white/10 p-3 text-white">
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setTab("chapters")}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ${tab === "chapters" ? "bg-cyan-500 text-gray-950" : "text-gray-300 hover:bg-white/10"}`}
              >
                Chapters
              </button>
              {hasFocusedWords ? (
                <button
                  type="button"
                  onClick={() => setTab("focused")}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ${tab === "focused" ? "bg-cyan-500 text-gray-950" : "text-gray-300 hover:bg-white/10"}`}
                >
                  Focused words
                </button>
              ) : null}
            </div>
            <select
              aria-label="Playback speed"
              value={playbackRate}
              onChange={(event) => onRateChange(Number(event.target.value))}
              className="rounded-full border border-white/10 bg-white/10 px-2 py-1 text-xs text-white"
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
                  className={`rounded-md px-3 py-2 text-left text-xs ${item._id === chapter._id ? "bg-cyan-500/15 font-bold text-cyan-300" : "text-gray-300 hover:bg-white/10"}`}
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
      ) : null}
    </aside>
  );
}

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}
