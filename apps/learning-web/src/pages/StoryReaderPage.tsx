import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  ArrowLeft,
  BookOpen,
  BookmarkPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Headphones,
  Pause,
  Play,
  Volume2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  addMyWord,
  lookupCourseVocabulary,
} from "@/features/my-words/my-words.service";
import { useLearnerAuthStore } from "@/stores/learnerAuth.store";
import { useReaderSettings } from "@/features/stories/reader-settings.store";
import { useStoryAudioStore } from "@/features/stories/story-audio.store";
import { getToneTextClass } from "@/lib/chinese-tone";
import { ExerciseStickyControlBar } from "@/features/lesson/components/ExerciseStickyControlBar";
import { storyBasePath, storyChapterPath } from "@/features/stories/story-path";
import {
  getChapter,
  getStory,
  listChapters,
  saveStoryProgress,
} from "@/features/stories/story.service";
import type {
  IStory,
  IStoryChapter,
  IStoryToken,
  ReaderSettings,
} from "@/features/stories/types";
import type { CourseVocabulary } from "@/features/my-words/my-words.service";

function getVocabularyCandidates(tokens: IStoryToken[], tokenIndex: number) {
  const position = tokens.findIndex((token) => token.index === tokenIndex);
  if (position < 0) return [];

  const candidates = new Set<string>();
  for (let start = Math.max(0, position - 3); start <= position; start += 1) {
    let phrase = "";
    for (
      let end = start;
      end < Math.min(tokens.length, position + 4);
      end += 1
    ) {
      const token = tokens[end];
      if (!token?.isWord || token.isParagraphBreak) break;
      phrase += token.hanzi;
      if (end >= position && phrase.length > 1 && phrase.length <= 8) {
        candidates.add(phrase);
      }
      if (phrase.length > 8) break;
    }
  }
  return [...candidates];
}

export default function StoryReaderPage() {
  const { slug = "", chapterSlug = "" } = useParams();
  const navigate = useNavigate();
  const accessToken = useLearnerAuthStore((state) => state.accessToken);
  const settings = useReaderSettings();
  const updateSettings = useReaderSettings((state) => state.update);
  const audioTrack = useStoryAudioStore((state) => state.track);
  const playing = useStoryAudioStore((state) => state.playing);
  const currentTime = useStoryAudioStore((state) => state.currentTime);
  const audioDuration = useStoryAudioStore((state) => state.duration);
  const playTrack = useStoryAudioStore((state) => state.playTrack);
  const toggleAudio = useStoryAudioStore((state) => state.toggle);
  const seekAudio = useStoryAudioStore((state) => state.seek);
  const setAudioRate = useStoryAudioStore((state) => state.setRate);
  const stopAudio = useStoryAudioStore((state) => state.stop);
  const [story, setStory] = useState<IStory | null>(null);
  const [chapter, setChapter] = useState<IStoryChapter | null>(null);
  const chapterNumber = chapter?.chapterNumber ?? 1;
  const [chapters, setChapters] = useState<IStoryChapter[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeToken, setActiveToken] = useState<number | null>(null);
  const [selectedToken, setSelectedToken] = useState<IStoryToken | null>(null);
  const [vocabularyEntry, setVocabularyEntry] =
    useState<CourseVocabulary | null>(null);
  const [vocabularyLoading, setVocabularyLoading] = useState(false);
  const [vocabularyError, setVocabularyError] = useState("");
  const [saved, setSaved] = useState(false);
  const [podcastMode, setPodcastMode] = useState(false);
  const activeTokenRef = useRef<number | null>(null);
  const vocabularyLookupSequence = useRef(0);
  const articleRef = useRef<HTMLElement>(null);
  const lastProgressAt = useRef(0);
  const readyAudioSegments =
    chapter?.audioSegmentsStatus === "ready"
      ? [...(chapter.audioSegments ?? [])].sort((a, b) => a.index - b.index)
      : [];
  const audioUrls = readyAudioSegments.length
    ? readyAudioSegments.map((segment) => segment.url)
    : chapter?.audioUrl
      ? [chapter.audioUrl]
      : [];
  const audioTrackKey = audioUrls.join("\n");
  const hasAudio = audioUrls.length > 0;
  const isCurrentAudio = hasAudio && audioTrack?.key === audioTrackKey;
  const readerTime = isCurrentAudio ? currentTime : 0;
  const readerPlaying = isCurrentAudio && playing;
  const readerDuration = isCurrentAudio
    ? audioDuration || (chapter?.audioDurationMs ?? 0) / 1000
    : (chapter?.audioDurationMs ?? 0) / 1000;

  useEffect(() => {
    setAudioRate(settings.playbackRate);
  }, [setAudioRate, settings.playbackRate]);

  useEffect(() => {
    let current = true;
    activeTokenRef.current = null;
    vocabularyLookupSequence.current += 1;
    setSelectedToken(null);
    setVocabularyEntry(null);
    setVocabularyLoading(false);
    setVocabularyError("");
    setLoading(true);
    setError("");
    setStory(null);
    setChapter(null);
    setActiveToken(null);
    getStory(slug)
      .then(async (loadedStory) => {
        const [loadedChapters, loadedChapter] = await Promise.all([
          listChapters(loadedStory._id),
          getChapter(loadedStory._id, chapterSlug),
        ]);
        if (!current) return;
        setStory(loadedStory);
        setChapters(loadedChapters);
        setChapter(loadedChapter);
      })
      .catch((cause: unknown) => {
        if (current)
          setError(
            cause instanceof Error
              ? cause.message
              : "This story could not be loaded.",
          );
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [slug, chapterSlug, accessToken]);

  const timings = chapter?.wordTimings ?? [];
  const syncAudio = useCallback(() => {
    if (!chapter || !isCurrentAudio) return;
    const ms = currentTime * 1000;
    let low = 0;
    let high = timings.length - 1;
    let found: number | null = null;
    while (low <= high) {
      const middle = Math.floor((low + high) / 2);
      const timing = timings[middle];
      if (!timing) break;
      if (ms < timing.startMs) high = middle - 1;
      else if (ms >= timing.endMs) low = middle + 1;
      else {
        found = timing.tokenIndex;
        break;
      }
    }
    if (found !== activeTokenRef.current) {
      activeTokenRef.current = found;
      setActiveToken(found);
      if (found != null)
        document
          .querySelector(`[data-story-token="${found}"]`)
          ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [chapter, currentTime, isCurrentAudio, timings]);

  useEffect(() => {
    if (playing && isCurrentAudio) syncAudio();
  }, [currentTime, isCurrentAudio, playing, syncAudio]);

  const saveProgress = useCallback(
    (completed = false) => {
      if (!story || !chapter || !accessToken) return;
      const node = articleRef.current;
      const maxScroll = Math.max(
        1,
        (node?.scrollHeight ?? 1) - (node?.clientHeight ?? window.innerHeight),
      );
      const scrollProgress = Math.min(
        100,
        Math.max(0, Math.round(((node?.scrollTop ?? 0) / maxScroll) * 100)),
      );
      void saveStoryProgress(story._id, accessToken, {
        chapterNumber,
        scrollProgress,
        markCompleted: completed,
      }).catch(() => {});
    },
    [accessToken, chapter, chapterNumber, story],
  );

  useEffect(() => {
    const onAudioEnded = (event: Event) => {
      const endedTrack = (event as CustomEvent<{ key?: string }>).detail;
      if (audioTrackKey && endedTrack?.key === audioTrackKey)
        saveProgress(true);
    };
    window.addEventListener("story-audio-ended", onAudioEnded);
    return () => window.removeEventListener("story-audio-ended", onAudioEnded);
  }, [audioTrackKey, saveProgress]);

  useEffect(() => {
    const article = articleRef.current;
    if (!article || !accessToken) return;
    const onScroll = () => {
      const now = Date.now();
      if (now - lastProgressAt.current > 10_000) {
        lastProgressAt.current = now;
        saveProgress();
      }
    };
    article.addEventListener("scroll", onScroll, { passive: true });
    return () => article.removeEventListener("scroll", onScroll);
  }, [accessToken, saveProgress]);

  const orderedChapters = useMemo(
    () => [...chapters].sort((a, b) => a.chapterNumber - b.chapterNumber),
    [chapters],
  );
  const translatedParagraphs = useMemo(() => {
    const groups: Array<{ tokens: IStoryToken[]; translation: string }> = [];
    let current: IStoryToken[] = [];
    const flush = () => {
      if (!current.length) return;
      const index = groups.length;
      groups.push({
        tokens: current,
        translation:
          current.find((token) => token.sentenceMeaningEn)?.sentenceMeaningEn ??
          chapter?.sentences?.[index]?.translation ??
          "",
      });
      current = [];
    };
    for (const token of chapter?.tokens ?? []) {
      if (token.isParagraphBreak) flush();
      else current.push(token);
    }
    flush();
    return groups;
  }, [chapter]);
  const previous = orderedChapters.find(
    (item) => item.chapterNumber < chapterNumber,
  );
  const next = orderedChapters.find(
    (item) => item.chapterNumber > chapterNumber,
  );
  const togglePlayback = () => {
    if (!hasAudio || !story || !chapter) return;
    if (audioTrack?.key === audioTrackKey) {
      void toggleAudio().catch(() => toast.error("Audio could not be played."));
      return;
    }
    void playTrack(
      {
        key: audioTrackKey,
        url: audioUrls[0]!,
        urls: audioUrls,
        segmentDurations: readyAudioSegments.length
          ? readyAudioSegments.map((segment) => segment.durationSeconds)
          : [chapter.audioDurationMs ? chapter.audioDurationMs / 1000 : 0],
        storyTitle: story.titleEn,
        chapterTitle: chapter.titleEn,
        chapterLabel: `Chapter ${chapterNumber}`,
        href: storyChapterPath(story, chapter),
      },
      settings.playbackRate,
    ).catch(() => toast.error("Audio could not be played."));
  };
  const selectWord = useCallback(
    (token: IStoryToken) => {
      if (token.isWord) {
        const requestId = ++vocabularyLookupSequence.current;
        setSelectedToken(token);
        setVocabularyEntry(null);
        setVocabularyError("");
        setVocabularyLoading(true);
        setSaved(false);
        void lookupCourseVocabulary(
          token.hanzi,
          getVocabularyCandidates(chapter?.tokens ?? [], token.index),
        )
          .then((vocabulary) => {
            if (requestId === vocabularyLookupSequence.current)
              setVocabularyEntry(vocabulary);
          })
          .catch((error: unknown) => {
            if (requestId === vocabularyLookupSequence.current) {
              setVocabularyError(
                error instanceof Error
                  ? error.message
                  : "Vocabulary could not be loaded.",
              );
            }
          })
          .finally(() => {
            if (requestId === vocabularyLookupSequence.current)
              setVocabularyLoading(false);
          });
      }
    },
    [chapter?.tokens],
  );
  const saveWord = async () => {
    if (!selectedToken) return;
    try {
      const added = await addMyWord(
        useLearnerAuthStore.getState().user?._id ?? null,
        selectedToken.hanzi,
      );
      setSaved(true);
      toast.success(added ? "Saved to My Words" : "Already in My Words");
    } catch {
      toast.error("Could not save this word.");
    }
  };

  if (loading)
    return (
      <div className="w-full animate-pulse px-1 py-6">
        <div className="h-8 w-1/3 rounded bg-muted" />
        <div className="mt-6 h-[65vh] rounded-md bg-muted" />
      </div>
    );
  if (error || !story || !chapter)
    return (
      <main className="w-full px-1 py-12 text-center">
        <BookOpen className="mx-auto text-muted-foreground" size={38} />
        <h1 className="mt-4 text-2xl font-bold">Story unavailable</h1>
        <p role="alert" className="mt-2 text-muted-foreground">
          {error || "We couldn’t find this chapter."}
        </p>
        <Link
          to="/stories"
          className="mt-6 inline-flex rounded-md bg-primary px-5 py-3 font-semibold text-primary-foreground"
        >
          Back to stories
        </Link>
      </main>
    );

  return (
    <main className="flex min-h-[calc(100dvh-10rem)] w-full min-w-0 flex-col py-2">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            to={storyBasePath(story)}
            aria-label="Back to story"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-border hover:bg-muted"
          >
            <ArrowLeft size={18} />
          </Link>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-muted-foreground">
              {story.titleEn}
            </p>
            <h1 className="truncate font-bold">
              {chapter.titleZh}{" "}
              <span className="font-normal text-muted-foreground">
                · Chapter {chapterNumber}
              </span>
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setPodcastMode((value) => !value)}
            className={`inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-semibold ${podcastMode ? "bg-primary text-primary-foreground" : "border border-border hover:bg-muted"}`}
          >
            <Headphones size={17} />
            <span className="hidden sm:inline">Listen</span>
          </button>
        </div>
      </header>
      <ExerciseStickyControlBar
        floating
        showAudioControl
        isAudioPlaying={readerPlaying}
        isAudioDisabled={!hasAudio}
        audioLabel="story audio"
        onToggleAudio={togglePlayback}
        toggles={[
          {
            id: "pinyin",
            label: "Pinyin",
            checked: settings.pinyinMode !== "off",
            onToggle: () =>
              updateSettings({
                pinyinMode: settings.pinyinMode === "off" ? "smart" : "off",
              }),
          },
          {
            id: "translations",
            label: "Translation",
            checked: settings.showTranslation,
            onToggle: () =>
              updateSettings({ showTranslation: !settings.showTranslation }),
          },
          {
            id: "tones",
            label: "Tone colors",
            checked: settings.toneColors,
            onToggle: () =>
              updateSettings({ toneColors: !settings.toneColors }),
          },
        ]}
        textSizeControl={{
          value: settings.fontSizePx,
          min: 24,
          max: 56,
          onChange: (fontSizePx) => updateSettings({ fontSizePx }),
        }}
      />
      <div
        className={`mt-4 grid flex-1 gap-4 ${podcastMode ? "" : "lg:grid-cols-[minmax(0,1fr)_15rem]"}`}
      >
        <section
          className={`relative h-[calc(100dvh-15rem)] min-h-[18rem] rounded-md border border-border bg-card ${podcastMode ? "grid place-items-center" : ""}`}
        >
          <article
            ref={articleRef}
            className={`${podcastMode ? "h-full w-full max-w-5xl overflow-y-auto overscroll-contain px-5 py-8 text-center sm:px-12" : "h-full w-full overflow-y-auto overscroll-contain px-5 py-7 text-center sm:px-8 sm:py-8"}`}
          >
            {!podcastMode ? (
              <div className="mb-7 flex items-center justify-between text-xs font-bold uppercase tracking-widest text-muted-foreground">
                <span>
                  HSK {story.hskLevel} · {chapter.wordCount ?? ""} words
                </span>
              </div>
            ) : (
              <p className="mb-4 text-xs font-bold uppercase tracking-[.2em] text-primary">
                Now listening · Chapter {chapterNumber}
              </p>
            )}
            <div
              className={`hanzi-text mx-auto max-w-4xl text-center leading-[2.15] tracking-normal break-words [overflow-wrap:anywhere] ${podcastMode ? "leading-[2]" : ""}`}
              style={{ fontSize: `${settings.fontSizePx}px` }}
            >
              {settings.showTranslation && translatedParagraphs.length ? (
                <div className="mx-auto w-full max-w-3xl space-y-5 text-left">
                  {translatedParagraphs.map((paragraph, index) => (
                    <section
                      key={`paragraph-${index}`}
                      className="rounded-md border border-border/70 bg-background/50 px-3 py-3 sm:px-5 sm:py-4"
                    >
                      <p
                        className="hanzi-text break-words text-center leading-[2.15] tracking-normal [overflow-wrap:anywhere]"
                        style={{ fontSize: `${settings.fontSizePx}px` }}
                      >
                        {paragraph.tokens.map((token) => (
                          <Token
                            key={token.index}
                            token={token}
                            settings={settings}
                            hskLevel={story.hskLevel}
                            active={activeToken === token.index}
                            onSelect={selectWord}
                          />
                        ))}
                      </p>
                      {paragraph.translation ? (
                        <div className="mt-3 border-l-2 border-primary/30 pl-3 text-left">
                          <p className="mb-1 text-[10px] font-bold uppercase tracking-[.14em] text-primary">
                            Meaning
                          </p>
                          <p className="whitespace-normal break-words text-sm leading-6 text-muted-foreground [overflow-wrap:anywhere] sm:text-base">
                            {paragraph.translation}
                          </p>
                        </div>
                      ) : null}
                    </section>
                  ))}
                </div>
              ) : chapter.tokens.length ? (
                chapter.tokens.map((token) =>
                  token.isParagraphBreak ? (
                    <span key={token.index} className="block h-7" />
                  ) : (
                    <Token
                      key={token.index}
                      token={token}
                      settings={settings}
                      hskLevel={story.hskLevel}
                      active={activeToken === token.index}
                      onSelect={selectWord}
                    />
                  ),
                )
              ) : (
                chapter.rawText.split(/\n+/).map((line, index) => (
                  <span key={index} className="mb-5 block">
                    {line}
                  </span>
                ))
              )}
            </div>
            {hasAudio ? null : (
              <p className="mt-8 text-center text-sm text-muted-foreground">
                Audio hasn’t been added to this chapter yet.
              </p>
            )}
          </article>
          {selectedToken ? (
            <div
              role="dialog"
              aria-label={`Word ${selectedToken.hanzi}`}
              className="fixed bottom-[11.5rem] left-1/2 z-[70] max-h-[min(18rem,calc(100dvh-12rem))] w-[min(23rem,calc(100vw-1.5rem))] -translate-x-1/2 overflow-y-auto overscroll-contain rounded-md border border-primary/20 bg-card p-0 shadow-xl lg:bottom-24"
            >
              <div className="flex items-start justify-between gap-3 border-b border-border bg-primary/5 px-4 py-3">
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2">
                    <p className="text-2xl font-bold tracking-wide">
                      {selectedToken.hanzi}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {selectedToken.pinyin}
                    </p>
                  </div>
                  <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[.14em] text-primary">
                    Word meaning
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close word"
                  onClick={() => setSelectedToken(null)}
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground"
                >
                  <X size={15} />
                </button>
              </div>
              <div
                className="min-h-12 max-h-40 overflow-y-auto px-4 py-3 text-sm text-foreground"
                aria-live="polite"
              >
                {vocabularyLoading ? (
                  <div className="space-y-2" aria-label="Loading vocabulary">
                    <div className="h-3 w-3/4 animate-pulse rounded-md bg-muted" />
                    <div className="h-3 w-1/2 animate-pulse rounded-md bg-muted" />
                  </div>
                ) : vocabularyError ? (
                  <p className="text-xs text-destructive">
                    Vocabulary lookup failed: {vocabularyError}
                  </p>
                ) : vocabularyEntry?.matches.length ? (
                  <div className="space-y-2">
                    {vocabularyEntry.matches.map((match) => (
                      <div
                        key={`${match.word}:${match.meaning}`}
                        className="break-words leading-relaxed [overflow-wrap:anywhere]"
                      >
                        {match.word !== selectedToken.hanzi ? (
                          <span className="mr-1.5 font-semibold text-primary">
                            {match.word} {match.pinyin && `(${match.pinyin})`}
                          </span>
                        ) : null}
                        {match.meaning}
                      </div>
                    ))}
                  </div>
                ) : vocabularyEntry?.meaning ? (
                  vocabularyEntry.meaning
                ) : (
                  <span className="text-sm text-muted-foreground">
                    No vocabulary entry found for this word.
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-2.5">
                {vocabularyEntry?.levels.length ? (
                  <span className="text-[11px] font-semibold text-muted-foreground">
                    HSK {vocabularyEntry.levels.join(" / ")}
                  </span>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  onClick={() => void saveWord()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-primary/30 px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10"
                >
                  {saved ? <Check size={15} /> : <BookmarkPlus size={15} />}{" "}
                  {saved ? "Saved" : "Save word"}
                </button>
              </div>
            </div>
          ) : null}
        </section>
        {!podcastMode ? (
          <aside className="hidden rounded-md border border-border bg-card p-4 lg:block">
            <p className="text-xs font-bold uppercase tracking-[.16em] text-muted-foreground">
              In this story
            </p>
            <h2 className="mt-1 text-lg font-bold">{story.titleEn}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {story.titleZh}
            </p>
            <div className="mt-5 space-y-2">
              {orderedChapters.map((item) => (
                <button
                  key={item._id}
                  onClick={() => navigate(storyChapterPath(story, item))}
                  className={`flex w-full items-center justify-between rounded-md px-3 py-2.5 text-left text-sm ${item.chapterNumber === chapterNumber ? "bg-primary/10 font-bold text-primary" : "hover:bg-muted"}`}
                >
                  <span className="truncate">
                    {item.chapterNumber}. {item.titleEn}
                  </span>
                  {item.chapterNumber === chapterNumber ? (
                    <Volume2 size={15} />
                  ) : null}
                </button>
              ))}
            </div>
          </aside>
        ) : null}
      </div>
      {hasAudio ? (
       <aside
         aria-label="Story audio timeline"
         className="story-reader-audio fixed bottom-[5.25rem] left-3 right-3 z-40 mx-auto max-w-xl rounded-md border border-border/80 bg-card/95 p-3 shadow-lg backdrop-blur-xl lg:bottom-4 lg:left-auto lg:right-5 lg:mx-0 lg:w-[min(30rem,calc(100vw-2.5rem))]"
       >
         <div className="flex items-center gap-2">
           <button
             type="button"
             aria-label={readerPlaying ? "Pause story audio" : "Play story audio"}
             onClick={togglePlayback}
             className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground"
           >
             {readerPlaying ? (
               <Pause size={15} fill="currentColor" />
             ) : (
               <Play size={15} fill="currentColor" />
             )}
           </button>
           <div className="min-w-0 flex-1">
             <p className="truncate text-xs font-semibold">
               {chapter.titleEn} · Chapter {chapterNumber}
             </p>
             <p className="text-[11px] text-muted-foreground">
               {isCurrentAudio ? "Story audio" : "Ready to play"}
             </p>
           </div>
           <label className="flex shrink-0 items-center gap-1 text-[10px] font-semibold text-muted-foreground">
             <span className="sr-only">Playback speed</span>
             <select
               aria-label="Playback speed"
               value={settings.playbackRate}
               onChange={(event) => {
                 const rate = Number(event.target.value);
                 updateSettings({ playbackRate: rate });
                 setAudioRate(rate);
               }}
               className="rounded-md border border-border bg-background px-2 py-1.5 text-xs font-semibold text-foreground [color-scheme:light] dark:[color-scheme:dark]"
             >
               {[
                 0.25, 0.35, 0.5, 0.6, 0.75, 1, 1.25, 1.5, 1.75, 2,
               ].map((rate) => (
                 <option key={rate} value={rate}>
                   {rate}×
                 </option>
               ))}
             </select>
           </label>
           {isCurrentAudio ? (
             <button
               type="button"
               aria-label="Stop story audio"
               onClick={stopAudio}
               className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
             >
               <X size={15} />
             </button>
           ) : null}
         </div>
         <div className="mt-2 flex items-center gap-2 text-[10px] tabular-nums text-muted-foreground">
           <span>{formatTime(readerTime)}</span>
           <input
             aria-label="Audio position"
             aria-valuetext={`${formatTime(readerTime)} of ${formatTime(readerDuration)}`}
             type="range"
             min="0"
             max={readerDuration || 1}
             step="0.1"
             value={Math.min(readerTime, readerDuration || readerTime)}
             disabled={!isCurrentAudio}
             onChange={(event) => {
               if (isCurrentAudio) seekAudio(Number(event.target.value));
             }}
             className="h-2 min-w-0 flex-1 cursor-pointer accent-primary disabled:cursor-not-allowed"
           />
           <span>{formatTime(readerDuration)}</span>
         </div>
       </aside>
      ) : null}
      <nav
        aria-label="Chapter navigation"
        className="mt-5 flex items-center justify-between rounded-md border border-border bg-card px-4 py-4 sm:px-5"
      >
        <button
          disabled={!previous}
          onClick={() =>
            previous && navigate(storyChapterPath(story, previous))
          }
          className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground disabled:opacity-40"
        >
          <ChevronLeft size={17} /> Previous
        </button>
        <span className="text-xs text-muted-foreground">
          {chapterNumber} of {orderedChapters.length || story.totalChapters}
        </span>
        <button
          disabled={!next}
          onClick={() => {
            saveProgress(true);
            if (next) navigate(storyChapterPath(story, next));
          }}
          className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline disabled:opacity-40"
        >
          Next chapter <ChevronRight size={17} />
        </button>
      </nav>
    </main>
  );
}
const Token = memo(function Token({
  token,
  settings,
  hskLevel,
  active,
  onSelect,
}: {
  token: IStoryToken;
  settings: ReaderSettings;
  hskLevel: number;
  active: boolean;
  onSelect: (token: IStoryToken) => void;
}) {
  const showPinyin =
    token.isWord &&
    (settings.pinyinMode === "all" ||
      (settings.pinyinMode === "smart" &&
        (token.hskLevel == null || token.hskLevel > hskLevel)));
  return (
    <button
      type="button"
      data-story-token={token.index}
      onClick={() => onSelect(token)}
      className={`relative inline-flex min-w-[.5em] flex-col items-center rounded-md px-[.04em] text-left align-bottom transition-colors ${token.isWord ? "cursor-pointer hover:bg-primary/10" : "cursor-default"} ${active ? "bg-amber-300/60 text-amber-950 ring-1 ring-amber-400/70" : ""}`}
    >
      {showPinyin ? (
        <span className="mb-[-.2em] whitespace-nowrap text-[.32em] leading-tight text-muted-foreground">
          {token.pinyin}
        </span>
      ) : null}
      <span
        className={
          settings.toneColors && token.tones.length
            ? getToneTextClass(token.tones[0] ?? 5)
            : ""
        }
      >
        {token.hanzi}
      </span>
    </button>
  );
});
function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}
