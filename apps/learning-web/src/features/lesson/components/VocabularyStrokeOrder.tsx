import { useEffect, useMemo, useRef, useState } from "react";
import { Eraser, PencilLine, RefreshCcw, RotateCcw } from "lucide-react";
import { useTheme } from "@/app/theme/useTheme";
import { toLowercasePinyin } from "@/lib/pinyin";
import {
  extractHanziCharacters,
  splitToneSyllables,
} from "@/features/dictionary/components/dictionary-utils";

type HanziWriterAnimationOptions = {
  duration?: number;
  onComplete?: () => void;
};

type HanziWriterQuizOptions = {
  leniency?: number;
  averageDistanceThreshold?: number;
  showHintAfterMisses?: number | false;
  drawingFadeDuration?: number;
  highlightOnComplete?: boolean;
  quizStartStrokeNum?: number;
  onMistake?: (event: HanziQuizStrokeEvent) => void;
  onCorrectStroke?: (event: HanziQuizStrokeEvent) => void;
  onComplete?: () => void;
};

type HanziQuizStrokeEvent = {
  strokeNum: number;
  strokesRemaining: number;
  isBackwards?: boolean;
};

type HanziWriterInstance = {
  animateCharacter: (
    options?: HanziWriterAnimationOptions,
  ) => Promise<void> | void;
  updateColor: (
    colorName: "strokeColor" | "radicalColor",
    color: string | null,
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

type VocabularyStrokeOrderProps = {
  word: string;
  pinyin: string;
  isVisible: boolean;
};

type StrokeCardProps = {
  char: string;
  pinyin: string;
  isVisible: boolean;
};

type HanziWriterPalette = {
  outlineColor: string;
  strokeColor: string;
  drawingColor: string;
  radicalColor: string;
  highlightColor: string;
};

function StrokeCard({ char, pinyin, isVisible }: StrokeCardProps) {
  const { resolvedTheme } = useTheme();
  const writerContainerRef = useRef<HTMLDivElement | null>(null);
  const writerInstanceRef = useRef<HanziWriterInstance | null>(null);
  const showCharacterGuideRef = useRef(false);
  const resumeStrokeIndexRef = useRef(0);
  const [writerReady, setWriterReady] = useState(true);
  const [practiceMode, setPracticeMode] = useState(false);
  const [showCharacterGuide, setShowCharacterGuide] = useState(false);

  useEffect(() => {
    showCharacterGuideRef.current = showCharacterGuide;
  }, [showCharacterGuide]);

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

  useEffect(() => {
    if (!isVisible || !writerContainerRef.current) {
      return;
    }

    let isDisposed = false;
    let frameId = 0;
    const container = writerContainerRef.current;

    const createWriter = async () => {
      const width = Math.round(container.clientWidth);
      const height = Math.round(container.clientHeight);

      if (width <= 0 || height <= 0) {
        frameId = window.requestAnimationFrame(() => {
          if (!isDisposed) {
            void createWriter();
          }
        });
        return;
      }

      container.innerHTML = "";
      writerInstanceRef.current = null;
      resumeStrokeIndexRef.current = 0;
      setWriterReady(true);
      setPracticeMode(false);
      setShowCharacterGuide(false);

      try {
        const { default: HanziWriter } =
          (await import("hanzi-writer")) as HanziWriterModule;

        if (isDisposed) {
          return;
        }

        const writer = HanziWriter.create(container, char, {
          width,
          height,
          padding: 6,
          showOutline: true,
          strokeAnimationSpeed: 1.6,
          delayBetweenStrokes: 150,
          outlineColor: writerPalette.outlineColor,
          strokeColor: writerPalette.strokeColor,
          drawingColor: writerPalette.drawingColor,
          radicalColor: writerPalette.radicalColor,
          highlightColor: writerPalette.highlightColor,
          drawingWidth: 22,
          strokeWidth: 3,
        });

        writerInstanceRef.current = writer;
        void writer.showOutline({ duration: 80 });
        void writer.showCharacter({ duration: 80 });
        void writer.animateCharacter();
      } catch {
        if (!isDisposed) {
          setWriterReady(false);
        }
      }
    };

    frameId = window.requestAnimationFrame(() => {
      if (!isDisposed) {
        void createWriter();
      }
    });

    return () => {
      isDisposed = true;
      window.cancelAnimationFrame(frameId);
      writerInstanceRef.current?.cancelQuiz();
      container.innerHTML = "";
      writerInstanceRef.current = null;
    };
  }, [char, isVisible, writerPalette]);

  const enterPracticeMode = (startStrokeIndex = 0) => {
    const writer = writerInstanceRef.current;
    if (!writer) {
      return;
    }

    const normalizedStartStrokeIndex = Math.max(0, startStrokeIndex);

    setPracticeMode(true);
    setShowCharacterGuide(false);
    showCharacterGuideRef.current = false;
    resumeStrokeIndexRef.current = normalizedStartStrokeIndex;
    writer.cancelQuiz();
    void writer.updateColor("strokeColor", "rgba(0,0,0,0)", { duration: 0 });
    void writer.updateColor("radicalColor", "rgba(0,0,0,0)", {
      duration: 0,
    });
    void writer.hideCharacter({ duration: 80 });
    void writer.hideOutline({ duration: 80 });
    void writer.quiz({
      quizStartStrokeNum: normalizedStartStrokeIndex,
      leniency: 1.1,
      averageDistanceThreshold: 360,
      showHintAfterMisses: false,
      drawingFadeDuration: 600000,
      highlightOnComplete: false,
      onMistake: () => {
        if (showCharacterGuideRef.current) {
          return;
        }

        void writer.hideCharacter({ duration: 80 });
        void writer.hideOutline({ duration: 80 });
      },
      onCorrectStroke: (payload) => {
        const maxStrokeIndex = Math.max(
          0,
          payload.strokeNum + payload.strokesRemaining,
        );
        resumeStrokeIndexRef.current = Math.min(
          maxStrokeIndex,
          payload.strokeNum + 1,
        );

        if (showCharacterGuideRef.current) {
          return;
        }

        void writer.hideCharacter({ duration: 80 });
        void writer.hideOutline({ duration: 80 });
      },
      onComplete: () => {
        resumeStrokeIndexRef.current = 0;

        if (showCharacterGuideRef.current) {
          return;
        }

        void writer.hideCharacter({ duration: 80 });
        void writer.hideOutline({ duration: 80 });
      },
    });
  };

  const exitPracticeMode = () => {
    const writer = writerInstanceRef.current;
    if (!writer) {
      return;
    }

    setPracticeMode(false);
    setShowCharacterGuide(false);
    showCharacterGuideRef.current = false;
    resumeStrokeIndexRef.current = 0;
    writer.cancelQuiz();
    void writer.updateColor("strokeColor", writerPalette.strokeColor, {
      duration: 0,
    });
    void writer.updateColor("radicalColor", writerPalette.radicalColor, {
      duration: 0,
    });
    void writer.showOutline({ duration: 80 });
    void writer.showCharacter({ duration: 80 });
    void writer.animateCharacter();
  };

  const handleSecondaryAction = () => {
    const writer = writerInstanceRef.current;
    if (!writer) {
      return;
    }

    if (!practiceMode) {
      void writer.animateCharacter();
      return;
    }

    setShowCharacterGuide((previous) => {
      const next = !previous;

      if (next) {
        void writer.updateColor("strokeColor", writerPalette.strokeColor, {
          duration: 0,
        });
        void writer.updateColor("radicalColor", writerPalette.radicalColor, {
          duration: 0,
        });
        void writer.showOutline({ duration: 80 });
        void writer.showCharacter({ duration: 80 });
      } else {
        void writer.updateColor("strokeColor", "rgba(0,0,0,0)", {
          duration: 0,
        });
        void writer.updateColor("radicalColor", "rgba(0,0,0,0)", {
          duration: 0,
        });
        void writer.hideCharacter({ duration: 80 });
        void writer.hideOutline({ duration: 80 });
      }

      return next;
    });
  };

  const eraseCurrentDrawing = () => {
    if (!practiceMode) {
      return;
    }

    const previousStrokeIndex = Math.max(0, resumeStrokeIndexRef.current - 1);
    enterPracticeMode(previousStrokeIndex);
  };

  return (
    <section className="grid gap-2 rounded-md border border-stone-200 bg-white p-2">
      <div className="flex items-center justify-between gap-2">
        <p className="learning-zh-contrast text-base font-semibold text-foreground">
          {char}
        </p>

        <div className="flex items-center gap-2">
          <p className="text-xs font-semibold tracking-[0.08em] text-amber-700">
            {toLowercasePinyin(pinyin) || "n/a"}
          </p>

          <button
            type="button"
            className={[
              "inline-flex h-7 w-7 items-center justify-center rounded-md border border-stone-200 bg-white text-stone-700 transition hover:border-red-200 hover:text-red-700",
              practiceMode ? "border-red-300 bg-red-50 text-red-700" : "",
            ].join(" ")}
            onClick={() => {
              if (practiceMode) {
                exitPracticeMode();
                return;
              }

              enterPracticeMode();
            }}
            title={
              practiceMode
                ? `Exit practice for ${char}`
                : `Practice writing ${char}`
            }
            aria-label={
              practiceMode
                ? `Exit practice for ${char}`
                : `Practice writing ${char}`
            }
          >
            <PencilLine size={12} aria-hidden />
          </button>

          <button
            type="button"
            className={[
              "inline-flex h-7 w-7 items-center justify-center rounded-md border border-stone-200 bg-white text-stone-700 transition hover:border-red-200 hover:text-red-700",
              practiceMode && showCharacterGuide
                ? "border-red-300 bg-red-50 text-red-700"
                : "",
            ].join(" ")}
            onClick={handleSecondaryAction}
            title={
              practiceMode
                ? showCharacterGuide
                  ? `Hide character guide for ${char}`
                  : `Show character guide for ${char}`
                : `Replay stroke animation for ${char}`
            }
            aria-label={
              practiceMode
                ? showCharacterGuide
                  ? `Hide character guide for ${char}`
                  : `Show character guide for ${char}`
                : `Replay stroke animation for ${char}`
            }
          >
            <RefreshCcw size={12} aria-hidden />
          </button>

          {practiceMode ? (
            <button
              type="button"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-stone-200 bg-white text-stone-700 transition hover:border-red-200 hover:text-red-700"
              onClick={eraseCurrentDrawing}
              title={`Erase last stroke for ${char}`}
              aria-label={`Erase last stroke for ${char}`}
            >
              <Eraser size={12} aria-hidden />
            </button>
          ) : null}

          {practiceMode ? (
            <button
              type="button"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-stone-200 bg-white text-stone-700 transition hover:border-red-200 hover:text-red-700"
              onClick={() => {
                enterPracticeMode(0);
              }}
              title={`Reset practice for ${char}`}
              aria-label={`Reset practice for ${char}`}
            >
              <RotateCcw size={12} aria-hidden />
            </button>
          ) : null}
        </div>
      </div>

      <div
        className={[
          "grid h-44 w-full rounded-md border border-stone-200 bg-stone-50 p-2",
          practiceMode ? "hanzi-practice-paper hanzi-practice-paper--tian" : "",
        ].join(" ")}
      >
        {writerReady ? (
          <div
            ref={writerContainerRef}
            className="h-full w-full"
            aria-label={`Stroke order animation for ${char}`}
          />
        ) : (
          <span className="learning-zh-contrast text-4xl font-black text-foreground">
            {char}
          </span>
        )}
      </div>
    </section>
  );
}

export function VocabularyStrokeOrder({
  word,
  pinyin,
  isVisible,
}: VocabularyStrokeOrderProps) {
  const characters = useMemo(() => extractHanziCharacters(word), [word]);
  const toneSyllables = useMemo(() => splitToneSyllables(pinyin), [pinyin]);

  if (characters.length === 0) {
    return (
      <div className="rounded-md border border-stone-200 bg-white px-3 py-2 text-sm text-stone-600">
        Stroke animation is available for Hanzi entries.
      </div>
    );
  }

  return (
    <div className="grid gap-2">
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {characters.map((char, index) => (
          <StrokeCard
            key={`${char}:${index}`}
            char={char}
            pinyin={toneSyllables[index] ?? toneSyllables[0] ?? ""}
            isVisible={isVisible}
          />
        ))}
      </div>
    </div>
  );
}
