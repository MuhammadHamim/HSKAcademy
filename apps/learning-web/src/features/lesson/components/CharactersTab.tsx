import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { pinyin } from "pinyin-pro";
import { X } from "lucide-react";
import type { LessonCharacter } from "@repo/types";
import { toLowercasePinyin } from "@/lib/pinyin";
import { HanziWritingPractice } from "@/features/hanzi/components/HanziWritingPractice";
import { ComingSoon } from "@/components/ComingSoon";

type CharactersTabProps = {
  characters: LessonCharacter[];
};

const RADICAL_LOOKUP: Record<string, string> = {
  "\u4f60": "\u4ebb",
  "\u597d": "\u5973",
  "\u5b66": "\u5b50",
  "\u4e60": "\u4e59",
  "\u6211": "\u6208",
  "\u4eec": "\u4ebb",
};

const STROKE_LOOKUP: Record<string, number> = {
  "\u4f60": 7,
  "\u597d": 6,
  "\u5b66": 8,
  "\u4e60": 3,
  "\u6211": 7,
  "\u4eec": 5,
};

function toCharacterPinyin(char: string): string {
  const generated = pinyin(char, {
    toneType: "symbol",
    type: "array",
    nonZh: "consecutive",
  })
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

  return toLowercasePinyin(generated) || "n/a";
}

function CharacterWriterOverlay({
  openChar,
  pinyin,
  onClose,
}: {
  openChar: string;
  pinyin?: string;
  onClose: () => void;
}) {
  if (typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      className="fixed inset-0 z-500 grid place-items-center bg-stone-900/35 p-3 dark:bg-slate-950/70"
      onClick={onClose}
    >
      <div
        className="custom-scrollbar max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-md border border-stone-200 bg-white p-4 shadow-xl dark:border-border dark:bg-card"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-xl font-black tracking-tight text-stone-900 dark:text-foreground">
            Stroke Order & Writing Practice
          </h3>

          <button
            type="button"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-stone-300 bg-white text-stone-700 shadow-sm transition-all duration-200 hover:border-red-200 hover:bg-red-50 hover:text-red-700 active:translate-y-0.5 dark:border-border dark:bg-card dark:text-foreground dark:hover:border-amber-500/45 dark:hover:bg-amber-500/14 dark:hover:text-amber-200"
            onClick={onClose}
            aria-label="Close character writing panel"
            title="Close"
          >
            <X size={14} aria-hidden />
          </button>
        </div>

        <div className="mx-auto w-full max-w-2xl">
          <HanziWritingPractice
            char={openChar}
            pinyin={pinyin}
            radical={RADICAL_LOOKUP[openChar]}
            strokeCount={STROKE_LOOKUP[openChar]}
            size="lg"
          />
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function CharactersTab({ characters }: CharactersTabProps) {
  const [openChar, setOpenChar] = useState<string | null>(null);

  const uniqueChars = useMemo(() => {
    const map = new Map<string, string>();
    characters.forEach((item) => {
      if (!map.has(item.char)) {
        map.set(item.char, toCharacterPinyin(item.char));
      }
    });

    return Array.from(map.entries()).map(([char, pinyin]) => ({
      char,
      pinyin,
    }));
  }, [characters]);

  return (
    <div className="grid gap-3 rounded-md border border-stone-200 bg-linear-to-br from-white to-rose-50/40 p-4 shadow-sm sm:p-5 dark:border-border dark:from-card dark:to-muted/45">
      {uniqueChars.length === 0 ? <ComingSoon title="Character updates are coming soon" description="Character practice for this lesson is being prepared." /> : null}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {uniqueChars.map((item) => (
          <button
            type="button"
            key={item.char}
            className="grid cursor-pointer gap-1 rounded-md border border-stone-200 bg-stone-50/70 px-3 py-4 text-center transition-all duration-200 hover:-translate-y-0.5 hover:border-red-200 hover:bg-red-50/70 hover:shadow-sm active:translate-y-0.5 dark:border-border dark:bg-card/85 dark:hover:border-amber-500/45 dark:hover:bg-amber-500/16"
            onClick={() => setOpenChar(item.char)}
          >
            <div className="learning-zh-contrast hanzi-text text-6xl font-normal leading-none text-foreground">
              {item.char}
            </div>
            <div className="text-xs font-semibold lowercase tracking-widest text-amber-700 dark:text-amber-300">
              {item.pinyin || "-"}
            </div>
          </button>
        ))}
      </div>

      {openChar ? (
        <CharacterWriterOverlay
          openChar={openChar}
          pinyin={uniqueChars.find((entry) => entry.char === openChar)?.pinyin}
          onClose={() => setOpenChar(null)}
        />
      ) : null}
    </div>
  );
}
