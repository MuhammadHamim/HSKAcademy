import { Pause, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@repo/utils";
import {
  getAudioState,
  playAudioOrTts,
  subscribeAudioState,
  type AudioState,
} from "@/lib/audio";

type AudioButtonProps = {
  audioUrl?: string;
  fallbackText: string;
  label?: string;
  className?: string;
};

export function AudioButton({
  audioUrl,
  fallbackText,
  label = "Play audio",
  className,
}: AudioButtonProps) {
  const [audioState, setAudioState] = useState<AudioState>(() =>
    getAudioState(),
  );

  useEffect(() => subscribeAudioState(setAudioState), []);

  const isAudioMatch =
    audioUrl && audioState.mode === "audio" && audioState.url === audioUrl;
  const isTtsMatch =
    !audioUrl &&
    audioState.mode === "tts" &&
    audioState.ttsText === fallbackText;
  const isPlaying = (isAudioMatch || isTtsMatch) && audioState.isPlaying;
  const Icon = isPlaying ? Pause : Play;
  const resolvedLabel = isPlaying ? "Pause audio" : label;

  return (
    <button
      type="button"
      className={cn(
        "inline-flex h-9 w-9 items-center justify-center rounded-md border border-stone-300 bg-white text-stone-700 shadow-sm transition-all duration-200 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 active:translate-y-0.5 cursor-pointer dark:border-border dark:bg-card dark:text-foreground dark:hover:border-amber-500/45 dark:hover:bg-amber-500/18 dark:hover:text-amber-300",
        className,
      )}
      title={resolvedLabel}
      aria-label={resolvedLabel}
      onClick={() => {
        void playAudioOrTts(audioUrl, fallbackText);
      }}
    >
      <Icon size={16} aria-hidden />
      <span className="sr-only">{resolvedLabel}</span>
    </button>
  );
}
