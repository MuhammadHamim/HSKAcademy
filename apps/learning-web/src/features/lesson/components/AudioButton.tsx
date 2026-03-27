import { playAudioOrTts } from "@/lib/audio";

type AudioButtonProps = {
  audioUrl?: string;
  fallbackText: string;
  label?: string;
};

export function AudioButton({
  audioUrl,
  fallbackText,
  label = "Play Audio",
}: AudioButtonProps) {
  return (
    <button
      type="button"
      className="button ghost"
      onClick={() => {
        void playAudioOrTts(audioUrl, fallbackText);
      }}
    >
      {label}
    </button>
  );
}
