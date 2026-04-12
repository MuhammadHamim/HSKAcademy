import type { IGrammar } from "@repo/types";
import { RichTextContent } from "@/components/RichTextContent";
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

  return (
    <div className="grid gap-3">
      {grammar.map((point) => (
        <div
          key={point._id}
          className="grid gap-3 rounded-md border border-stone-200 bg-linear-to-br from-white to-orange-50/40 p-4 shadow-sm sm:p-5 dark:border-border dark:from-slate-950 dark:to-orange-950/35"
        >
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-xl font-black tracking-tight text-stone-900 dark:text-foreground">
              {point.title}
            </h3>

            <div className="grid justify-items-end gap-2">
              <ContentVisibilityToggles compact />
              <span className="inline-flex rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-700 dark:border-red-500/45 dark:bg-red-500/20 dark:text-red-300">
                {point.order}
              </span>
            </div>
          </div>
          <div className="grid gap-1 rounded-md border border-red-200 bg-linear-to-r from-red-50 to-orange-50 p-3 shadow-sm dark:border-red-500/45 dark:from-red-500/18 dark:to-orange-500/18">
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-red-600 dark:text-red-300">
              Grammar Structure
            </span>
            <div className="learning-zh-contrast text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
              {point.structure}
            </div>
          </div>
          <RichTextContent html={point.explanation} minimumFontSizePx={18} />

          {point.examples
            .slice()
            .sort((a, b) => a.order - b.order)
            .map((example) => (
              <div
                key={`${point._id}-${example.order}`}
                className="grid gap-1.5 rounded-md border border-stone-200 bg-stone-50/70 p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-orange-300 hover:bg-amber-50/70 hover:shadow-sm dark:border-border dark:bg-card/85 dark:hover:border-orange-500/45 dark:hover:bg-orange-500/18"
              >
                <div className="flex items-start justify-between gap-3">
                  <LocalizedTextStack className="space-y-0.5">
                    <LocalizedTextStack.Chinese
                      as="div"
                      className="learning-zh-contrast text-3xl font-normal leading-[1.05] text-foreground"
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
                      className="text-sm font-normal leading-[1.2] text-stone-600 dark:text-stone-600"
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
