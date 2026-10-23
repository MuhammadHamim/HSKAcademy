import { Pause, Play } from "lucide-react";

export type ExerciseStickyToggleItem = {
  id: string;
  label: string;
  checked: boolean;
  mixed?: boolean;
  onToggle: () => void;
};

export type ExerciseStickyTextSizeControl = {
  value: number;
  min: number;
  max: number;
  label: string;
  onChange: (value: number) => void;
};

type ExerciseStickyControlBarProps = {
  toggles: ExerciseStickyToggleItem[];
  textSizeControl?: ExerciseStickyTextSizeControl;
  showAudioControl?: boolean;
  isAudioPlaying?: boolean;
  isAudioDisabled?: boolean;
  onToggleAudio?: () => void;
};

function resolveCompactToggleLabel(label: string): string {
  const normalized = label.trim().toLowerCase();

  if (normalized === "question") return "Q";
  if (normalized === "passage") return "Pass";
  if (normalized === "sentence") return "Sent";
  if (normalized === "pinyin") return "Py";
  if (normalized === "english") return "Eng";
  if (normalized === "answers") return "Ans";

  return label;
}

function ToggleIndicator({
  checked,
  mixed,
}: {
  checked: boolean;
  mixed: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={[
        "inline-flex h-3 w-3 items-center justify-center rounded-sm border text-[9px] leading-none sm:h-3.5 sm:w-3.5 sm:text-[10px]",
        checked
          ? "border-primary bg-primary text-primary-foreground"
          : mixed
            ? "border-primary/55 bg-primary/15 text-primary"
            : "border-stone-400 bg-white text-transparent dark:border-stone-500 dark:bg-stone-900",
      ].join(" ")}
    >
      {checked ? "✓" : mixed ? "−" : ""}
    </span>
  );
}

export function ExerciseStickyControlBar({
  toggles,
  textSizeControl,
  showAudioControl = false,
  isAudioPlaying = false,
  isAudioDisabled = true,
  onToggleAudio,
}: ExerciseStickyControlBarProps) {
  if (toggles.length === 0 && !showAudioControl && !textSizeControl) {
    return null;
  }

  return (
    <div className="sticky top-17 z-50 sm:top-18">
      <div className="mx-auto w-fit max-w-[calc(100vw-0.5rem)] overflow-x-auto overscroll-x-contain rounded-md [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
        <div className="pointer-events-auto flex min-w-max items-center gap-1 rounded-md border border-stone-200/90 bg-white/95 px-1 py-1 shadow-sm backdrop-blur supports-backdrop-filter:bg-white/88 touch-pan-x dark:border-border dark:bg-card/95 dark:supports-backdrop-filter:bg-card/88 sm:px-1.5">
          {showAudioControl ? (
            <button
              type="button"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-sky-300 bg-sky-50 text-sky-800 transition-colors hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-sky-500/45 dark:bg-sky-500/16 dark:text-sky-200 dark:hover:bg-sky-500/25 sm:h-7 sm:w-7"
              onClick={() => {
                onToggleAudio?.();
              }}
              disabled={isAudioDisabled}
              aria-label={
                isAudioPlaying ? "Pause lesson audio" : "Play lesson audio"
              }
              title={
                isAudioPlaying ? "Pause lesson audio" : "Play lesson audio"
              }
            >
              {isAudioPlaying ? (
                <Pause size={12} aria-hidden />
              ) : (
                <Play size={12} aria-hidden />
              )}
            </button>
          ) : null}

          {textSizeControl ? (
            <label className="inline-flex h-6 select-none items-center gap-1 rounded-md border border-stone-200 bg-stone-100 px-1.5 text-[9px] font-medium text-stone-700 dark:border-border dark:bg-muted dark:text-foreground sm:h-7 sm:gap-1.5 sm:px-2 sm:text-[10px]">
              <span aria-hidden="true" className="font-bold">A</span>
              <input
                type="range"
                min={textSizeControl.min}
                max={textSizeControl.max}
                step={1}
                value={textSizeControl.value}
                onChange={(event) => {
                  textSizeControl.onChange(Number(event.target.value));
                }}
                aria-label="Exercise text size"
                title={`Text size: ${textSizeControl.label}`}
                className="h-1.5 w-16 cursor-pointer accent-primary sm:w-20"
              />
              <span aria-hidden="true" className="text-[11px] font-bold sm:text-xs">A</span>
              <span className="sr-only">{textSizeControl.label}</span>
            </label>
          ) : null}

          {toggles.map((toggle) => (
            <button
              type="button"
              key={toggle.id}
              className={[
                "inline-flex h-6 select-none items-center gap-0.5 rounded-md border px-1.5 text-[9px] font-medium transition-colors sm:h-7 sm:gap-1 sm:px-2 sm:text-[10px]",
                toggle.checked
                  ? "border-primary/45 bg-primary/12 text-primary dark:border-primary/55 dark:bg-primary/22 dark:text-primary-foreground"
                  : "border-stone-200 bg-stone-100 text-stone-700 hover:border-primary/35 hover:bg-primary/10 hover:text-primary dark:border-border dark:bg-muted dark:text-foreground dark:hover:border-primary/45 dark:hover:bg-primary/16",
              ].join(" ")}
              aria-pressed={toggle.checked}
              onClick={toggle.onToggle}
            >
              <ToggleIndicator
                checked={toggle.checked}
                mixed={Boolean(toggle.mixed)}
              />
              <span className="max-[429px]:hidden">{toggle.label}</span>
              <span className="hidden max-[429px]:inline">
                {resolveCompactToggleLabel(toggle.label)}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
