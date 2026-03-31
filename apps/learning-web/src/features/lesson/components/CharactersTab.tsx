import { useEffect, useMemo, useRef, useState } from "react";
import { pinyin } from "pinyin-pro";
import type { LessonCharacter } from "@repo/queries";

type CharactersTabProps = {
  characters: LessonCharacter[];
};

type HanziWriterModule = {
  default: {
    create: (
      target: HTMLElement,
      character: string,
      options: Record<string, unknown>,
    ) => {
      animateCharacter: () => Promise<void> | void;
    };
  };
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

  return generated || "N/A";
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
  const writerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!writerRef.current) return;

    let isDisposed = false;
    writerRef.current.innerHTML = "";

    const createWriter = async () => {
      try {
        const { default: HanziWriter } =
          (await import("hanzi-writer")) as HanziWriterModule;
        if (!writerRef.current || isDisposed) {
          return;
        }

        const writer = HanziWriter.create(writerRef.current, openChar, {
          width: 260,
          height: 260,
          padding: 8,
          showOutline: true,
          strokeAnimationSpeed: 0.9,
        });

        void writer.animateCharacter();
      } catch {
        // Render fallback char if animation data fails to load.
        if (writerRef.current && !isDisposed) {
          writerRef.current.innerHTML = `<div style="font-size:72px;text-align:center;line-height:260px;">${openChar}</div>`;
        }
      }
    };

    void createWriter();

    return () => {
      isDisposed = true;
    };
  }, [openChar]);

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-stone-900/35 p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-md border border-stone-200 bg-white p-4 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xl font-black tracking-tight text-stone-900">
            Stroke Order
          </h3>
          <button
            type="button"
            className="inline-flex h-9 cursor-pointer items-center justify-center rounded-md border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-700 shadow-sm transition-all duration-200 hover:border-red-200 hover:bg-red-50 hover:text-red-700 active:translate-y-0.5"
            onClick={onClose}
          >
            Close
          </button>
        </div>
        <div className="grid place-items-center py-3">
          <div ref={writerRef} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-stone-600">
          <span>Pinyin: {pinyin || "N/A"}</span>
          <span>Radical: {RADICAL_LOOKUP[openChar] ?? "Unknown"}</span>
          <span>Strokes: {STROKE_LOOKUP[openChar] ?? "Unknown"}</span>
        </div>
      </div>
    </div>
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
    <div className="grid gap-3 rounded-md border border-stone-200 bg-gradient-to-br from-white to-rose-50/40 p-4 shadow-sm sm:p-5">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {uniqueChars.map((item) => (
          <button
            type="button"
            key={item.char}
            className="grid cursor-pointer gap-1 rounded-md border border-stone-200 bg-stone-50/70 px-3 py-4 text-center transition-all duration-200 hover:-translate-y-0.5 hover:border-red-200 hover:bg-red-50/70 hover:shadow-sm active:translate-y-0.5"
            onClick={() => setOpenChar(item.char)}
          >
            <div className="text-6xl font-medium leading-none text-red-700">
              {item.char}
            </div>
            <div className="text-xs font-semibold lowercase tracking-[0.1em] text-amber-700">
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
