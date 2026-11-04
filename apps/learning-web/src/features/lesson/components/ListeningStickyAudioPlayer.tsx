import {
  Minus,
  Pause,
  Play,
  Plus,
  SkipBack,
  SkipForward,
  Square,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from "react";

type ListeningStickyAudioPlayerProps = {
  audioUrls?: string[];
  audioUrl?: string;
  fallbackText: string;
  externalToggleSignal?: number;
  onPlaybackStateChange?: (state: {
    isPlaying: boolean;
    hasAudio: boolean;
  }) => void;
  compact?: boolean;
  controlsDisabled?: boolean;
};

const SEEK_SECONDS = 5;
const PLAYBACK_RATE_STEP = 0.25;
const DEFAULT_PLAYBACK_RATE = 1.15;
const MIN_PLAYBACK_RATE = 1;
const MAX_PLAYBACK_RATE = 2;
const MAX_PLAYLIST_TRACKS = 5;

function clampPlaybackRate(rate: number): number {
  return Math.min(MAX_PLAYBACK_RATE, Math.max(MIN_PLAYBACK_RATE, rate));
}

function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return "00:00";
  }

  const rounded = Math.floor(seconds);
  const minutes = Math.floor(rounded / 60)
    .toString()
    .padStart(2, "0");
  const remainSeconds = (rounded % 60).toString().padStart(2, "0");

  return `${minutes}:${remainSeconds}`;
}

function normalizePlaylist(audioUrls?: string[], audioUrl?: string): string[] {
  if (Array.isArray(audioUrls)) {
    const deduped = new Set<string>();
    const normalized: string[] = [];

    for (const candidate of audioUrls) {
      const trimmed = typeof candidate === "string" ? candidate.trim() : "";
      if (!trimmed || deduped.has(trimmed)) {
        continue;
      }

      deduped.add(trimmed);
      normalized.push(trimmed);

      if (normalized.length >= MAX_PLAYLIST_TRACKS) {
        break;
      }
    }

    if (normalized.length > 0) {
      return normalized;
    }
  }

  const single = typeof audioUrl === "string" ? audioUrl.trim() : "";
  return single ? [single] : [];
}

export function ListeningStickyAudioPlayer({
  audioUrls,
  audioUrl,
  fallbackText,
  externalToggleSignal,
  onPlaybackStateChange,
  compact = false,
  controlsDisabled = false,
}: ListeningStickyAudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const autoplayNextTrackRef = useRef(false);
  const trackIndexRef = useRef(0);
  const previousToggleSignalRef = useRef<number | undefined>(
    externalToggleSignal,
  );

  const playlist = useMemo(
    () => normalizePlaylist(audioUrls, audioUrl),
    [audioUrl, audioUrls],
  );
  const playlistSignature = useMemo(() => playlist.join("\n"), [playlist]);
  const [trackIndex, setTrackIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(DEFAULT_PLAYBACK_RATE);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [timelinePreview, setTimelinePreview] = useState<{
    percent: number;
    time: number;
  } | null>(null);
  const timelineRef = useRef<HTMLButtonElement | null>(null);

  const activeAudioUrl = playlist[trackIndex];
  const hasAudio = playlist.length > 0;

  const storeTrackDuration = (nextDuration: number) => {
    setDuration(nextDuration);
  };

  const advanceToNextTrack = (autoPlay: boolean): boolean => {
    const nextIndex = trackIndexRef.current + 1;
    if (nextIndex >= playlist.length) {
      autoplayNextTrackRef.current = false;
      return false;
    }

    autoplayNextTrackRef.current = autoPlay;
    setTrackIndex(nextIndex);
    return true;
  };

  const selectTrack = (nextIndex: number) => {
    if (
      nextIndex < 0 ||
      nextIndex >= playlist.length ||
      nextIndex === trackIndexRef.current
    ) {
      return;
    }

    const audio = audioRef.current;
    autoplayNextTrackRef.current = Boolean(audio && !audio.paused);
    setTrackIndex(nextIndex);
  };

  useEffect(() => {
    trackIndexRef.current = trackIndex;
  }, [trackIndex]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }

    audio.playbackRate = playbackRate;
  }, [playbackRate]);

  useEffect(() => {
    autoplayNextTrackRef.current = false;
    trackIndexRef.current = 0;
    setTrackIndex(0);

    const audio = audioRef.current;
    if (!audio) {
      setIsPlaying(false);
      setPlaybackRate(DEFAULT_PLAYBACK_RATE);
      setCurrentTime(0);
      setDuration(0);
      return;
    }

    audio.pause();
    audio.currentTime = 0;
    audio.playbackRate = DEFAULT_PLAYBACK_RATE;

    setIsPlaying(false);
    setPlaybackRate(DEFAULT_PLAYBACK_RATE);
    setCurrentTime(0);
    setDuration(0);
  }, [playlist.length, playlistSignature]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }

    audio.pause();
    audio.currentTime = 0;
    setCurrentTime(0);
    setDuration(0);
    setTimelinePreview(null);

    if (!autoplayNextTrackRef.current) {
      return;
    }

    autoplayNextTrackRef.current = false;
    void audio.play().catch(() => {
      if (!advanceToNextTrack(true)) {
        setIsPlaying(false);
      }
    });
  }, [activeAudioUrl, trackIndex]);

  const progressPercent = useMemo(() => {
    if (!duration) {
      return 0;
    }

    return Math.min(100, Math.max(0, (currentTime / duration) * 100));
  }, [currentTime, duration]);

  const handlePlayPause = async () => {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }

    if (audio.paused) {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        if (!advanceToNextTrack(true)) {
          setIsPlaying(false);
        }
      }
      return;
    }

    audio.pause();
    setIsPlaying(false);
  };

  const stopPlayback = () => {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }

    audio.pause();
    audio.currentTime = 0;
    setIsPlaying(false);
    setCurrentTime(0);
  };

  const seekToTime = (targetTime: number) => {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }

    const upperBound =
      Number.isFinite(audio.duration) && audio.duration > 0
        ? audio.duration
        : duration;

    if (!Number.isFinite(upperBound) || upperBound <= 0) {
      return;
    }

    const nextTime = Math.min(upperBound, Math.max(0, targetTime));
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const resolveTimelinePoint = (clientX: number) => {
    const timeline = timelineRef.current;
    if (!timeline) {
      return null;
    }

    const audioDuration = audioRef.current?.duration;
    const upperBound =
      typeof audioDuration === "number" &&
      Number.isFinite(audioDuration) &&
      audioDuration > 0
        ? audioDuration
        : duration;
    if (upperBound <= 0) {
      return null;
    }

    const rect = timeline.getBoundingClientRect();
    if (rect.width <= 0) {
      return null;
    }

    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const time = ratio * upperBound;

    return {
      percent: ratio * 100,
      time,
    };
  };

  const seekBy = (offsetSeconds: number) => {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }

    seekToTime(audio.currentTime + offsetSeconds);
  };

  const updateTimelinePreview = (clientX: number) => {
    const point = resolveTimelinePoint(clientX);
    setTimelinePreview(point);
  };

  const seekFromClientX = (clientX: number) => {
    const point = resolveTimelinePoint(clientX);
    if (!point) {
      return;
    }

    seekToTime(point.time);
    setTimelinePreview(point);
  };

  const seekFromTimelineClick = (event: MouseEvent<HTMLButtonElement>) => {
    // Pointer interactions are handled during pointerdown so dragging stays
    // responsive. A click with detail 0 is keyboard-generated and has no
    // meaningful clientX to map onto the timeline.
    if (event.detail === 0) {
      return;
    }

    seekFromClientX(event.clientX);
  };

  const startScrub = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 && event.pointerType !== "touch") {
      return;
    }

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsScrubbing(true);
    seekFromClientX(event.clientX);
  };

  const continueScrub = (event: PointerEvent<HTMLButtonElement>) => {
    if (isScrubbing) {
      seekFromClientX(event.clientX);
      return;
    }

    updateTimelinePreview(event.clientX);
  };

  const endScrub = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    if (isScrubbing) {
      seekFromClientX(event.clientX);
      setIsScrubbing(false);
    }

    if (event.pointerType !== "mouse") {
      setTimelinePreview(null);
    }
  };

  const cancelScrub = () => {
    setIsScrubbing(false);
    setTimelinePreview(null);
  };

  const increaseSpeed = () => {
    setPlaybackRate((prev) =>
      clampPlaybackRate(Number((prev + PLAYBACK_RATE_STEP).toFixed(2))),
    );
  };

  const decreaseSpeed = () => {
    setPlaybackRate((prev) =>
      clampPlaybackRate(Number((prev - PLAYBACK_RATE_STEP).toFixed(2))),
    );
  };

  useEffect(() => {
    onPlaybackStateChange?.({
      isPlaying,
      hasAudio,
    });
  }, [hasAudio, isPlaying, onPlaybackStateChange]);

  useEffect(() => {
    if (typeof externalToggleSignal !== "number") {
      return;
    }

    if (typeof previousToggleSignalRef.current === "undefined") {
      previousToggleSignalRef.current = externalToggleSignal;
      return;
    }

    if (externalToggleSignal === previousToggleSignalRef.current) {
      return;
    }

    previousToggleSignalRef.current = externalToggleSignal;

    const audio = audioRef.current;
    if (!audio) {
      return;
    }

    if (audio.paused) {
      void audio.play().catch(() => {
        if (!advanceToNextTrack(true)) {
          setIsPlaying(false);
        }
      });
      return;
    }

    audio.pause();
    setIsPlaying(false);
  }, [externalToggleSignal]);

  return (
    <aside
      className={
        compact
          ? "flex items-center gap-2"
          : "grid gap-2.5 rounded-md border border-slate-300 bg-linear-to-br from-slate-100/95 to-slate-200/75 p-3 shadow-sm dark:border-slate-700 dark:from-slate-950 dark:via-slate-900 dark:to-slate-900"
      }
    >
      <audio
        ref={audioRef}
        src={activeAudioUrl ?? undefined}
        preload="metadata"
        onEnded={() => {
          if (!advanceToNextTrack(true)) {
            const audio = audioRef.current;
            if (audio) {
              audio.currentTime = 0;
            }

            setIsPlaying(false);
            setCurrentTime(0);
          }
        }}
        onLoadedMetadata={(event) => {
          const nextDuration = Number.isFinite(event.currentTarget.duration)
            ? event.currentTarget.duration
            : 0;
          storeTrackDuration(nextDuration);
        }}
        onDurationChange={(event) => {
          const nextDuration = Number.isFinite(event.currentTarget.duration)
            ? event.currentTarget.duration
            : 0;
          storeTrackDuration(nextDuration);
        }}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
        onTimeUpdate={(event) => {
          setCurrentTime(event.currentTarget.currentTime || 0);
        }}
        onError={() => {
          if (!advanceToNextTrack(true)) {
            setIsPlaying(false);
          }
        }}
      />

      {compact ? (
        <button
          type="button"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-sky-300/80 bg-sky-50 text-sky-800 shadow-sm transition hover:bg-sky-100 hover:text-sky-900 disabled:cursor-not-allowed disabled:opacity-40 dark:border-sky-400/35 dark:bg-sky-400/12 dark:text-sky-200 dark:hover:bg-sky-400/20"
          aria-label={
            isPlaying ? "Pause listening audio" : "Play listening audio"
          }
          title={isPlaying ? "Pause listening audio" : "Play listening audio"}
          disabled={!hasAudio || controlsDisabled}
          onClick={() => void handlePlayPause()}
        >
          {isPlaying ? (
            <Pause size={12} aria-hidden />
          ) : (
            <Play size={12} aria-hidden />
          )}
        </button>
      ) : null}

      {!compact ? (
        <>
          <div className="grid gap-1">
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Lesson Listening Audio: {fallbackText}
            </p>
            {hasAudio ? (
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Track {trackIndex + 1}/{playlist.length}
              </p>
            ) : null}
          </div>

          {hasAudio ? (
            <>
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
                <span>{formatClock(currentTime)}</span>
                <span>{formatClock(duration)}</span>
              </div>

              <button
                ref={timelineRef}
                type="button"
                className="relative block h-2.5 w-full cursor-pointer touch-none rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/70 disabled:cursor-not-allowed"
                title="Click or drag to seek"
                aria-label="Audio timeline"
                disabled={!hasAudio || duration <= 0}
                onClick={seekFromTimelineClick}
                onPointerDown={startScrub}
                onPointerMove={continueScrub}
                onPointerUp={endScrub}
                onPointerCancel={cancelScrub}
                onMouseLeave={() => {
                  if (!isScrubbing) {
                    setTimelinePreview(null);
                  }
                }}
                onBlur={() => {
                  if (!isScrubbing) {
                    setTimelinePreview(null);
                  }
                }}
              >
                {timelinePreview ? (
                  <span
                    className="pointer-events-none absolute -top-7 z-10 -translate-x-1/2 rounded-md border border-slate-300 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-900 shadow-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                    style={{ left: `${timelinePreview.percent}%` }}
                  >
                    {formatClock(timelinePreview.time)}
                  </span>
                ) : null}
                <span className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-slate-300/70 dark:bg-slate-800/85">
                  <span
                    className="block h-full bg-sky-600 transition-[width] duration-150 dark:bg-sky-400"
                    style={{ width: `${progressPercent}%` }}
                  />
                </span>
                <span
                  className="pointer-events-none absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-sky-700 bg-slate-50 shadow-sm dark:border-sky-300 dark:bg-slate-950"
                  style={{ left: `${progressPercent}%` }}
                />
              </button>

              <div className="mx-auto grid w-full grid-cols-4 gap-2 sm:w-[30%] lg:w-[25%]">
                <button
                  type="button"
                  className="inline-flex h-9 items-center justify-center rounded-md border border-slate-300 bg-slate-50 text-slate-900 shadow-sm transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900/85 dark:text-slate-100 dark:hover:border-sky-500/45 dark:hover:bg-slate-800"
                  title="Backward 5 seconds"
                  disabled={!hasAudio}
                  onClick={() => seekBy(-SEEK_SECONDS)}
                >
                  <SkipBack size={14} aria-hidden />
                </button>
                <button
                  type="button"
                  className="inline-flex h-9 items-center justify-center rounded-md border border-slate-300 bg-slate-50 text-slate-900 shadow-sm transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900/85 dark:text-slate-100 dark:hover:border-sky-500/45 dark:hover:bg-slate-800"
                  title={isPlaying ? "Pause" : "Play"}
                  disabled={!hasAudio}
                  onClick={() => {
                    void handlePlayPause();
                  }}
                >
                  {isPlaying ? (
                    <Pause size={14} aria-hidden />
                  ) : (
                    <Play size={14} aria-hidden />
                  )}
                </button>
                <button
                  type="button"
                  className="inline-flex h-9 items-center justify-center rounded-md border border-slate-300 bg-slate-50 text-slate-900 shadow-sm transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900/85 dark:text-slate-100 dark:hover:border-sky-500/45 dark:hover:bg-slate-800"
                  title="Stop"
                  disabled={!hasAudio}
                  onClick={stopPlayback}
                >
                  <Square size={14} aria-hidden />
                </button>
                <button
                  type="button"
                  className="inline-flex h-9 items-center justify-center rounded-md border border-slate-300 bg-slate-50 text-slate-900 shadow-sm transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900/85 dark:text-slate-100 dark:hover:border-sky-500/45 dark:hover:bg-slate-800"
                  title="Forward 5 seconds"
                  disabled={!hasAudio}
                  onClick={() => seekBy(SEEK_SECONDS)}
                >
                  <SkipForward size={14} aria-hidden />
                </button>
              </div>

              {playlist.length > 1 ? (
                <div className="mx-auto grid w-full grid-cols-2 gap-2 sm:w-[30%] lg:w-[25%]">
                  <button
                    type="button"
                    className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-900 shadow-sm transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900/85 dark:text-slate-100 dark:hover:border-sky-500/45 dark:hover:bg-slate-800"
                    title="Previous audio track"
                    aria-label="Previous audio track"
                    disabled={trackIndex === 0}
                    onClick={() => selectTrack(trackIndex - 1)}
                  >
                    <SkipBack size={14} aria-hidden />
                    Previous
                  </button>
                  <button
                    type="button"
                    className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-900 shadow-sm transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900/85 dark:text-slate-100 dark:hover:border-sky-500/45 dark:hover:bg-slate-800"
                    title="Next audio track"
                    aria-label="Next audio track"
                    disabled={trackIndex === playlist.length - 1}
                    onClick={() => selectTrack(trackIndex + 1)}
                  >
                    Next
                    <SkipForward size={14} aria-hidden />
                  </button>
                </div>
              ) : null}

              <div className="mx-auto grid w-full grid-cols-[2.6rem_1fr_2.6rem] items-center gap-2 sm:w-[30%] lg:w-[25%]">
                <button
                  type="button"
                  className="inline-flex h-9 items-center justify-center rounded-md border border-slate-300 bg-slate-50 text-slate-900 shadow-sm transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900/85 dark:text-slate-100 dark:hover:border-sky-500/45 dark:hover:bg-slate-800"
                  title="Decrease speed"
                  disabled={!hasAudio || playbackRate <= MIN_PLAYBACK_RATE}
                  onClick={decreaseSpeed}
                >
                  <Minus size={14} aria-hidden />
                </button>
                <div className="inline-flex h-9 items-center justify-center rounded-md border border-sky-300 bg-sky-100/80 px-2 text-xs font-bold text-sky-900 dark:border-sky-500/45 dark:bg-sky-500/20 dark:text-sky-100">
                  {playbackRate.toFixed(2)}x
                </div>
                <button
                  type="button"
                  className="inline-flex h-9 items-center justify-center rounded-md border border-slate-300 bg-slate-50 text-slate-900 shadow-sm transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900/85 dark:text-slate-100 dark:hover:border-sky-500/45 dark:hover:bg-slate-800"
                  title="Increase speed"
                  disabled={!hasAudio || playbackRate >= MAX_PLAYBACK_RATE}
                  onClick={increaseSpeed}
                >
                  <Plus size={14} aria-hidden />
                </button>
              </div>
            </>
          ) : (
            <p className="rounded-md border border-dashed border-slate-300 bg-slate-50/75 px-3 py-2 text-xs font-semibold text-slate-700 dark:border-slate-600 dark:bg-slate-900/65 dark:text-slate-200">
              No lesson listening audio uploaded yet.
            </p>
          )}
        </>
      ) : null}
    </aside>
  );
}
