import { Volume2 } from "lucide-react";
import type { IDictionarySearchItem } from "@repo/types";
import { toLowercasePinyin } from "@/lib/pinyin";
import { formatMatchType, formatPinyinWithTone } from "./dictionary-utils";

type DictionaryResultCardProps = {
  item: IDictionarySearchItem;
  active: boolean;
  selected: boolean;
  onHover: () => void;
  onSelect: () => void;
  onPronounce: () => void;
};

export function DictionaryResultCard({
  item,
  active,
  selected,
  onHover,
  onSelect,
  onPronounce,
}: DictionaryResultCardProps) {
  const pinyinWithTone = formatPinyinWithTone(item.pinyinNumbered);
  const displayPinyin = toLowercasePinyin(
    pinyinWithTone || item.pinyinNumbered,
  );

  return (
    <li>
      <article
        role="button"
        tabIndex={0}
        className={[
          "grid cursor-pointer gap-1 rounded-md border px-3 py-2 text-left transition",
          active || selected
            ? "border-red-300 bg-red-50"
            : "border-stone-200 bg-white hover:border-red-200 hover:bg-red-50/40",
        ].join(" ")}
        onMouseEnter={onHover}
        onClick={onSelect}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onSelect();
          }
        }}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-lg font-black leading-none text-red-700">
              {item.simplified}
            </p>
            <p className="mt-1 truncate text-xs font-semibold tracking-[0.04em] text-amber-700">
              {displayPinyin}
            </p>
          </div>

          <button
            type="button"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-stone-200 bg-white text-stone-600 transition hover:border-red-200 hover:text-red-700"
            onClick={(event) => {
              event.stopPropagation();
              onPronounce();
            }}
            aria-label={`Pronounce ${item.simplified}`}
          >
            <Volume2 size={14} aria-hidden />
          </button>
        </div>

        <p className="line-clamp-2 text-xs text-stone-600">
          {item.englishDefinitions.join("; ")}
        </p>

        <div className="flex items-center justify-between gap-2 text-[11px] text-stone-500">
          <span>{formatMatchType(item.matchType)}</span>
          <span>
            {item.hskLevel != null ? `HSK ${item.hskLevel}` : "HSK N/A"}
          </span>
        </div>
      </article>
    </li>
  );
}
