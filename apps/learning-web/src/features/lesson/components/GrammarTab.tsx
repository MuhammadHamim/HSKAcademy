import { Volume2 } from "lucide-react";
import type { IGrammar } from "@repo/types";
import { playAudioOrTts } from "@/lib/audio";
import { RichTextContent } from "@/components/RichTextContent";
import { useLessonPreferencesStore } from "@/stores/lessonPreferences.store";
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
          className="grid gap-3 rounded-md border border-stone-200 bg-gradient-to-br from-white to-orange-50/40 p-4 shadow-sm sm:p-5"
        >
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-xl font-black tracking-tight text-stone-900">
              {point.title}
            </h3>

            <div className="grid justify-items-end gap-2">
              <ContentVisibilityToggles compact />
              <span className="inline-flex rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-700">
                {point.order}
              </span>
            </div>
          </div>
          <div className="grid gap-1 rounded-md border border-red-200 bg-linear-to-r from-red-50 to-orange-50 p-3 shadow-sm">
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-red-600">
              Grammar Structure
            </span>
            <div className="text-3xl font-black tracking-tight text-red-700 sm:text-4xl">
              {point.structure}
            </div>
          </div>
          <RichTextContent html={point.explanation} />

          {point.examples
            .slice()
            .sort((a, b) => a.order - b.order)
            .map((example) => (
              <div
                key={`${point._id}-${example.order}`}
                role="button"
                tabIndex={0}
                className="group grid gap-1.5 rounded-md border border-stone-200 bg-stone-50/70 p-3 cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:border-orange-300 hover:bg-amber-50/70 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-200"
                onClick={() => {
                  void playAudioOrTts(example.textAudio, example.textZh);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    void playAudioOrTts(example.textAudio, example.textZh);
                  }
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="text-3xl font-black leading-tight text-red-700">
                    {example.textZh}
                  </div>
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-stone-200 bg-white text-stone-500 transition-colors group-hover:border-amber-300 group-hover:bg-amber-100 group-hover:text-amber-700">
                    <Volume2 size={14} aria-hidden />
                  </span>
                </div>
                {showPinyin ? (
                  <div className="text-base font-semibold leading-0 text-amber-700">
                    {example.textPinyin}
                  </div>
                ) : null}
                {showEnglish ? (
                  <div className="text-sm font-semibold text-stone-800">
                    {example.textEn}
                  </div>
                ) : null}
              </div>
            ))}
        </div>
      ))}
    </div>
  );
}
