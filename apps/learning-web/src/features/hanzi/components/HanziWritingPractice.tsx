import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HelpCircle, PencilLine, RefreshCcw } from "lucide-react";
import { toLowercasePinyin } from "@/lib/pinyin";
import { useTheme } from "@/app/theme/useTheme";

type HanziWriterAnimationOptions = {
  duration?: number;
  onComplete?: () => void;
};

type HanziQuizStrokeEvent = {
  strokeNum: number;
  strokesRemaining: number;
  isBackwards: boolean;
};

type HanziWriterQuizOptions = {
  quizStartStrokeNum?: number;
  leniency?: number;
  averageDistanceThreshold?: number;
  showHintAfterMisses?: number | false;
  drawingFadeDuration?: number;
  highlightOnComplete?: boolean;
  onMistake?: (event: HanziQuizStrokeEvent) => void;
  onCorrectStroke?: (event: HanziQuizStrokeEvent) => void;
  onComplete?: () => void;
};

type HanziWriterInstance = {
  animateCharacter: (
    options?: HanziWriterAnimationOptions,
  ) => Promise<void> | void;
  showCharacter: (
    options?: HanziWriterAnimationOptions,
  ) => Promise<void> | void;
  hideCharacter: (
    options?: HanziWriterAnimationOptions,
  ) => Promise<void> | void;
  showOutline: (options?: HanziWriterAnimationOptions) => Promise<void> | void;
  hideOutline: (options?: HanziWriterAnimationOptions) => Promise<void> | void;
  highlightStroke: (
    strokeNum: number,
    options?: HanziWriterAnimationOptions,
  ) => Promise<void> | void;
  quiz: (options?: HanziWriterQuizOptions) => Promise<void> | void;
  cancelQuiz: () => void;
};

type HanziWriterModule = {
  default: {
    create: (
      target: HTMLElement,
      character: string,
      options: Record<string, unknown>,
    ) => HanziWriterInstance;
  };
};

type HanziWritingPracticeProps = {
  char: string;
  pinyin?: string;
  radical?: string;
  strokeCount?: number;
  size?: "sm" | "md" | "lg";
};

type Mode = "watch" | "practice";

type HanziWriterPalette = {
  outlineColor: string;
  strokeColor: string;
  drawingColor: string;
  radicalColor: string;
  highlightColor: string;
};

export function HanziWritingPractice({
  char,
  pinyin,
  strokeCount,
  size = "md",
}: HanziWritingPracticeProps) {
  const { resolvedTheme } = useTheme();
  const writerContainerRef = useRef<HTMLDivElement | null>(null);
  const writerRef = useRef<HanziWriterInstance | null>(null);
  const expectedStrokeRef = useRef(1);

  const [writerReady, setWriterReady] = useState(true);
  const [mode, setMode] = useState<Mode>("watch");
  const [showCharacterGuide, setShowCharacterGuide] = useState(false);
  const [expectedStroke, setExpectedStroke] = useState(1);
  const [totalStrokes, setTotalStrokes] = useState<number | null>(
    strokeCount ?? null,
  );
  const [statusText, setStatusText] = useState(
    "Watch stroke order, then tap Practice.",
  );
  const [isComplete, setIsComplete] = useState(false);

  useEffect(() => {
    expectedStrokeRef.current = expectedStroke;
  }, [expectedStroke]);

  const sizeConfig = useMemo(() => {
    if (size === "sm") {
      return {
        className: "h-48 w-48",
        px: 192,
        padding: 6,
        drawingWidth: 9,
      };
    }

    if (size === "lg") {
      return {
        className: "h-64 w-64",
        px: 260,
        padding: 8,
        drawingWidth: 11,
      };
    }

    return {
      className: "h-56 w-56",
      px: 220,
      padding: 10,
      drawingWidth: 10,
    };
  }, [size]);

  const writerPalette = useMemo<HanziWriterPalette>(
    () =>
      resolvedTheme === "dark"
        ? {
            outlineColor: "#334155",
            strokeColor: "#f59e0b",
            drawingColor: "#38bdf8",
            radicalColor: "#22d3ee",
            highlightColor: "#a78bfa",
          }
        : {
            outlineColor: "#cbd5e1",
            strokeColor: "#dc2626",
            drawingColor: "#0369a1",
            radicalColor: "#7c3aed",
            highlightColor: "#0ea5e9",
          },
    [resolvedTheme],
  );

  const startWatchMode = useCallback(() => {
    const writer = writerRef.current;
    if (!writer) {
      return;
    }

    writer.cancelQuiz();
    setMode("watch");
    setShowCharacterGuide(false);
    setExpectedStroke(1);
    setIsComplete(false);
    setStatusText("Watch stroke order, then tap Practice.");

    void writer.showOutline({ duration: 80 });
    void writer.showCharacter({ duration: 80 });
    void writer.animateCharacter();
  }, []);

  const startPracticeMode = useCallback((startStrokeIndex = 0) => {
    const writer = writerRef.current;
    if (!writer) {
      return;
    }

    const firstStroke = Math.max(0, startStrokeIndex) + 1;
    setMode("practice");
    setShowCharacterGuide(false);
    setExpectedStroke(firstStroke);
    setIsComplete(false);
    setStatusText(`Draw stroke ${firstStroke}.`);

    writer.cancelQuiz();

    // No shadow or outline in practice mode: only user drawing is visible.
    void writer.hideCharacter({ duration: 80 });
    void writer.hideOutline({ duration: 80 });

    void writer.quiz({
      quizStartStrokeNum: Math.max(0, startStrokeIndex),
      leniency: 1.1,
      averageDistanceThreshold: 360,
      showHintAfterMisses: false,
      highlightOnComplete: false,
      // Keep user writing visible instead of fading quickly.
      drawingFadeDuration: 600000,
      onMistake: (payload) => {
        const strokeNum = payload.strokeNum + 1;
        const strokesInCharacter =
          payload.strokeNum + payload.strokesRemaining + 1;
        setTotalStrokes(strokesInCharacter);
        setExpectedStroke(strokeNum);

        if (payload.isBackwards) {
          setStatusText(`Stroke ${strokeNum} direction is off. Try again.`);
          return;
        }

        setStatusText(`Stroke ${strokeNum} is not right yet. Try again.`);
      },
      onCorrectStroke: (payload) => {
        const strokeNum = payload.strokeNum + 1;
        const strokesInCharacter =
          payload.strokeNum + payload.strokesRemaining + 1;
        setTotalStrokes(strokesInCharacter);
        setExpectedStroke(Math.min(strokesInCharacter, strokeNum + 1));
        setStatusText(`Stroke ${strokeNum} accepted.`);
      },
      onComplete: () => {
        setIsComplete(true);
        setStatusText("Great. Character complete.");

        // Keep practice board clean unless learner explicitly asks to show character.
        void writer.hideCharacter({ duration: 80 });
        void writer.hideOutline({ duration: 80 });
      },
    });
  }, []);

  const replayAnimation = useCallback(() => {
    const writer = writerRef.current;
    if (!writer) {
      return;
    }

    if (mode === "practice") {
      const resumeAt = Math.max(0, expectedStrokeRef.current - 1);
      writer.cancelQuiz();
      void writer.showOutline({ duration: 80 });
      void writer.showCharacter({ duration: 80 });
      void writer.animateCharacter({
        onComplete: () => {
          startPracticeMode(resumeAt);
        },
      });
      return;
    }

    void writer.animateCharacter();
  }, [mode, startPracticeMode]);

  const toggleCharacterGuide = useCallback(() => {
    const writer = writerRef.current;
    if (!writer || mode !== "practice") {
      return;
    }

    setShowCharacterGuide((previous) => {
      const next = !previous;
      if (next) {
        void writer.showOutline({ duration: 80 });
        void writer.showCharacter({ duration: 80 });
      } else {
        void writer.hideCharacter({ duration: 80 });
        void writer.hideOutline({ duration: 80 });
      }
      return next;
    });
  }, [mode]);

  const showStrokeHint = useCallback(() => {
    const writer = writerRef.current;
    if (!writer || mode !== "practice") {
      return;
    }

    const strokeIndex = Math.max(0, expectedStrokeRef.current - 1);
    void writer.highlightStroke(strokeIndex, { duration: 160 });
    setStatusText(`Hint shown for stroke ${strokeIndex + 1}.`);
  }, [mode]);

  useEffect(() => {
    if (!writerContainerRef.current) {
      return;
    }

    let isDisposed = false;
    const container = writerContainerRef.current;
    container.innerHTML = "";
    writerRef.current = null;

    setWriterReady(true);
    setMode("watch");
    setShowCharacterGuide(false);
    setExpectedStroke(1);
    setTotalStrokes(strokeCount ?? null);
    setIsComplete(false);
    setStatusText("Loading stroke data...");

    const initWriter = async () => {
      try {
        const { default: HanziWriter } =
          (await import("hanzi-writer")) as HanziWriterModule;

        if (isDisposed) {
          return;
        }

        const writer = HanziWriter.create(container, char, {
          width: sizeConfig.px,
          height: sizeConfig.px,
          padding: sizeConfig.padding,
          showOutline: true,
          showCharacter: true,
          strokeAnimationSpeed: 1.6,
          delayBetweenStrokes: 150,
          outlineColor: writerPalette.outlineColor,
          strokeColor: writerPalette.strokeColor,
          drawingColor: writerPalette.drawingColor,
          radicalColor: writerPalette.radicalColor,
          highlightColor: writerPalette.highlightColor,
          drawingWidth: sizeConfig.drawingWidth,
          strokeWidth: 3,
        });

        writerRef.current = writer;
        setStatusText("Watch stroke order, then tap Practice.");
        void writer.animateCharacter();
      } catch {
        if (!isDisposed) {
          setWriterReady(false);
          setStatusText("Stroke data could not be loaded for this character.");
        }
      }
    };

    void initWriter();

    return () => {
      isDisposed = true;
      writerRef.current?.cancelQuiz();
      writerRef.current = null;
      container.innerHTML = "";
    };
  }, [
    char,
    sizeConfig.drawingWidth,
    sizeConfig.padding,
    sizeConfig.px,
    strokeCount,
    writerPalette,
  ]);

  return (
    <section className="grid gap-2 rounded-md border border-stone-200 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="grid gap-1">
          <p className="text-lg font-black leading-none text-red-700">{char}</p>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-stone-600">
            {pinyin ? (
              <span className="rounded-md border border-stone-200 bg-stone-50 px-2 py-1">
                {toLowercasePinyin(pinyin)}
              </span>
            ) : null}
            {totalStrokes ? (
              <span className="rounded-md border border-stone-200 bg-stone-50 px-2 py-1">
                Strokes: {totalStrokes}
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            className={[
              "inline-flex h-8 items-center gap-1 rounded-md border px-2 text-xs font-semibold transition",
              mode === "watch"
                ? "border-red-300 bg-red-50 text-red-700"
                : "border-stone-200 bg-white text-stone-700 hover:border-red-200 hover:text-red-700",
            ].join(" ")}
            onClick={startWatchMode}
          >
            <RefreshCcw size={12} aria-hidden />
            Watch
          </button>

          <button
            type="button"
            className={[
              "inline-flex h-8 items-center gap-1 rounded-md border px-2 text-xs font-semibold transition",
              mode === "practice"
                ? "border-red-300 bg-red-50 text-red-700"
                : "border-stone-200 bg-white text-stone-700 hover:border-red-200 hover:text-red-700",
            ].join(" ")}
            onClick={() => startPracticeMode(0)}
          >
            <PencilLine size={12} aria-hidden />
            Practice
          </button>

          <button
            type="button"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-stone-200 bg-white text-stone-700 transition hover:border-red-200 hover:text-red-700"
            onClick={replayAnimation}
            aria-label={`Replay stroke animation for ${char}`}
            title={`Replay stroke animation for ${char}`}
          >
            <RefreshCcw size={12} aria-hidden />
          </button>
        </div>
      </div>

      <div
        className={`hanzi-practice-paper hanzi-practice-paper--tian mx-auto ${sizeConfig.className}`}
      >
        {writerReady ? (
          <div
            ref={writerContainerRef}
            className="h-full w-full"
            aria-label={`Stroke order practice canvas for ${char}`}
          />
        ) : (
          <div className="grid h-full w-full place-items-center">
            <span className="text-5xl font-black text-red-700">{char}</span>
          </div>
        )}
      </div>

      {mode === "practice" ? (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="inline-flex h-8 items-center rounded-md border border-stone-200 bg-white px-2 text-xs font-semibold text-stone-700 transition hover:border-red-200 hover:text-red-700"
            onClick={toggleCharacterGuide}
          >
            {showCharacterGuide ? "Hide character" : "Show character"}
          </button>

          <button
            type="button"
            className="inline-flex h-8 items-center gap-1 rounded-md border border-stone-200 bg-white px-2 text-xs font-semibold text-stone-700 transition hover:border-red-200 hover:text-red-700"
            onClick={showStrokeHint}
          >
            <HelpCircle size={12} aria-hidden />
            Stroke hint
          </button>

          <button
            type="button"
            className="inline-flex h-8 items-center rounded-md border border-stone-200 bg-white px-2 text-xs font-semibold text-stone-700 transition hover:border-red-200 hover:text-red-700"
            onClick={() => startPracticeMode(0)}
          >
            Reset
          </button>
        </div>
      ) : null}

      <p className="text-sm font-semibold text-stone-700">{statusText}</p>

      {mode === "practice" && totalStrokes ? (
        <p className="text-xs font-semibold text-stone-500">
          Stroke {expectedStroke} / {totalStrokes}
        </p>
      ) : null}

      {isComplete ? (
        <p className="rounded-md border border-green-200 bg-green-50 px-2 py-1 text-xs font-semibold text-green-800">
          Completed. You can practice again or return to watch mode.
        </p>
      ) : null}
    </section>
  );
}
