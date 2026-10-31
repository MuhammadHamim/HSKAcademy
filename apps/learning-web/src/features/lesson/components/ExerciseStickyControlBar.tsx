import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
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
  onChange: (value: number) => void;
};

type ExerciseStickyControlBarProps = {
  floating?: boolean;
  toggles: ExerciseStickyToggleItem[];
  textSizeControl?: ExerciseStickyTextSizeControl;
  showAudioControl?: boolean;
  isAudioPlaying?: boolean;
  isAudioDisabled?: boolean;
  audioLabel?: string;
  onToggleAudio?: () => void;
};

function resolveCompactToggleLabel(label: string): string {
  const normalized = label.trim().toLowerCase();

  if (normalized === "question") return "Q";
  if (normalized === "passage") return "Pass";
  if (normalized === "sentence") return "Sent";
  if (normalized === "pinyin" || normalized === "smart pinyin") return "Py";
  if (normalized === "tone colors") return "Tone";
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
        "inline-flex h-3 w-3 items-center justify-center rounded-full border text-[9px] leading-none sm:h-3.5 sm:w-3.5 sm:text-[10px]",
        checked
          ? "border-white bg-white text-stone-950 dark:border-stone-950 dark:bg-stone-950 dark:text-white"
          : mixed
            ? "border-current/60 bg-current/10 text-current"
            : "border-current/30 bg-transparent text-transparent",
      ].join(" ")}
    >
      {checked ? "✓" : mixed ? "−" : ""}
    </span>
  );
}

export function ExerciseStickyControlBar({
  floating = false,
  toggles,
  textSizeControl,
  showAudioControl = false,
  isAudioPlaying = false,
  isAudioDisabled = true,
  audioLabel = "lesson audio",
  onToggleAudio,
}: ExerciseStickyControlBarProps) {
  const [showTextSizeSlider, setShowTextSizeSlider] = useState(false);
  const textSizeButtonRef = useRef<HTMLButtonElement | null>(null);
  const textSizePopoverRef = useRef<HTMLDivElement | null>(null);
  const [textSizePopoverPosition, setTextSizePopoverPosition] = useState<{
    top: number;
    left: number;
  } | null>(null);

  useLayoutEffect(() => {
    if (!showTextSizeSlider) return;

    const updatePopoverPosition = () => {
      const button = textSizeButtonRef.current;
      const popover = textSizePopoverRef.current;
      if (!button || !popover) return;

      const buttonBounds = button.getBoundingClientRect();
      const popoverBounds = popover.getBoundingClientRect();
      const margin = 8;
      const gap = 6;
      const left = Math.min(
        Math.max(margin, buttonBounds.right - popoverBounds.width),
        window.innerWidth - popoverBounds.width - margin,
      );
      const top =
        buttonBounds.bottom + popoverBounds.height + gap <=
        window.innerHeight - margin
          ? buttonBounds.bottom + gap
          : Math.max(margin, buttonBounds.top - popoverBounds.height - gap);

      setTextSizePopoverPosition({
        top,
        left,
      });
    };

    updatePopoverPosition();
    window.addEventListener("scroll", updatePopoverPosition, true);
    window.addEventListener("resize", updatePopoverPosition);

    return () => {
      window.removeEventListener("scroll", updatePopoverPosition, true);
      window.removeEventListener("resize", updatePopoverPosition);
    };
  }, [showTextSizeSlider]);

  const toggleTextSizeSlider = () => {
    setShowTextSizeSlider((visible) => !visible);
    setTextSizePopoverPosition(null);
  };

  if (toggles.length === 0 && !showAudioControl && !textSizeControl) {
    return null;
  }

  return (
    <div
      className={
        floating
          ? "fixed left-1/2 top-19 z-[55] w-fit max-w-[calc(100vw-1rem)] -translate-x-1/2 sm:top-20"
          : "sticky top-19 z-50 w-full min-w-0 sm:top-20"
      }
    >
      <div className="scrollbar-none mx-auto w-fit max-w-full overflow-x-auto overscroll-x-contain rounded-full">
        <div className="pointer-events-auto flex min-w-max items-center gap-1 rounded-full border border-border/60 bg-gradient-to-br from-primary/20 via-card/65 to-card/45 p-1 shadow-[0_8px_24px_-12px_rgba(15,23,42,0.38),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-2xl touch-pan-x dark:shadow-[0_8px_24px_-12px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.12)] sm:gap-1.5 sm:p-1.5">
          {showAudioControl ? (
            <button
              type="button"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-sky-300/80 bg-sky-50 text-sky-800 shadow-sm transition duration-200 hover:-translate-y-px hover:bg-sky-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:border-sky-400/35 dark:bg-sky-400/12 dark:text-sky-200 dark:hover:bg-sky-400/20 dark:focus-visible:ring-offset-stone-950 sm:h-7 sm:w-7"
              onClick={() => {
                onToggleAudio?.();
              }}
              disabled={isAudioDisabled}
              aria-label={
                isAudioPlaying ? `Pause ${audioLabel}` : `Play ${audioLabel}`
              }
              title={
                isAudioPlaying ? `Pause ${audioLabel}` : `Play ${audioLabel}`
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
            <div>
              <button
                type="button"
                ref={textSizeButtonRef}
                className="inline-flex h-7 shrink-0 select-none items-center gap-1.5 rounded-full border border-stone-200/90 bg-stone-100/90 px-3 text-xs font-semibold text-stone-700 shadow-sm transition duration-200 hover:-translate-y-px hover:border-stone-300 hover:bg-white hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2 dark:border-white/10 dark:bg-white/8 dark:text-stone-100 dark:hover:border-white/20 dark:hover:bg-white/12 dark:focus-visible:ring-offset-stone-950"
                onClick={toggleTextSizeSlider}
                aria-expanded={showTextSizeSlider}
                aria-controls="exercise-text-size-slider"
                aria-label={`Exercise text size: ${textSizeControl.value}px`}
              >
                A<span aria-hidden="true">+</span>
              </button>
              {typeof document !== "undefined"
                ? createPortal(
                    <div
                      id="exercise-text-size-slider"
                      className={[
                        "fixed z-[60] origin-top-right rounded-2xl border border-stone-200/90 bg-white/95 p-2.5 shadow-xl backdrop-blur-xl transition-all dark:border-white/15 dark:bg-stone-950/95",
                        showTextSizeSlider && textSizePopoverPosition
                          ? "translate-y-0 scale-100 opacity-100"
                          : "pointer-events-none -translate-y-1 scale-95 opacity-0",
                      ].join(" ")}
                      ref={textSizePopoverRef}
                      style={
                        textSizePopoverPosition
                          ? {
                              top: textSizePopoverPosition.top,
                              left: textSizePopoverPosition.left,
                            }
                          : { top: -10000, left: -10000 }
                      }
                    >
                      <label className="flex items-center gap-2 text-xs font-semibold text-stone-700 dark:text-foreground">
                        <span aria-hidden="true">A</span>
                        <input
                          type="range"
                          min={textSizeControl.min}
                          max={textSizeControl.max}
                          step={1}
                          value={textSizeControl.value}
                          onChange={(event) => {
                            textSizeControl.onChange(
                              Number(event.target.value),
                            );
                          }}
                          aria-label="Exercise text size"
                          title={`Text size: ${textSizeControl.value}px`}
                          className="h-1.5 w-32 cursor-pointer accent-primary"
                        />
                        <span aria-hidden="true" className="text-sm">
                          A
                        </span>
                        <span className="sr-only">
                          Exercise text size: {textSizeControl.value}px
                        </span>
                      </label>
                    </div>,
                    document.body,
                  )
                : null}
            </div>
          ) : null}

          {toggles.map((toggle) => (
            <button
              type="button"
              key={toggle.id}
              className={[
                "inline-flex h-7 shrink-0 select-none items-center gap-1.5 rounded-full border px-3 text-xs font-semibold tracking-[-0.01em] transition duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2 active:scale-[0.97] dark:focus-visible:ring-offset-stone-950",
                toggle.checked
                  ? "border-stone-950 bg-stone-950 text-white shadow-[0_3px_10px_-4px_rgba(15,23,42,0.65),inset_0_1px_0_rgba(255,255,255,0.18)] hover:-translate-y-px hover:bg-stone-800 dark:border-white dark:bg-white dark:text-stone-950 dark:shadow-[0_3px_12px_-4px_rgba(255,255,255,0.35)] dark:hover:bg-stone-200"
                  : "border-transparent bg-transparent text-stone-600 hover:border-stone-200/80 hover:bg-white/90 hover:text-stone-950 hover:shadow-sm dark:text-stone-300 dark:hover:border-white/10 dark:hover:bg-white/10 dark:hover:text-white",
              ].join(" ")}
              aria-pressed={toggle.checked}
              onClick={toggle.onToggle}
            >
              <ToggleIndicator
                checked={toggle.checked}
                mixed={Boolean(toggle.mixed)}
              />
              <span className="hidden min-[360px]:inline">{toggle.label}</span>
              <span className="min-[360px]:hidden">
                {resolveCompactToggleLabel(toggle.label)}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
