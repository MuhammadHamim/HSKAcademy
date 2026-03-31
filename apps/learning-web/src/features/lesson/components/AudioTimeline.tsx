import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { cn } from "@repo/utils";
import {
  getAudioState,
  prepareAudio,
  seekAudio,
  subscribeAudioState,
  type AudioState,
} from "@/lib/audio";

type AudioTimelineProps = {
  audioUrl?: string;
  className?: string;
};

type TimelinePreview = {
  percent: number;
  time: number;
};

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

export function AudioTimeline({ audioUrl, className }: AudioTimelineProps) {
  const [audioState, setAudioState] = useState<AudioState>(() =>
    getAudioState(),
  );
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [timelinePreview, setTimelinePreview] =
    useState<TimelinePreview | null>(null);
  const [cachedDuration, setCachedDuration] = useState(0);
  const timelineRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => subscribeAudioState(setAudioState), []);

  useEffect(() => {
    if (audioUrl) {
      prepareAudio(audioUrl);
    } else {
      setCachedDuration(0);
    }
  }, [audioUrl]);

  const isActive = audioState.mode === "audio" && audioState.url === audioUrl;
  const duration = isActive ? audioState.duration : cachedDuration;
  const currentTime = isActive ? audioState.currentTime : 0;

  useEffect(() => {
    if (isActive && audioState.duration) {
      setCachedDuration(audioState.duration);
    }
  }, [audioState.duration, isActive]);

  const progressPercent = useMemo(() => {
    if (!duration) {
      return 0;
    }

    return Math.min(100, Math.max(0, (currentTime / duration) * 100));
  }, [currentTime, duration]);

  const resolveTimelinePoint = (clientX: number) => {
    const timeline = timelineRef.current;
    if (!timeline) {
      return null;
    }

    if (!duration || duration <= 0) {
      return null;
    }

    const rect = timeline.getBoundingClientRect();
    if (rect.width <= 0) {
      return null;
    }

    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const time = ratio * duration;

    return {
      percent: ratio * 100,
      time,
    };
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

    if (audioUrl) {
      prepareAudio(audioUrl);
    }

    seekAudio(point.time);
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

  if (!audioUrl) {
    return null;
  }

  return (
    <div className={cn("grid min-w-0 gap-1.5", className)}>
      <div className="flex items-center justify-between text-[11px] font-semibold text-amber-800">
        <span>{formatClock(currentTime)}</span>
        <span>{formatClock(duration)}</span>
      </div>
      <button
        ref={timelineRef}
        type="button"
        className="relative block h-2.5 w-full cursor-pointer touch-none rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70 disabled:cursor-not-allowed"
        title="Click or drag to seek"
        aria-label="Audio timeline"
        disabled={!duration || duration <= 0}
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
    </div>
  );
}
