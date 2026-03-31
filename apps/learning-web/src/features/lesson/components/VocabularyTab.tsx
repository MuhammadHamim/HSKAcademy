import { useMemo } from "react";
import { useSearchParams } from "react-router";
import type { IVocabulary } from "@repo/types";
import { Accordion } from "@repo/ui";
import { useLessonPreferencesStore } from "@/stores/lessonPreferences.store";
import { ContentVisibilityToggles } from "./ContentVisibilityToggles";
import { VocabularyAccordionItem } from "./VocabularyAccordionItem";

type VocabularyTabProps = {
  vocabulary: IVocabulary[];
};

export function VocabularyTab({ vocabulary }: VocabularyTabProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const showPinyin = useLessonPreferencesStore((state) => state.showPinyin);
  const showEnglish = useLessonPreferencesStore((state) => state.showEnglish);

  const query = searchParams.get("q") ?? "";
  const pos = searchParams.get("pos") ?? "all";

  const posOptions = useMemo(() => {
    return ["all", ...new Set(vocabulary.map((item) => item.partsOfSpeech))];
  }, [vocabulary]);

  const filtered = useMemo(() => {
    return vocabulary.filter((item) => {
      const matchesText =
        !query ||
        item.titleZh.includes(query) ||
        item.pinyin.toLowerCase().includes(query.toLowerCase()) ||
        item.titleEn.toLowerCase().includes(query.toLowerCase());
      const matchesPos = pos === "all" || item.partsOfSpeech === pos;
      return matchesText && matchesPos;
    });
  }, [vocabulary, query, pos]);

  return (
    <div className="grid gap-2 rounded-md border border-stone-200 bg-linear-to-br from-white to-amber-50/40 p-3 shadow-sm sm:p-4">
      <div className="grid gap-2 lg:grid-cols-[minmax(0,24rem)_11rem_1fr] lg:items-center">
        <input
          className="h-10 w-full rounded-md border border-stone-300 bg-white px-3 text-sm text-stone-800 outline-none ring-red-200 transition focus:border-red-300 focus:ring-2"
          placeholder="Search by hanzi, pinyin, or English"
          value={query}
          onChange={(event) => {
            const next = new URLSearchParams(searchParams);
            next.set("q", event.target.value);
            setSearchParams(next, { replace: true });
          }}
        />
        <select
          className="h-10 w-full cursor-pointer rounded-md border border-stone-300 bg-white px-3 text-sm text-stone-700 outline-none ring-red-200 transition focus:border-red-300 focus:ring-2"
          value={pos}
          onChange={(event) => {
            const next = new URLSearchParams(searchParams);
            next.set("pos", event.target.value);
            setSearchParams(next, { replace: true });
          }}
        >
          {posOptions.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>

        <ContentVisibilityToggles className="lg:justify-end" />
      </div>

      <p className="text-xs text-stone-500">
        {filtered.length} of {vocabulary.length} vocabulary items
      </p>

      {filtered.length === 0 ? (
        <div className="rounded-md border border-dashed border-stone-300 bg-white/80 px-4 py-3 text-sm text-stone-600">
          No vocabulary matched your search.
        </div>
      ) : null}

      <Accordion type="multiple" className="grid gap-2">
        {filtered.map((item) => (
          <VocabularyAccordionItem
            key={item._id}
            item={item}
            showPinyin={showPinyin}
            showEnglish={showEnglish}
          />
        ))}
      </Accordion>
    </div>
  );
}
