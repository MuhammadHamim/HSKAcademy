import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { Plus } from "lucide-react";
import type { IVocabulary } from "@repo/types";
import { Accordion } from "@repo/ui";
import { useLessonPreferencesStore } from "@/stores/lessonPreferences.store";
import { ContentVisibilityToggles } from "./ContentVisibilityToggles";
import { VocabularyAccordionItem } from "./VocabularyAccordionItem";

type VocabularyTabProps = {
  vocabulary: IVocabulary[];
  onCreatePractice: () => void;
};

export function VocabularyTab({ vocabulary, onCreatePractice }: VocabularyTabProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [openItems, setOpenItems] = useState<string[]>([]);
  const showPinyin = useLessonPreferencesStore((state) => state.showPinyin);
  const showEnglish = useLessonPreferencesStore((state) => state.showEnglish);

  const query = searchParams.get("q") ?? "";

  const filtered = useMemo(() => {
    return vocabulary.filter((item) => {
      const matchesText =
        !query ||
        item.titleZh.includes(query) ||
        item.pinyin.toLowerCase().includes(query.toLowerCase()) ||
        item.titleEn.toLowerCase().includes(query.toLowerCase());
      return matchesText;
    });
  }, [vocabulary, query]);

  useEffect(() => {
    const visibleIds = new Set(filtered.map((item) => item._id));

    setOpenItems((previous) => {
      const next = previous.filter((id) => visibleIds.has(id));
      return next.length === previous.length ? previous : next;
    });
  }, [filtered]);

  return (
    <div className="grid gap-2 rounded-md border border-stone-200 bg-linear-to-br from-white to-amber-50/40 p-3 shadow-sm sm:p-4">
      <div className="grid gap-2 lg:grid-cols-[minmax(0,24rem)_1fr_auto] lg:items-center">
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

        <ContentVisibilityToggles className="lg:justify-end" />

        <button
          type="button"
          onClick={onCreatePractice}
          className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-primary bg-primary text-primary-foreground transition hover:opacity-95"
          aria-label="Create practice"
          title="Create practice"
        >
          <Plus size={14} aria-hidden />
        </button>
      </div>

      <p className="text-xs text-stone-500">
        {filtered.length} of {vocabulary.length} vocabulary items
      </p>

      {filtered.length === 0 ? (
        <div className="rounded-md border border-dashed border-stone-300 bg-white/80 px-4 py-3 text-sm text-stone-600">
          No vocabulary matched your search.
        </div>
      ) : null}

      <Accordion
        type="multiple"
        value={openItems}
        onValueChange={setOpenItems}
        className="grid gap-2"
      >
        {filtered.map((item) => (
          <VocabularyAccordionItem
            key={item._id}
            item={item}
            showPinyin={showPinyin}
            showEnglish={showEnglish}
            isOpen={openItems.includes(item._id)}
          />
        ))}
      </Accordion>
    </div>
  );
}
