import { Volume2 } from "lucide-react";
import { cn } from "@repo/utils";
import { playAudioOrTts } from "@/lib/audio";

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
  return (
    <button
      type="button"
      className={cn(
        "inline-flex h-9 w-9 items-center justify-center rounded-md border border-stone-300 bg-white text-stone-700 shadow-sm transition-all duration-200 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 active:translate-y-0.5 cursor-pointer",
        className,
      )}
      title={label}
      aria-label={label}
      onClick={() => {
        void playAudioOrTts(audioUrl, fallbackText);
      }}
    >
      <Volume2 size={15} aria-hidden />
      <span className="sr-only">{label}</span>
    </button>
  );
}
