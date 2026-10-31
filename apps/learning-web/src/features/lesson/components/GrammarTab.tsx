import { useLayoutEffect, useRef } from "react";
import type { IGrammar } from "@repo/types";
import { gsap } from "gsap";
import { ShieldCheck, Zap } from "lucide-react";
import { RichTextContent } from "@/components/RichTextContent";
import { prefersReducedMotion } from "@/lib/motion";
import { useLessonPreferencesStore } from "@/stores/lessonPreferences.store";
import { LocalizedTextStack } from "./LocalizedTextStack";
import { AudioButton } from "./AudioButton";
import { ContentVisibilityToggles } from "./ContentVisibilityToggles";
import { GrammarNotePanel } from "./GrammarNotePanel";
import { ComingSoon } from "@/components/ComingSoon";

type GrammarTabProps = {
  grammar: IGrammar[];
  courseId: string;
  lessonId: string;
};

export function GrammarTab({ grammar, courseId, lessonId }: GrammarTabProps) {
  const showEnglish = useLessonPreferencesStore((state) => state.showEnglish);
  const showPinyin = useLessonPreferencesStore((state) => state.showPinyin);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || prefersReducedMotion()) {
      return;
    }

    const motionItems = Array.from(
      root.querySelectorAll<HTMLElement>("[data-grammar-motion-item]"),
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
  }, [grammar]);

  return (
    <div ref={rootRef} className="grid gap-3">
      {grammar.length === 0 ? <ComingSoon title="Grammar updates are coming soon" description="Grammar notes for this lesson are being prepared." /> : null}
      {grammar.map((point) => (
        <div
          key={point._id}
          data-grammar-motion-item
          className="grid gap-3 rounded-md border border-indigo-200 bg-linear-to-br from-white via-slate-50 to-violet-50/70 p-4 shadow-sm sm:p-5 dark:border-slate-600/70 dark:from-slate-800 dark:via-slate-800/95 dark:to-indigo-950/35"
        >
          <div className="flex items-start justify-between gap-2">
            <h3 className="border-l-[3px] border-indigo-500 pl-3 text-xl font-black tracking-tight text-slate-900 dark:border-indigo-400 dark:text-foreground">
              {point.title}
            </h3>

            <div className="grid justify-items-end gap-2">
              <ContentVisibilityToggles
                compact
                pinyinLabel="Smart pinyin"
              />
              <span className="inline-flex rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-900 dark:border-amber-700 dark:bg-amber-950/55 dark:text-amber-100">
                {point.order}
              </span>
            </div>
          </div>
          <div
            data-grammar-motion-item
            className="grid gap-2 rounded-md border border-indigo-200 bg-linear-to-r from-indigo-50 via-violet-50 to-amber-50/70 p-3 shadow-sm dark:border-indigo-700/70 dark:from-indigo-950/75 dark:via-slate-700 dark:to-amber-950/40"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-indigo-200 bg-white/85 text-indigo-800 shadow-sm dark:border-indigo-700 dark:bg-indigo-900/65 dark:text-indigo-100">
                  <ShieldCheck className="h-4 w-4" aria-hidden />
                </span>

                <div className="grid gap-0.5">
                  <span className="text-sm font-black tracking-tight text-indigo-900 dark:text-indigo-100">
                    Grammar Structure
                  </span>
                </div>
              </div>

              <Zap className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-200" aria-hidden />
            </div>

            <div className="learning-zh-contrast text-3xl font-medium tracking-tight text-indigo-950 sm:text-4xl dark:text-indigo-50">
              {point.structure}
            </div>
          </div>

          <RichTextContent
            html={point.explanation}
            className="rounded-md border border-stone-200/85 bg-white/75 px-3 py-2 text-stone-600 dark:border-border dark:bg-card/75 dark:text-muted-foreground [&_h1]:text-stone-700 [&_h2]:text-stone-700 [&_h3]:text-stone-700 [&_p]:text-stone-600 [&_li]:text-stone-600 dark:[&_h1]:text-muted-foreground dark:[&_h2]:text-muted-foreground dark:[&_h3]:text-muted-foreground dark:[&_p]:text-muted-foreground dark:[&_li]:text-muted-foreground"
          />

          {point.examples
            .slice()
            .sort((a, b) => a.order - b.order)
            .map((example) => (
              <div
                key={`${point._id}-${example.order}`}
                data-grammar-motion-item
                className="grid gap-1.5 rounded-md border border-slate-200 bg-slate-50/80 p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300 hover:bg-indigo-50/70 hover:shadow-sm dark:border-border dark:bg-card/85 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/35"
              >
                <div className="flex items-start justify-between gap-3">
                  <LocalizedTextStack className="space-y-0.5">
                    <LocalizedTextStack.Chinese
                      as="div"
                      className="learning-zh-contrast text-3xl font-normal leading-[1.05] text-slate-900 dark:text-indigo-100"
                    >
                      {example.textZh}
                    </LocalizedTextStack.Chinese>

                    <LocalizedTextStack.Pinyin
                      visible={showPinyin}
                      className="text-base font-normal leading-[1.15] text-amber-700 dark:text-amber-300"
                    >
                      {example.textPinyin}
                    </LocalizedTextStack.Pinyin>

                    <LocalizedTextStack.English
                      visible={showEnglish}
                      className="text-sm font-normal leading-[1.2] text-stone-600 dark:text-muted-foreground"
                    >
                      {example.textEn}
                    </LocalizedTextStack.English>
                  </LocalizedTextStack>
                  <AudioButton
                    audioUrl={example.textAudio}
                    fallbackText={example.textZh}
                    className="h-8 w-8"
                  />
                </div>
              </div>
            ))}

          <GrammarNotePanel
            courseId={courseId}
            lessonId={lessonId}
            grammarPointId={point._id}
            grammarPointTitle={point.title}
          />
        </div>
      ))}
    </div>
  );
}
