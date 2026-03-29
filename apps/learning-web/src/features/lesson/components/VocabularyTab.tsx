import { useMemo } from "react";
import { useSearchParams } from "react-router";
import type { IVocabulary } from "@repo/types";
import { AudioButton } from "./AudioButton";
import { useLessonPreferencesStore } from "@/stores/lessonPreferences.store";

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
    <div className="grid gap-3 rounded-md border border-stone-200 bg-linear-to-br from-white to-amber-50/40 p-4 shadow-sm sm:p-5">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          className="h-10 flex-1 rounded-md border border-stone-300 bg-white px-3 text-sm text-stone-800 outline-none ring-red-200 transition focus:border-red-300 focus:ring-2"
          placeholder="Search by hanzi, pinyin, or English"
          value={query}
          onChange={(event) => {
            const next = new URLSearchParams(searchParams);
            next.set("q", event.target.value);
            setSearchParams(next, { replace: true });
          }}
        />
        <select
          className="h-10 cursor-pointer rounded-md border border-stone-300 bg-white px-3 text-sm text-stone-700 outline-none ring-red-200 transition focus:border-red-300 focus:ring-2"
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
      </div>

      <p className="text-xs text-stone-500">
        {filtered.length} of {vocabulary.length} vocabulary items
      </p>

      {filtered.length === 0 ? (
        <div className="rounded-md border border-dashed border-stone-300 bg-white/80 px-4 py-3 text-sm text-stone-600">
          No vocabulary matched your search.
        </div>
      ) : null}

      <div className="grid gap-3 sm:hidden">
        {filtered.map((item) => (
          <article
            key={`mobile-${item._id}`}
            className="grid gap-3 rounded-md border border-stone-200 bg-stone-50/70 p-3 shadow-sm transition-all duration-200 hover:border-amber-300 hover:bg-amber-50/70"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-4xl font-black leading-none text-red-700">
                  {item.titleZh}
                </div>
              </div>
              <span className="inline-flex shrink-0 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-semibold text-stone-600">
                {item.partsOfSpeech}
              </span>
            </div>

            <dl className="grid gap-1 rounded-md border border-stone-200 bg-white p-2 text-xs">
              <div className="grid grid-cols-[4.8rem_1fr] items-start gap-2">
                <dt className="font-semibold uppercase tracking-[0.08em] text-stone-500">
                  Pinyin
                </dt>
                <dd className="font-semibold uppercase tracking-[0.06em] text-amber-700">
                  {showPinyin ? item.pinyin : "..."}
                </dd>
              </div>
              <div className="grid grid-cols-[4.8rem_1fr] items-start gap-2">
                <dt className="font-semibold uppercase tracking-[0.08em] text-stone-500">
                  English
                </dt>
                <dd className="text-stone-700">
                  {showEnglish ? item.titleEn : "..."}
                </dd>
              </div>
            </dl>

            <div className="flex justify-end">
              <AudioButton
                audioUrl={item.audioUrl}
                fallbackText={item.titleZh}
              />
            </div>
          </article>
        ))}
      </div>

      <div className="hidden gap-2 sm:grid">
        {filtered.map((item) => (
          <div
            key={`desktop-${item._id}`}
            className="grid items-center gap-2 rounded-md border border-stone-200 bg-stone-50/70 p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-300 hover:bg-amber-50/70 hover:shadow-sm sm:grid-cols-[1.2fr_1.2fr_1.5fr_1fr_auto]"
          >
            <div className="text-4xl font-black leading-none text-red-700">
              {item.titleZh}
            </div>
            <div className="text-sm font-semibold uppercase tracking-[0.08em] text-amber-700">
              {showPinyin ? item.pinyin : "..."}
            </div>
            <div className="text-sm text-stone-700">
              {showEnglish ? item.titleEn : "..."}
            </div>
            <span className="inline-flex rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-semibold text-stone-600">
              {item.partsOfSpeech}
            </span>
            <AudioButton audioUrl={item.audioUrl} fallbackText={item.titleZh} />
          </div>
        ))}
      </div>
    </div>
  );
}
