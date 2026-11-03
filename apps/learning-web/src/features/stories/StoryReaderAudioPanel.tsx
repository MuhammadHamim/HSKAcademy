import { useEffect, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Pause, Play, X } from "lucide-react";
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
      aria-label="Story audio player"
      className={`fixed bottom-4 left-3 right-3 z-[60] mx-auto overflow-hidden rounded-md border border-border/80 bg-card/95 shadow-xl backdrop-blur-xl transition-all duration-300 sm:left-auto sm:right-5 sm:w-[min(34rem,calc(100vw-2rem))] ${
        expanded ? "max-h-[min(32rem,calc(100dvh-2rem))]" : "max-h-20"
      }`}
    >
      <div className="flex items-center gap-2 p-2.5">
        <button
          type="button"
          disabled={!hasAudio}
          aria-label={playing ? "Pause story audio" : "Play story audio"}
          onClick={onToggle}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground disabled:opacity-40"
        >
          {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold">{chapter.titleEn}</p>
          <p className="truncate text-xs text-muted-foreground">
            Chapter {chapter.chapterNumber} · {formatTime(currentTime)} / {formatTime(duration)}
          </p>
        </div>
        <button
          type="button"
          aria-label="Previous chapter"
          disabled={!previous}
          onClick={() => previous && onNavigate(previous)}
          className="grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-muted disabled:opacity-30"
        >
          <ChevronLeft size={17} />
        </button>
        <button
          type="button"
          aria-label="Next chapter"
          disabled={!next}
          onClick={() => next && onNavigate(next)}
          className="grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-muted disabled:opacity-30"
        >
          <ChevronRight size={17} />
        </button>
        <button
          type="button"
          aria-label={expanded ? "Collapse audio player" : "Expand audio player"}
          onClick={() => setExpanded((value) => !value)}
          className="grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-muted"
        >
          <ChevronDown className={expanded ? "rotate-180 transition-transform" : "transition-transform"} size={17} />
        </button>
        <button
          type="button"
          aria-label="Close audio player"
          onClick={onClose}
          className="grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-muted"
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
          className="h-1.5 w-full cursor-pointer accent-primary"
        />
      </div>
      {expanded ? (
        <div className="border-t border-border/70 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setTab("chapters")}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold ${tab === "chapters" ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
              >
                Chapters
              </button>
              {hasFocusedWords ? (
                <button
                  type="button"
                  onClick={() => setTab("focused")}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold ${tab === "focused" ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
                >
                  Focused words
                </button>
              ) : null}
            </div>
            <select
              aria-label="Playback speed"
              value={playbackRate}
              onChange={(event) => onRateChange(Number(event.target.value))}
              className="rounded-md border border-border bg-background px-2 py-1 text-xs"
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
                  className={`rounded-md px-3 py-2 text-left text-xs ${item._id === chapter._id ? "bg-primary/10 font-bold text-primary" : "hover:bg-muted"}`}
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
