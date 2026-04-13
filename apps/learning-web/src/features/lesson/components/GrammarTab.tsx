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
          className="grid gap-3 rounded-md border border-stone-200 bg-linear-to-br from-white to-orange-50/40 p-4 shadow-sm sm:p-5 dark:border-orange-500/40 dark:from-slate-950 dark:via-slate-900 dark:to-orange-950/45"
        >
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-xl font-black tracking-tight text-slate-900 dark:text-[#dff9ff]!">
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
            className="grid gap-2 rounded-md border border-sky-300 bg-linear-to-r from-sky-50 via-cyan-50 to-blue-50 p-3 shadow-sm dark:border-[#3f7ec6]/60 dark:bg-[#0b1e36] dark:bg-[linear-gradient(90deg,#0a1e35_0%,#123154_52%,#0c2340_100%)] dark:shadow-[0_0_0_1px_rgba(103,180,255,0.22),inset_0_1px_0_rgba(255,255,255,0.05)]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-sky-300 bg-white/85 text-sky-700 shadow-sm dark:border-blue-300/25 dark:bg-blue-100/10 dark:text-[#e7f5ff]">
                  <ShieldCheck className="h-4 w-4" aria-hidden />
                </span>

                <div className="grid gap-0.5">
                  <span className="text-sm font-black tracking-tight text-sky-900 dark:text-[#e8f6ff]!">
                    Grammar Structure
                  </span>
                </div>
              </div>

              <Zap className="h-4 w-4 shrink-0 text-sky-700 dark:text-[#d7edff]!" aria-hidden />
            </div>

            <div className="learning-zh-contrast text-3xl font-medium tracking-tight text-sky-950 sm:text-4xl dark:text-[#f3f9ff]!">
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
                className="grid gap-1.5 rounded-md border border-stone-200 bg-stone-50/70 p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-orange-300 hover:bg-amber-50/70 hover:shadow-sm dark:border-border dark:bg-card/85 dark:hover:border-orange-500/45 dark:hover:bg-orange-500/18"
              >
                <div className="flex items-start justify-between gap-3">
                  <LocalizedTextStack className="space-y-0.5">
                    <LocalizedTextStack.Chinese
                      as="div"
                      className="learning-zh-contrast text-3xl font-normal leading-[1.05] text-slate-900 dark:text-[#c7ecff]!"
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
