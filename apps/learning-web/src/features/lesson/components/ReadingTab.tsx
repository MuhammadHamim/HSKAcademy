import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { IReading } from "@repo/types";
import { gsap } from "gsap";
import { stopAllAudioPlayback } from "@/lib/audio";
import { toLowercasePinyin } from "@/lib/pinyin";
import { useLessonPreferencesStore } from "@/stores/lessonPreferences.store";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { prefersReducedMotion, smoothScrollToElement } from "@/lib/motion";
import { LocalizedTextStack } from "./LocalizedTextStack";
import { AudioButton } from "./AudioButton";
import { AudioTimeline } from "./AudioTimeline";
import { LessonFlowAction } from "./LessonFlowAction";
import { ContentVisibilityToggles } from "./ContentVisibilityToggles";

type ReadingTabProps = {
  readings: IReading[];
  nextSectionLabel?: string;
  onMarkStepComplete?: () => void;
  onAdvanceToNextSection?: () => void;
  onRequestScrollToTop?: () => void;
};

const READING_TAB_TONES = [
  "border-slate-300 from-slate-50 to-slate-100 text-slate-800 dark:border-slate-600 dark:from-slate-700 dark:to-slate-800 dark:text-slate-100",
  "border-teal-200 from-teal-50 to-cyan-50 text-teal-900 dark:border-teal-800 dark:from-teal-950/55 dark:to-slate-800 dark:text-teal-100",
  "border-sky-200 from-sky-50 to-slate-100 text-sky-900 dark:border-sky-900 dark:from-sky-950/50 dark:to-slate-800 dark:text-sky-100",
  "border-indigo-200 from-indigo-50 to-slate-100 text-indigo-900 dark:border-indigo-900 dark:from-indigo-950/45 dark:to-slate-800 dark:text-indigo-100",
  "border-amber-200 from-amber-50 to-stone-100 text-amber-950 dark:border-amber-900 dark:from-amber-950/45 dark:to-slate-800 dark:text-amber-100",
];

const NARRATOR_PINYIN_LOOKUP: Record<string, string> = {
  "\u8001\u5e08": "lao shi",
  "\u7537\u751f": "nan sheng",
  "\u5973\u751f": "nu sheng",
  "\u540c\u5b66": "tong xue",
  "\u5988\u5988": "ma ma",
  "\u7238\u7238": "ba ba",
};

function splitNarrator(rawNarrator?: string): { name: string; pinyin: string } {
  const narrator = rawNarrator?.trim();
  if (!narrator) {
    return { name: "Narrator", pinyin: "" };
  }

  const withParen = narrator.match(
    /^(.+?)\s*[\(\uFF08]([^\)\uFF09]+)[\)\uFF09]\s*$/,
  );
  if (withParen) {
    const [, namePart = "", pinyinPart = ""] = withParen;
    return {
      name: namePart.trim(),
      pinyin: pinyinPart.trim(),
    };
  }

  return {
    name: narrator,
    pinyin: NARRATOR_PINYIN_LOOKUP[narrator] ?? "",
  };
}

type ReadingDialogueCardProps = {
  narratorName: string;
  narratorToneClass: string;
  textZh: string;
  textPinyin?: string;
  textEn?: string;
  textAudio?: string;
  showPinyin: boolean;
  showEnglish: boolean;
  textSize: number;
};

function ReadingDialogueCard({
  narratorName,
  narratorToneClass,
  textZh,
  textPinyin,
  textEn,
  textAudio,
  showPinyin,
  showEnglish,
  textSize,
}: ReadingDialogueCardProps) {
  return (
    <div
      data-reading-motion-item
      className="grid gap-1 rounded-md border border-slate-200 bg-slate-50/80 p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-300 hover:bg-teal-50/70 hover:shadow-sm dark:border-border dark:bg-card/85 dark:hover:border-teal-700 dark:hover:bg-teal-900/25"
    >
      <div className="flex items-center justify-between gap-2">
        <div
          className={[
            "inline-flex w-fit rounded-md border px-2 py-0.5 text-sm font-semibold",
            narratorToneClass,
          ].join(" ")}
        >
          {narratorName}
        </div>
        <AudioButton
          audioUrl={textAudio}
          fallbackText={textZh}
          className="h-8 w-8 shrink-0"
        />
      </div>

      <LocalizedTextStack className="space-y-1">
        <div style={{ fontSize: `${textSize}px` }}>
          <LocalizedTextStack.Chinese
            as="div"
            className="tracking-tighter font-medium leading-[1.05] text-stone-900 dark:text-teal-100"
          >
            {textZh}
          </LocalizedTextStack.Chinese>
        </div>

        <LocalizedTextStack.Pinyin
          visible={showPinyin}
          className="learning-pinyin-contrast text-base font-normal leading-[1.15] text-amber-700"
        >
          {textPinyin}
        </LocalizedTextStack.Pinyin>

        <LocalizedTextStack.English
          visible={showEnglish}
          className="text-sm font-normal leading-[1.2] text-stone-600 dark:text-muted-foreground"
        >
          {textEn}
        </LocalizedTextStack.English>
      </LocalizedTextStack>
    </div>
  );
}

export function ReadingTab({
  readings,
  nextSectionLabel,
  onMarkStepComplete,
  onAdvanceToNextSection,
  onRequestScrollToTop,
}: ReadingTabProps) {
  const showEnglish = useLessonPreferencesStore((state) => state.showEnglish);
  const showPinyin = useLessonPreferencesStore((state) => state.showPinyin);
  const readingTextSize = useLessonPreferencesStore(
    (state) => state.readingTextSize,
  );
  const setReadingTextSize = useLessonPreferencesStore(
    (state) => state.setReadingTextSize,
  );
  const rootRef = useRef<HTMLDivElement | null>(null);
  const sortedReadings = useMemo(
    () => readings.slice().sort((a, b) => a.order - b.order),
    [readings],
  );
  const defaultReadingId = sortedReadings[0]?._id ?? "";
  const [activeReadingId, setActiveReadingId] = useState(defaultReadingId);

  useEffect(() => {
    setActiveReadingId(defaultReadingId);
  }, [defaultReadingId]);

  useEffect(
    () => () => {
      stopAllAudioPlayback(true);
    },
    [],
  );

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || prefersReducedMotion()) {
      return;
    }

    const motionItems = Array.from(
      root.querySelectorAll<HTMLElement>("[data-reading-motion-item]"),
    );
    if (motionItems.length === 0) {
      return;
    }

    gsap.killTweensOf(motionItems);

    const timeline = gsap.timeline({
      defaults: {
        ease: "power3.out",
      },
    });

    timeline.fromTo(
      motionItems,
      {
        autoAlpha: 0,
        y: 14,
      },
      {
        autoAlpha: 1,
        y: 0,
        duration: 0.42,
        stagger: 0.045,
        clearProps: "transform,opacity,visibility",
      },
    );

    return () => {
      timeline.kill();
    };
  }, [activeReadingId, sortedReadings.length]);

  const scrollToReadingTop = () => {
    if (onRequestScrollToTop) {
      onRequestScrollToTop();
      return;
    }

    smoothScrollToElement(rootRef.current, {
      offsetTop: 88,
    });
  };

  if (sortedReadings.length === 0) {
    return (
      <div className="grid gap-3">
        <div className="rounded-md border border-stone-200 bg-white/90 p-4 text-sm text-stone-600 shadow-sm dark:border-border dark:bg-card/90 dark:text-muted-foreground">
          No reading entries found for this lesson.
        </div>

        {nextSectionLabel && onAdvanceToNextSection ? (
          <LessonFlowAction
            title={`Continue to ${nextSectionLabel}`}
            description="This marks Reading complete in your progress and opens the next section."
            ctaLabel={`Next section: ${nextSectionLabel}`}
            onCtaClick={() => {
              onMarkStepComplete?.();
              onAdvanceToNextSection();
            }}
          />
        ) : null}
      </div>
    );
  }

  const activeReadingIndex = sortedReadings.findIndex(
    (reading) => reading._id === activeReadingId,
  );
  const resolvedActiveReadingId =
    activeReadingIndex >= 0 ? activeReadingId : defaultReadingId;

  return (
    <div ref={rootRef}>
      <Tabs
        value={resolvedActiveReadingId}
        onValueChange={(nextId) => {
          stopAllAudioPlayback(true);
          setActiveReadingId(nextId);
          scrollToReadingTop();
        }}
        className="grid gap-3"
      >
        <div
          data-reading-motion-item
          className="rounded-md border border-stone-200 bg-white/90 p-3 shadow-sm dark:border-border dark:bg-card/85"
        >
          <TabsList className="h-auto w-full flex-wrap gap-2 rounded-md border-slate-200 bg-linear-to-r from-slate-50 to-white p-2 dark:border-border dark:from-slate-800 dark:to-slate-800/70">
            {sortedReadings.map((reading, index) => (
              <TabsTrigger
                key={reading._id}
                value={reading._id}
                className={[
                  "group relative min-h-10 min-w-0 basis-full justify-start whitespace-normal wrap-break-word text-left leading-snug sm:basis-0 sm:flex-1 rounded-md border bg-linear-to-r px-3 py-2 text-xs font-semibold cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm",
                  READING_TAB_TONES[index % READING_TAB_TONES.length],
                  "data-[state=active]:border-teal-600 data-[state=active]:from-teal-100 data-[state=active]:to-cyan-100 data-[state=active]:text-teal-950 data-[state=active]:ring-2 data-[state=active]:ring-teal-200 data-[state=active]:shadow-sm dark:data-[state=active]:border-teal-500/70 dark:data-[state=active]:from-teal-900/80 dark:data-[state=active]:to-slate-700 dark:data-[state=active]:text-teal-50 dark:data-[state=active]:ring-teal-500/30",
                ].join(" ")}
              >
                {`Text ${index + 1}`}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        {sortedReadings.map((reading, readingIndex) => (
          <TabsContent key={reading._id} value={reading._id} className="mt-0">
            {(() => {
              const nextReading = sortedReadings[readingIndex + 1];
              const canAdvanceToNextSection =
                !nextReading &&
                Boolean(nextSectionLabel && onAdvanceToNextSection);
              const narratorNames = Array.from(
                new Set(
                  reading.content
                    .slice()
                    .sort((a, b) => a.order - b.order)
                    .map((block) => splitNarrator(block.narrator).name),
                ),
              );

              const narratorTone = new Map<string, string>();
              narratorNames.forEach((name, index) => {
                narratorTone.set(
                  name,
                  index % 2 === 0
                    ? "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/45 dark:text-amber-100"
                    : "border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-900 dark:bg-indigo-950/45 dark:text-indigo-100",
                );
              });

              const hasReadingAudio = Boolean(reading.listeningUrl);

              return (
                <div
                  data-reading-motion-item
                  className="grid gap-3 rounded-md border border-slate-200 bg-linear-to-br from-white to-slate-50 p-4 shadow-sm sm:p-5 dark:border-border dark:from-slate-800 dark:to-slate-800/80"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <h3 className="text-xl font-black tracking-tight text-slate-900 sm:text-2xl dark:text-foreground">
                        {reading.titleEn}
                      </h3>
                      <div className="hanzi-text text-2xl font-medium tracking-tight text-teal-800 sm:text-3xl dark:text-teal-100">
                        {reading.titleZh}
                      </div>
                      <div className="learning-pinyin-contrast text-xs font-semibold lowercase tracking-[0.12em] text-amber-700">
                        {toLowercasePinyin(reading.titlePinyin)}
                      </div>
                    </div>

                    <div className="grid w-full gap-2 sm:w-auto sm:justify-items-end">
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <ContentVisibilityToggles compact />
                        <label className="inline-flex h-8 items-center gap-1 rounded-md border border-stone-200 bg-white px-2 text-xs font-semibold text-stone-700 dark:border-border dark:bg-card dark:text-foreground">
                          <span aria-hidden="true">A</span>
                          <input
                            type="range"
                            min={24}
                            max={56}
                            step={1}
                            value={readingTextSize}
                            onChange={(event) => {
                              setReadingTextSize(Number(event.target.value));
                            }}
                            aria-label="Reading passage text size"
                            title={`Reading passage text size: ${readingTextSize}px`}
                            className="h-1.5 w-20 cursor-pointer accent-primary"
                          />
                          <span aria-hidden="true" className="text-sm">A</span>
                          <span className="sr-only">
                            Reading passage text size: {readingTextSize}px
                          </span>
                        </label>
                      </div>
                      <div
                        className={
                          hasReadingAudio
                            ? "flex w-full items-center gap-2 sm:w-auto"
                            : "flex w-full items-center justify-end gap-2 sm:w-auto"
                        }
                      >
                        <AudioTimeline
                          audioUrl={reading.listeningUrl}
                          className="flex-1 min-w-40 sm:min-w-56"
                        />
                        <AudioButton
                          audioUrl={reading.listeningUrl}
                          fallbackText={reading.titleZh}
                          label="Play lesson audio"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-2.5">
                    {reading.content
                      .slice()
                      .sort((a, b) => a.order - b.order)
                      .map((block) => {
                        const narrator = splitNarrator(block.narrator);
                        const narratorToneClass =
                          narratorTone.get(narrator.name) ??
                          "border-stone-200 bg-stone-100 text-stone-700 dark:border-border dark:bg-muted dark:text-foreground";

                        return (
                          <ReadingDialogueCard
                            key={`${reading._id}-${block.order}`}
                            narratorName={narrator.name}
                            narratorToneClass={narratorToneClass}
                            textZh={block.textZh}
                            textSize={readingTextSize}
                            textPinyin={block.textPinyin}
                            textEn={block.textEn}
                            textAudio={block.textAudio}
                            showPinyin={showPinyin}
                            showEnglish={showEnglish}
                          />
                        );
                      })}
                  </div>

                  <LessonFlowAction
                    title={
                      nextReading
                        ? `Done with ${reading.titleEn || `Reading ${readingIndex + 1}`}?`
                        : `Done with Reading? Continue to ${nextSectionLabel ?? "next section"}`
                    }
                    description={
                      nextReading
                        ? "This marks Reading complete in progress and opens the next reading item."
                        : "This marks Reading complete in progress and opens the next lesson section."
                    }
                    ctaLabel={
                      nextReading
                        ? `Next reading: Reading ${readingIndex + 2}`
                        : `Next section: ${nextSectionLabel ?? "Continue"}`
                    }
                    onCtaClick={() => {
                      onMarkStepComplete?.();

                      if (nextReading) {
                        setActiveReadingId(nextReading._id);
                        scrollToReadingTop();
                        return;
                      }

                      if (canAdvanceToNextSection) {
                        onAdvanceToNextSection?.();
                      }
                    }}
                    disabled={!nextReading && !canAdvanceToNextSection}
                  />
                </div>
              );
            })()}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
