import type { IVocabulary } from "@repo/types";
import { AccordionContent, AccordionItem, AccordionTrigger } from "@repo/ui";
import { AudioButton } from "./AudioButton";
import { VocabularyStrokeOrder } from "./VocabularyStrokeOrder";
import { playAudioOrTts } from "@/lib/audio";
import { toLowercasePinyin } from "@/lib/pinyin";

type VocabularyAccordionItemProps = {
  item: IVocabulary;
  showPinyin: boolean;
  showEnglish: boolean;
};

export function VocabularyAccordionItem({
  item,
  showPinyin,
  showEnglish,
}: VocabularyAccordionItemProps) {
  return (
    <AccordionItem
      value={item._id}
      className="overflow-hidden rounded-md border border-stone-200 bg-stone-50/70 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-300 hover:bg-amber-50/70"
    >
      <div className="relative p-2">
        <AccordionTrigger className="grid w-full min-w-0 gap-1 pr-12 text-left sm:grid-cols-[1.1fr_1.1fr_1.4fr_auto] sm:items-center sm:gap-2">
          <div className="flex items-start justify-between gap-2 sm:block">
            <div
              className="learning-zh-contrast hanzi-text text-5xl font-normal leading-none text-foreground"
              onClick={() => {
                void playAudioOrTts(item.audioUrl, item.titleZh);
              }}
            >
              {item.titleZh}
            </div>
            <span className="inline-flex w-fit rounded-md border border-stone-200 bg-white px-2 py-1 text-xs font-semibold text-stone-600 sm:hidden">
              {item.partsOfSpeech}
            </span>
          </div>

          <div className="text-sm font-medium leading-snug lowercase tracking-[0.08em] text-amber-700">
            {showPinyin ? toLowercasePinyin(item.pinyin) : "..."}
          </div>

          <div className="text-sm text-stone-600">
            {showEnglish ? item.titleEn : "..."}
          </div>

          <span className="hidden w-fit rounded-md border border-stone-200 bg-white px-2 py-1 text-xs font-semibold text-stone-600 sm:inline-flex">
            {item.partsOfSpeech}
          </span>
        </AccordionTrigger>

        <div className="absolute right-2 top-2 z-10 sm:top-1/2 sm:-translate-y-1/2">
          <AudioButton audioUrl={item.audioUrl} fallbackText={item.titleZh} />
        </div>
      </div>

      <AccordionContent className="border-t border-stone-200 bg-white/70 p-2 sm:p-3">
        <VocabularyStrokeOrder word={item.titleZh} pinyin={item.pinyin} />
      </AccordionContent>
    </AccordionItem>
  );
}
