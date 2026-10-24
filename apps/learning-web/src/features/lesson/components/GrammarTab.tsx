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

type GrammarTabProps = {
  grammar: IGrammar[];
};

export function GrammarTab({ grammar }: GrammarTabProps) {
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
      {grammar.map((point) => (
        <div
          key={point._id}
          data-grammar-motion-item
          className="grid gap-3 rounded-md border border-slate-200 bg-linear-to-br from-white via-slate-50 to-amber-50/45 p-4 shadow-sm sm:p-5 dark:border-slate-600/70 dark:from-slate-800 dark:via-slate-800/95 dark:to-amber-950/25"
        >
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-xl font-black tracking-tight text-slate-900 dark:text-foreground">
              {point.title}
            </h3>

            <div className="grid justify-items-end gap-2">
              <ContentVisibilityToggles compact />
              <span className="inline-flex rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-700 dark:border-red-500/45 dark:bg-red-500/20 dark:text-red-300">
                {point.order}
              </span>
            </div>
          </div>
          <div
            data-grammar-motion-item
            className="grid gap-2 rounded-md border border-teal-200 bg-linear-to-r from-teal-50 via-slate-50 to-sky-50 p-3 shadow-sm dark:border-teal-800/80 dark:from-slate-700/90 dark:via-slate-700/75 dark:to-teal-950/50"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-teal-200 bg-white/85 text-teal-800 shadow-sm dark:border-teal-700 dark:bg-teal-900/50 dark:text-teal-100">
                  <ShieldCheck className="h-4 w-4" aria-hidden />
                </span>

                <div className="grid gap-0.5">
                  <span className="text-sm font-black tracking-tight text-teal-900 dark:text-teal-100">
                    Grammar Structure
                  </span>
                </div>
              </div>

              <Zap className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-200" aria-hidden />
            </div>

            <div className="learning-zh-contrast text-3xl font-medium tracking-tight text-teal-950 sm:text-4xl dark:text-teal-50">
              {point.structure}
            </div>
          </div>

          <RichTextContent
            html={point.explanation}
            minimumFontSizePx={18}
            className="rounded-md border border-stone-200/85 bg-white/75 px-3 py-2 text-stone-600 dark:border-border dark:bg-card/75 dark:text-muted-foreground [&_h1]:text-stone-700 [&_h2]:text-stone-700 [&_h3]:text-stone-700 [&_p]:text-stone-600 [&_li]:text-stone-600 dark:[&_h1]:text-muted-foreground dark:[&_h2]:text-muted-foreground dark:[&_h3]:text-muted-foreground dark:[&_p]:text-muted-foreground dark:[&_li]:text-muted-foreground"
          />

          {point.examples
            .slice()
            .sort((a, b) => a.order - b.order)
            .map((example) => (
              <div
                key={`${point._id}-${example.order}`}
                data-grammar-motion-item
                className="grid gap-1.5 rounded-md border border-slate-200 bg-slate-50/80 p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-300 hover:bg-teal-50/70 hover:shadow-sm dark:border-border dark:bg-card/85 dark:hover:border-teal-700 dark:hover:bg-teal-900/30"
              >
                <div className="flex items-start justify-between gap-3">
                  <LocalizedTextStack className="space-y-0.5">
                    <LocalizedTextStack.Chinese
                      as="div"
                      className="learning-zh-contrast text-3xl font-normal leading-[1.05] text-slate-900 dark:text-teal-100"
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
        </div>
      ))}
    </div>
  );
}
