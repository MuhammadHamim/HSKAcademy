import { Link, useLocation } from "react-router";
import { Pause, Play, X } from "lucide-react";
import { toast } from "sonner";
import { useStoryAudioStore } from "./story-audio.store";

export function StoryAudioIsland() {
  const location = useLocation();
  const track = useStoryAudioStore((state) => state.track);
  const playing = useStoryAudioStore((state) => state.playing);
  const currentTime = useStoryAudioStore((state) => state.currentTime);
  const duration = useStoryAudioStore((state) => state.duration);
  const segmentIndex = useStoryAudioStore((state) => state.segmentIndex);
  const toggle = useStoryAudioStore((state) => state.toggle);
  const seek = useStoryAudioStore((state) => state.seek);
  const stop = useStoryAudioStore((state) => state.stop);

  if (!track || location.pathname === track.href.split("?")[0]) return null;

  return (
    <aside
      aria-label="Story audio player"
      className="story-audio-island fixed bottom-[5.6rem] left-3 right-3 z-[60] mx-auto w-auto max-w-lg rounded-xl border border-border/80 bg-card/95 p-2.5 shadow-xl backdrop-blur-xl sm:left-auto sm:right-5 sm:w-[min(24rem,calc(100vw-2rem))] lg:bottom-5"
    >
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          aria-label={playing ? "Pause story audio" : "Resume story audio"}
          onClick={() =>
            void toggle().catch(() => toast.error("Audio could not be played."))
          }
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"
        >
          {playing ? (
            <Pause size={15} fill="currentColor" />
          ) : (
            <Play size={15} fill="currentColor" />
          )}
        </button>
        <div className="min-w-0 flex-1">
          <Link
            to={track.href}
            className="block truncate text-sm font-bold hover:text-primary"
          >
            {track.chapterTitle}
          </Link>
          <p className="truncate text-xs text-muted-foreground">
            {track.storyTitle} · {track.chapterLabel} ·{" "}
            {track.urls.length > 1
              ? `Part ${segmentIndex + 1}/${track.urls.length} · `
              : ""}
            {playing ? "Playing in background" : "Paused"}
          </p>
        </div>
        <button
          type="button"
          aria-label="Stop and close story audio"
          onClick={stop}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground"
        >
          <X size={17} />
        </button>
      </div>
      <div className="mt-2 flex items-center gap-2 text-[10px] tabular-nums text-muted-foreground">
        <span>{formatTime(currentTime)}</span>
        <input
          type="range"
          aria-label="Seek story audio"
          aria-valuetext={`${formatTime(currentTime)} of ${formatTime(duration)}`}
          min="0"
          max={duration || 1}
          step="0.1"
          value={Math.min(currentTime, duration || currentTime)}
          onChange={(event) => seek(Number(event.target.value))}
          className="h-2 min-w-0 flex-1 cursor-pointer accent-primary"
        />
        <span>{formatTime(duration)}</span>
      </div>
      <style>{`@keyframes story-island-enter{from{opacity:0;transform:translateY(16px) scale(.97)}to{opacity:1;transform:translateY(0) scale(1)}}.story-audio-island{animation:story-island-enter .32s cubic-bezier(.2,.8,.2,1) both}`}</style>
    </aside>
  );
}

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}
