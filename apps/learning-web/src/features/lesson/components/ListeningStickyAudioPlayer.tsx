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
  audioUrl?: string;
  fallbackText: string;
};

const SEEK_SECONDS = 5;
const PLAYBACK_RATE_STEP = 0.25;
const MIN_PLAYBACK_RATE = 0.5;
const MAX_PLAYBACK_RATE = 2;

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

export function ListeningStickyAudioPlayer({
  audioUrl,
  fallbackText,
}: ListeningStickyAudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [timelinePreview, setTimelinePreview] = useState<{
    percent: number;
    time: number;
  } | null>(null);
  const timelineRef = useRef<HTMLButtonElement | null>(null);

  const hasAudio = Boolean(audioUrl);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }

    audio.playbackRate = playbackRate;
  }, [playbackRate]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }

    audio.pause();
    audio.currentTime = 0;
    audio.playbackRate = 1;

    setIsPlaying(false);
    setPlaybackRate(1);
    setCurrentTime(0);
    setDuration(0);
  }, [audioUrl]);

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
        setIsPlaying(false);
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

    const upperBound = Number.isFinite(audio.duration)
      ? audio.duration
      : duration;

    if (!Number.isFinite(upperBound) || upperBound <= 0) {
      audio.currentTime = 0;
      setCurrentTime(0);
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

    const upperBound = Number.isFinite(duration) ? duration : 0;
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

  return (
    <aside className="grid gap-3 rounded-md border border-amber-200 bg-linear-to-br from-amber-50/85 to-orange-50/85 p-4 shadow-sm">
      <div className="grid gap-1">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-amber-800">
          Lesson Listening Audio
        </p>
        <p className="text-sm font-bold text-amber-950">{fallbackText}</p>
        <p className="text-xs text-amber-700">
          Keep practicing while solving listening exercises.
        </p>
      </div>

      <audio
        ref={audioRef}
        src={audioUrl ?? undefined}
        preload="metadata"
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
        onLoadedMetadata={(event) => {
          const nextDuration = Number.isFinite(event.currentTarget.duration)
            ? event.currentTarget.duration
            : 0;
          setDuration(nextDuration);
        }}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
        onTimeUpdate={(event) => {
          setCurrentTime(event.currentTarget.currentTime || 0);
        }}
      />

      {hasAudio ? (
        <>
          <div className="flex items-center justify-between text-xs font-semibold text-amber-800">
            <span>{formatClock(currentTime)}</span>
            <span>{formatClock(duration)}</span>
          </div>

          <button
            ref={timelineRef}
            type="button"
            className="relative block h-2.5 w-full cursor-pointer touch-none rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70 disabled:cursor-not-allowed"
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
                className="pointer-events-none absolute -top-7 z-10 -translate-x-1/2 rounded-md border border-amber-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-amber-900 shadow-sm"
                style={{ left: `${timelinePreview.percent}%` }}
              >
                {formatClock(timelinePreview.time)}
              </span>
            ) : null}
            <span className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-amber-200/70">
              <span
                className="block h-full bg-amber-600 transition-[width] duration-150"
                style={{ width: `${progressPercent}%` }}
              />
            </span>
            <span
              className="pointer-events-none absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-amber-700 bg-white shadow-sm"
              style={{ left: `${progressPercent}%` }}
            />
          </button>

          <div className="grid grid-cols-4 gap-2">
            <button
              type="button"
              className="inline-flex h-9 items-center justify-center rounded-md border border-amber-300 bg-white text-amber-900 shadow-sm transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
              title="Backward 5 seconds"
              disabled={!hasAudio}
              onClick={() => seekBy(-SEEK_SECONDS)}
            >
              <SkipBack size={14} aria-hidden />
            </button>
            <button
              type="button"
              className="inline-flex h-9 items-center justify-center rounded-md border border-amber-300 bg-white text-amber-900 shadow-sm transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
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
              className="inline-flex h-9 items-center justify-center rounded-md border border-amber-300 bg-white text-amber-900 shadow-sm transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
              title="Stop"
              disabled={!hasAudio}
              onClick={stopPlayback}
            >
              <Square size={14} aria-hidden />
            </button>
            <button
              type="button"
              className="inline-flex h-9 items-center justify-center rounded-md border border-amber-300 bg-white text-amber-900 shadow-sm transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
              title="Forward 5 seconds"
              disabled={!hasAudio}
              onClick={() => seekBy(SEEK_SECONDS)}
            >
              <SkipForward size={14} aria-hidden />
            </button>
          </div>

          <div className="grid grid-cols-[2.6rem_1fr_2.6rem] items-center gap-2">
            <button
              type="button"
              className="inline-flex h-9 items-center justify-center rounded-md border border-amber-300 bg-white text-amber-900 shadow-sm transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
              title="Decrease speed"
              disabled={!hasAudio || playbackRate <= MIN_PLAYBACK_RATE}
              onClick={decreaseSpeed}
            >
              <Minus size={14} aria-hidden />
            </button>
            <div className="inline-flex h-9 items-center justify-center rounded-md border border-amber-300 bg-amber-100/80 px-2 text-xs font-bold text-amber-900">
              {playbackRate.toFixed(2)}x
            </div>
            <button
              type="button"
              className="inline-flex h-9 items-center justify-center rounded-md border border-amber-300 bg-white text-amber-900 shadow-sm transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
              title="Increase speed"
              disabled={!hasAudio || playbackRate >= MAX_PLAYBACK_RATE}
              onClick={increaseSpeed}
            >
              <Plus size={14} aria-hidden />
            </button>
          </div>
        </>
      ) : (
        <p className="rounded-md border border-dashed border-amber-300 bg-white/70 px-3 py-2 text-xs font-semibold text-amber-800">
          No lesson listening audio uploaded yet.
        </p>
      )}
    </aside>
  );
}
