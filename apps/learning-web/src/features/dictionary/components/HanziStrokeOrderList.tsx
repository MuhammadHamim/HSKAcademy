import { useEffect, useMemo, useRef, useState } from "react";
import { PencilLine, RefreshCcw, RotateCcw } from "lucide-react";
import { useTheme } from "@/app/theme/useTheme";
import { toLowercasePinyin } from "@/lib/pinyin";
import { extractHanziCharacters, splitToneSyllables } from "./dictionary-utils";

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
  onMistake?: () => void;
  onCorrectStroke?: () => void;
  onComplete?: () => void;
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

type HanziStrokeOrderListProps = {
  word: string;
  pinyinNumbered: string;
};

type HanziStrokeCardProps = {
  char: string;
  pinyin: string;
};

type HanziWriterPalette = {
  outlineColor: string;
  strokeColor: string;
  drawingColor: string;
  radicalColor: string;
  highlightColor: string;
};

function HanziStrokeCard({ char, pinyin }: HanziStrokeCardProps) {
  const { resolvedTheme } = useTheme();
  const writerContainerRef = useRef<HTMLDivElement | null>(null);
  const writerInstanceRef = useRef<HanziWriterInstance | null>(null);
  const showCharacterGuideRef = useRef(false);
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
    if (!writerContainerRef.current) {
      return;
    }

    let isDisposed = false;
    const container = writerContainerRef.current;
    container.innerHTML = "";
    writerInstanceRef.current = null;
    setWriterReady(true);
    setPracticeMode(false);
    setShowCharacterGuide(false);

    const createWriter = async () => {
      try {
        const { default: HanziWriter } =
          (await import("hanzi-writer")) as HanziWriterModule;

        if (isDisposed) {
          return;
        }

        const writer = HanziWriter.create(container, char, {
          width: 220,
          height: 220,
          padding: 10,
          showOutline: true,
          strokeAnimationSpeed: 1.6,
          delayBetweenStrokes: 150,
          outlineColor: writerPalette.outlineColor,
          strokeColor: writerPalette.strokeColor,
          drawingColor: writerPalette.drawingColor,
          radicalColor: writerPalette.radicalColor,
          highlightColor: writerPalette.highlightColor,
          drawingWidth: 24,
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

    void createWriter();

    return () => {
      isDisposed = true;
      writerInstanceRef.current?.cancelQuiz();
      container.innerHTML = "";
      writerInstanceRef.current = null;
    };
  }, [char, writerPalette]);

  const enterPracticeMode = () => {
    const writer = writerInstanceRef.current;
    if (!writer) {
      return;
    }

    setPracticeMode(true);
    setShowCharacterGuide(false);
    showCharacterGuideRef.current = false;
    writer.cancelQuiz();
    void writer.updateColor("strokeColor", "rgba(0,0,0,0)", { duration: 0 });
    void writer.updateColor("radicalColor", "rgba(0,0,0,0)", {
      duration: 0,
    });
    void writer.hideCharacter({ duration: 80 });
    void writer.hideOutline({ duration: 80 });
    void writer.quiz({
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
      onCorrectStroke: () => {
        if (showCharacterGuideRef.current) {
          return;
        }

        void writer.hideCharacter({ duration: 80 });
        void writer.hideOutline({ duration: 80 });
      },
      onComplete: () => {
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

  return (
    <section className="grid gap-2 rounded-md border border-stone-200 bg-white p-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-lg font-black leading-none text-red-700">{char}</p>
          <p className="mt-1 text-xs font-semibold tracking-[0.04em] text-amber-700">
            {toLowercasePinyin(pinyin) || "n/a"}
          </p>
        </div>

        <div className="flex items-center gap-1">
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
              onClick={enterPracticeMode}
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
          "grid min-h-56 place-items-center rounded-md border border-stone-200 bg-stone-50 p-2",
          practiceMode ? "hanzi-practice-paper hanzi-practice-paper--tian" : "",
        ].join(" ")}
      >
        {writerReady ? (
          <div
            ref={writerContainerRef}
            aria-label={`Stroke order animation for ${char}`}
          />
        ) : (
          <span className="text-6xl font-black text-red-700">{char}</span>
        )}
      </div>
    </section>
  );
}

export function HanziStrokeOrderList({
  word,
  pinyinNumbered,
}: HanziStrokeOrderListProps) {
  const characters = useMemo(() => extractHanziCharacters(word), [word]);
  const toneSyllables = useMemo(
    () => splitToneSyllables(pinyinNumbered),
    [pinyinNumbered],
  );

  if (characters.length === 0) {
    return (
      <section className="grid gap-2 rounded-md border border-stone-200 bg-white p-3">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-stone-500">
          Stroke Order
        </p>
        <p className="text-sm text-stone-600">
          Stroke animation is available for Hanzi entries.
        </p>
      </section>
    );
  }

  return (
    <div className="grid gap-3">
      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-stone-500">
        Stroke Order
      </p>

      {characters.map((char, index) => (
        <HanziStrokeCard
          key={`${char}:${index}`}
          char={char}
          pinyin={toneSyllables[index] ?? toneSyllables[0] ?? ""}
        />
      ))}
    </div>
  );
}
