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

type HanziPoint = {
  x: number;
  y: number;
};

type HanziUserStroke = {
  points: HanziPoint[];
  opacity: number;
};

type HanziWriterInternal = HanziWriterInstance & {
  _positioner?: {
    scale?: number;
    convertExternalPoint: (point: HanziPoint) => HanziPoint;
  };
  _renderState?: {
    state: {
      userStrokes: Record<string, HanziUserStroke | null> | null;
    };
    updateState: (changes: unknown) => void;
  };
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
  const isPointerErasingRef = useRef(false);
  const [writerReady, setWriterReady] = useState(true);
  const [practiceMode, setPracticeMode] = useState(false);
  const [eraserMode, setEraserMode] = useState(false);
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
    setEraserMode(false);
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
    setEraserMode(false);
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

  const eraseStrokeAtPoint = (x: number, y: number) => {
    const writer = writerInstanceRef.current as HanziWriterInternal | null;
    const container = writerContainerRef.current;

    if (
      !writer ||
      !container ||
      !writer._positioner ||
      !writer._renderState?.state.userStrokes
    ) {
      return;
    }

    const internalPoint = writer._positioner.convertExternalPoint({ x, y });
    const strokes = Object.entries(writer._renderState.state.userStrokes).filter(
      (entry): entry is [string, HanziUserStroke] => {
        const [, stroke] = entry;
        return Boolean(stroke && stroke.points.length > 0);
      },
    );

    if (strokes.length === 0) {
      return;
    }

    const distanceToSegmentSquared = (
      point: HanziPoint,
      start: HanziPoint,
      end: HanziPoint,
    ) => {
      const vx = end.x - start.x;
      const vy = end.y - start.y;
      const wx = point.x - start.x;
      const wy = point.y - start.y;
      const segmentLengthSquared = vx * vx + vy * vy;

      if (segmentLengthSquared === 0) {
        const dx = point.x - start.x;
        const dy = point.y - start.y;
        return dx * dx + dy * dy;
      }

      const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / segmentLengthSquared));
      const projectionX = start.x + t * vx;
      const projectionY = start.y + t * vy;
      const dx = point.x - projectionX;
      const dy = point.y - projectionY;
      return dx * dx + dy * dy;
    };

    const distanceToStrokeSquared = (point: HanziPoint, stroke: HanziUserStroke) => {
      if (stroke.points.length === 1) {
        const firstPoint = stroke.points[0];
        if (!firstPoint) {
          return Number.POSITIVE_INFINITY;
        }

        const dx = point.x - firstPoint.x;
        const dy = point.y - firstPoint.y;
        return dx * dx + dy * dy;
      }

      let minDistance = Number.POSITIVE_INFINITY;

      for (let index = 0; index < stroke.points.length - 1; index += 1) {
        const startPoint = stroke.points[index];
        const endPoint = stroke.points[index + 1];

        if (!startPoint || !endPoint) {
          continue;
        }

        const segmentDistance = distanceToSegmentSquared(
          point,
          startPoint,
          endPoint,
        );

        if (segmentDistance < minDistance) {
          minDistance = segmentDistance;
        }
      }

      return minDistance;
    };

    const positionerScale = writer._positioner.scale ?? 0.2;
    const hitThresholdInternal = 14 / Math.max(positionerScale, 0.001);
    const hitThresholdSquared = hitThresholdInternal * hitThresholdInternal;

    let closestStrokeId: string | null = null;
    let closestDistance = Number.POSITIVE_INFINITY;

    for (const [strokeId, stroke] of strokes) {
      const distance = distanceToStrokeSquared(internalPoint, stroke);

      if (distance < closestDistance) {
        closestDistance = distance;
        closestStrokeId = strokeId;
      }
    }

    if (!closestStrokeId || closestDistance > hitThresholdSquared) {
      return;
    }

    writer._renderState.updateState({
      userStrokes: {
        [closestStrokeId]: null,
      },
    });
  };

  const getRelativePoint = (
    element: HTMLDivElement,
    clientX: number,
    clientY: number,
  ) => {
    const rect = element.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  };

  const handleEraserPointerDown = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    isPointerErasingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);

    const point = getRelativePoint(
      event.currentTarget,
      event.clientX,
      event.clientY,
    );
    eraseStrokeAtPoint(point.x, point.y);
  };

  const handleEraserPointerMove = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (!isPointerErasingRef.current) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    const point = getRelativePoint(
      event.currentTarget,
      event.clientX,
      event.clientY,
    );
    eraseStrokeAtPoint(point.x, point.y);
  };

  const stopPointerErasing = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isPointerErasingRef.current) {
      return;
    }

    isPointerErasingRef.current = false;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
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
              className={[
                "inline-flex h-7 w-7 items-center justify-center rounded-md border border-stone-200 bg-white text-stone-700 transition hover:border-red-200 hover:text-red-700",
                eraserMode ? "border-red-300 bg-red-50 text-red-700" : "",
              ].join(" ")}
              onClick={() => {
                setEraserMode((previous) => !previous);
              }}
              title={
                eraserMode
                  ? `Disable eraser for ${char}`
                  : `Enable stroke eraser for ${char}`
              }
              aria-label={
                eraserMode
                  ? `Disable eraser for ${char}`
                  : `Enable stroke eraser for ${char}`
              }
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
          <div className="relative h-full w-full">
            <div
              ref={writerContainerRef}
              className="h-full w-full"
              aria-label={`Stroke order animation for ${char}`}
            />

            {practiceMode && eraserMode ? (
              <div
                role="presentation"
                className="absolute inset-0 z-10 cursor-cell"
                onPointerDown={handleEraserPointerDown}
                onPointerMove={handleEraserPointerMove}
                onPointerUp={stopPointerErasing}
                onPointerCancel={stopPointerErasing}
                onPointerLeave={stopPointerErasing}
              />
            ) : null}
          </div>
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
