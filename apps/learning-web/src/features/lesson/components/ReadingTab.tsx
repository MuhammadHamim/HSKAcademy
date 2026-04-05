import { useEffect, useMemo, useRef, useState } from "react";
import type { IReading } from "@repo/types";
import { stopAllAudioPlayback } from "@/lib/audio";
import { useLessonPreferencesStore } from "@/stores/lessonPreferences.store";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  "border-blue-300 from-blue-50 to-blue-100 text-blue-800",
  "border-emerald-300 from-emerald-50 to-emerald-100 text-emerald-800",
  "border-amber-300 from-amber-50 to-amber-100 text-amber-800",
  "border-violet-300 from-violet-50 to-violet-100 text-violet-800",
  "border-cyan-300 from-cyan-50 to-cyan-100 text-cyan-800",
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
}: ReadingDialogueCardProps) {
  return (
    <div className="grid gap-1 rounded-md border border-stone-200 bg-stone-50/70 p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-orange-300 hover:bg-amber-50/80 hover:shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div
          className={[
            "inline-flex w-fit rounded-md border px-2 py-0.5 text-sm font-bold",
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

      <LocalizedTextStack className="space-y-0.5">
        <LocalizedTextStack.Chinese
          as="div"
          className="text-3xl font-medium leading-[1.05] text-stone-900"
        >
          {textZh}
        </LocalizedTextStack.Chinese>

        <LocalizedTextStack.Pinyin
          visible={showPinyin}
          className="text-base font-medium leading-[1.15] text-amber-700"
        >
          {textPinyin}
        </LocalizedTextStack.Pinyin>

        <LocalizedTextStack.English
          visible={showEnglish}
          className="text-sm font-medium leading-[1.2] text-stone-700"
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

  const scrollToReadingTop = () => {
    if (onRequestScrollToTop) {
      onRequestScrollToTop();
      return;
    }

    rootRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  if (sortedReadings.length === 0) {
    return (
      <div className="grid gap-3">
        <div className="rounded-md border border-stone-200 bg-white/90 p-4 text-sm text-stone-600 shadow-sm">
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
        <div className="rounded-md border border-stone-200 bg-white/90 p-3 shadow-sm">
          <TabsList className="h-auto w-full flex-wrap gap-2 rounded-md border-blue-100 bg-linear-to-r from-white to-blue-50/50 p-2">
            {sortedReadings.map((reading, index) => (
              <TabsTrigger
                key={reading._id}
                value={reading._id}
                className={[
                  "group relative min-h-10 min-w-0 basis-full justify-start whitespace-normal wrap-break-word text-left leading-snug sm:basis-0 sm:flex-1 rounded-md border bg-linear-to-r px-3 py-2 text-xs font-semibold cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm",
                  READING_TAB_TONES[index % READING_TAB_TONES.length],
                  "data-[state=active]:border-blue-500 data-[state=active]:from-blue-200 data-[state=active]:to-blue-100 data-[state=active]:text-blue-900 data-[state=active]:ring-2 data-[state=active]:ring-blue-200 data-[state=active]:shadow-sm",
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
                    ? "border-rose-200 bg-rose-50 text-rose-700"
                    : "border-teal-200 bg-teal-50 text-teal-700",
                );
              });

              const hasReadingAudio = Boolean(reading.listeningUrl);

              return (
                <div className="grid gap-3 rounded-md border border-stone-200 bg-linear-to-br from-white to-orange-50/60 p-4 shadow-sm sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <h3 className="text-xl font-black tracking-tight text-stone-900 sm:text-2xl">
                        {reading.titleEn}
                      </h3>
                      <div className="text-2xl font-semibold tracking-tight text-red-700 sm:text-3xl">
                        {reading.titleZh}
                      </div>
                      <div className="text-xs font-semibold uppercase tracking-[0.12em] text-amber-700">
                        {reading.titlePinyin}
                      </div>
                    </div>

                    <div className="grid w-full gap-2 sm:w-auto sm:justify-items-end">
                      <ContentVisibilityToggles compact />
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
                          "border-stone-200 bg-stone-100 text-stone-700";

                        return (
                          <ReadingDialogueCard
                            key={`${reading._id}-${block.order}`}
                            narratorName={narrator.name}
                            narratorToneClass={narratorToneClass}
                            textZh={block.textZh}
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
                        ? `Next reading: ${nextReading.titleEn || `Reading ${readingIndex + 2}`}`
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
