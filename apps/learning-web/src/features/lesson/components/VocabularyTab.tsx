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
  const { showPinyin, showEnglish } = useLessonPreferencesStore();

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
    <div className="card list">
      <div className="toolbar">
        <input
          className="input"
          placeholder="Search by hanzi, pinyin, or English"
          value={query}
          onChange={(event) => {
            const next = new URLSearchParams(searchParams);
            next.set("q", event.target.value);
            setSearchParams(next, { replace: true });
          }}
        />
        <select
          className="select"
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

      {filtered.map((item) => (
        <div key={item._id} className="row cols-5">
          <div style={{ fontSize: "1.3rem" }}>{item.titleZh}</div>
          <div>{showPinyin ? item.pinyin : "• • •"}</div>
          <div>{showEnglish ? item.titleEn : "• • •"}</div>
          <span className="badge">{item.partsOfSpeech}</span>
          <AudioButton audioUrl={item.audioUrl} fallbackText={item.titleZh} />
        </div>
      ))}
    </div>
  );
}
