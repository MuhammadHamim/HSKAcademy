import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { gsap } from "gsap";
import { House, LogOut, Pause, Play, Timer, X } from "lucide-react";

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
  timer?: {
    label: string;
    value: string;
    progressPercent: number;
    critical?: boolean;
    durationLabel?: string;
  };
  onExit?: () => void;
  audioPlayer?: ReactNode;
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
  timer,
  onExit,
  audioPlayer,
  textSizeControl,
  showAudioControl = false,
  isAudioPlaying = false,
  isAudioDisabled = true,
  audioLabel = "lesson audio",
  onToggleAudio,
}: ExerciseStickyControlBarProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [showTextSizeSlider, setShowTextSizeSlider] = useState(false);
  const [interactionVersion, setInteractionVersion] = useState(0);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const contentInnerRef = useRef<HTMLDivElement | null>(null);
  const isPointerOverRef = useRef(false);
  const isMouseInteractionRef = useRef(false);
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
  }, [isExpanded, showTextSizeSlider]);

  const toggleTextSizeSlider = () => {
    setShowTextSizeSlider((visible) => !visible);
  };

  useEffect(() => {
    if (!isExpanded) {
      setShowTextSizeSlider(false);
      setTextSizePopoverPosition(null);
    }
  }, [isExpanded]);

  useLayoutEffect(() => {
    const popover = textSizePopoverRef.current;
    if (!popover || !textSizePopoverPosition) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const timeline = gsap.timeline({
      defaults: {
        duration: reducedMotion ? 0 : 0.3,
        ease: "power3.out",
      },
    });

    if (showTextSizeSlider) {
      gsap.set(popover, {
        transformOrigin: "top right",
        pointerEvents: "auto",
      });
      timeline.fromTo(
        popover,
        { autoAlpha: 0, scale: 0.86, y: -8 },
        { autoAlpha: 1, scale: 1, y: 0, ease: "back.out(1.12)" },
      );
    } else {
      timeline.to(popover, {
        autoAlpha: 0,
        scale: 0.9,
        y: -6,
        pointerEvents: "none",
        ease: "power2.in",
        onComplete: () => setTextSizePopoverPosition(null),
      });
    }

    return () => {
      timeline.kill();
    };
  }, [showTextSizeSlider, textSizePopoverPosition]);

  useLayoutEffect(() => {
    const shell = shellRef.current;
    const content = contentRef.current;
    const contentInner = contentInnerRef.current;
    if (!shell || !content || !contentInner) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const expandedWidth = Math.min(
      Math.max(contentInner.scrollWidth + 8, 128),
      window.innerWidth - 16,
    );
    const timeline = gsap.timeline({
      defaults: {
        duration: reducedMotion ? 0 : 0.34,
        ease: "power3.out",
      },
    });

    timeline
      .to(
        shell,
        {
          width: isExpanded ? expandedWidth : 108,
          scale: isExpanded ? 1 : 0.96,
          duration: reducedMotion ? 0 : 0.38,
          ease: isExpanded ? "back.out(1.08)" : "power2.inOut",
        },
        0,
      )
      .to(
        content,
        {
          autoAlpha: isExpanded ? 1 : 0,
          y: isExpanded ? 0 : -4,
          duration: reducedMotion ? 0 : 0.18,
          ease: "power2.out",
        },
        isExpanded ? "<0.06" : 0,
      );

    return () => {
      timeline.kill();
    };
  }, [isExpanded]);

  useEffect(() => {
    if (!isExpanded) return;

    const collapseTimer = window.setTimeout(() => {
      if (isPointerOverRef.current && isMouseInteractionRef.current) return;
      setIsExpanded(false);
      setShowTextSizeSlider(false);
    }, 4200);

    return () => window.clearTimeout(collapseTimer);
  }, [interactionVersion, isExpanded]);

  if (toggles.length === 0 && !timer && !showAudioControl && !textSizeControl) {
    return null;
  }

  return (
    <div
      style={
        floating
          ? { top: "calc(env(safe-area-inset-top) + 4.75rem)" }
          : undefined
      }
      className={
        floating
          ? "fixed left-1/2 z-[55] -translate-x-1/2 lg:left-[calc(17rem+((100vw-17rem)/2))]"
          : "sticky top-19 z-50 flex w-full min-w-0 justify-center sm:top-20"
      }
    >
      <div
        ref={shellRef}
        className={[
          "relative h-12 w-[108px] max-w-[calc(100vw-1rem)] overflow-hidden rounded-full border border-border/60 bg-gradient-to-br from-primary/25 via-card/85 to-card/65 shadow-[0_8px_24px_-12px_rgba(15,23,42,0.45),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-2xl dark:shadow-[0_8px_24px_-12px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.12)]",
        ].join(" ")}
        onPointerEnter={(event) => {
          if (event.pointerType !== "mouse") return;
          isMouseInteractionRef.current = true;
          isPointerOverRef.current = true;
          setInteractionVersion((value) => value + 1);
          setIsExpanded(true);
        }}
        onPointerLeave={(event) => {
          if (event.pointerType !== "mouse") return;
          isPointerOverRef.current = false;
          window.setTimeout(() => {
            if (!isPointerOverRef.current) setIsExpanded(false);
          }, 520);
        }}
        onFocusCapture={() => setInteractionVersion((value) => value + 1)}
        onPointerDown={(event) => {
          if (event.pointerType === "touch") {
            isMouseInteractionRef.current = false;
            setIsExpanded((expanded) => !expanded);
          }
          setInteractionVersion((value) => value + 1);
        }}
      >
        {!isExpanded ? (
          <button
            type="button"
            className="relative grid h-12 w-full place-items-center text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-inset"
            aria-label="Open exercise controls"
            title="Exercise controls"
            onClick={() => {
              if (!isMouseInteractionRef.current) setIsExpanded(true);
            }}
          >
            <span className="absolute inset-1 animate-ping rounded-full bg-primary/15 motion-reduce:animate-none" />
            <span className="relative flex items-center gap-1.5">
              {timer ? (
                <>
                  <Timer size={14} strokeWidth={2.5} />
                  <span
                    className={[
                      "text-[11px] font-black tabular-nums tracking-tight",
                      timer.critical ? "text-rose-600 dark:text-rose-400" : "",
                    ].join(" ")}
                  >
                    {timer.value}
                  </span>
                </>
              ) : (
                <>
                  <House size={14} strokeWidth={2.5} />
                  <span className="flex h-2.5 items-end gap-px" aria-hidden="true">
                    {[3, 5, 7, 4, 6].map((height, index) => (
                      <span
                        key={index}
                        className="w-0.5 animate-pulse rounded-full bg-primary motion-reduce:animate-none"
                        style={{ height }}
                      />
                    ))}
                  </span>
                  <span className="text-[10px] font-bold tracking-wide">Controls</span>
                </>
              )}
            </span>
          </button>
        ) : null}

        <div
          ref={contentRef}
          className={[
            "scrollbar-none flex h-full w-full min-w-0 items-center overflow-x-auto overscroll-x-contain p-1 touch-pan-x sm:p-1.5",
            isExpanded ? "" : "pointer-events-none absolute inset-0 opacity-0",
          ].join(" ")}
          onPointerDown={(event) => event.stopPropagation()}
          onFocusCapture={() => setInteractionVersion((value) => value + 1)}
        >
          <div
            ref={contentInnerRef}
            className="flex w-max min-w-full shrink-0 items-center justify-start gap-1 sm:justify-center sm:gap-1.5"
          >
          {timer ? (
            <div className="flex min-w-28 shrink-0 items-center gap-2 rounded-full border border-lime-200/80 bg-lime-50/80 px-2.5 py-1 dark:border-lime-400/25 dark:bg-lime-500/10">
              <Timer
                size={14}
                aria-hidden
                className={timer.critical ? "text-rose-600 dark:text-rose-400" : "text-lime-700 dark:text-lime-300"}
              />
              <div className="min-w-0">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-lime-700 dark:text-lime-300">
                    {timer.label}
                  </span>
                  {timer.durationLabel ? (
                    <span className="text-[9px] font-semibold text-muted-foreground">
                      {timer.durationLabel}
                    </span>
                  ) : null}
                </div>
                <span
                  role="timer"
                  aria-live="assertive"
                  className={[
                    "block text-lg font-black leading-none tabular-nums",
                    timer.critical ? "text-rose-600 dark:text-rose-400" : "text-foreground",
                  ].join(" ")}
                >
                  {timer.value}
                </span>
                <span className="mt-1 block h-1 overflow-hidden rounded-full bg-stone-200/80 dark:bg-white/10">
                  <span
                    className={[
                      "block h-full rounded-full transition-[width] duration-300 ease-linear",
                      timer.critical ? "bg-rose-500" : "bg-linear-to-r from-lime-500 to-amber-400",
                    ].join(" ")}
                    style={{ width: `${timer.progressPercent}%` }}
                  />
                </span>
              </div>
            </div>
          ) : null}
          {timer ? audioPlayer : null}
          {onExit ? (
            <button
              type="button"
              className="inline-flex h-7 shrink-0 items-center justify-center gap-1.5 rounded-full border border-red-200 bg-red-50/80 px-2.5 text-[10px] font-bold uppercase tracking-[0.08em] text-red-600 shadow-sm transition hover:border-red-300 hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/60 dark:border-red-400/30 dark:bg-red-500/10 dark:text-red-200 dark:hover:bg-red-500/20"
              aria-label="Exit exam"
              title="Exit exam"
              onClick={onExit}
            >
              <LogOut size={12} aria-hidden />
              Exit
            </button>
          ) : null}
          <button
            type="button"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border/70 bg-card/80 text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            aria-label="Collapse exercise controls"
            onClick={() => {
              setIsExpanded(false);
              setShowTextSizeSlider(false);
            }}
          >
            <X size={13} aria-hidden />
          </button>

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

          {!timer && textSizeControl ? (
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
              {typeof document !== "undefined" && isExpanded
                ? createPortal(
                    <div
                      id="exercise-text-size-slider"
                      className={[
                        "fixed z-[60] rounded-2xl border border-stone-200/90 bg-white/95 p-2.5 shadow-xl backdrop-blur-xl dark:border-white/15 dark:bg-stone-950/95",
                        showTextSizeSlider ? "" : "pointer-events-none",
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

          {!timer
            ? toggles.map((toggle) => (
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
              ))
            : null}
          </div>
        </div>
      </div>
    </div>
  );
}
