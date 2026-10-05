import { lazy, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { pinyin } from "pinyin-pro";
import { toLowercasePinyin } from "@/lib/pinyin";
import { extractHanziCharacters } from "./dictionary-utils";

const HanziStrokeOrderList = lazy(async () => {
  const module = await import("./HanziStrokeOrderList");
  return { default: module.HanziStrokeOrderList };
});

type SelectionPinyinModalProps = {
  text: string;
  onClose: () => void;
};

function getCharacterPinyin(character: string): string {
  const generated = pinyin(character, {
    toneType: "symbol",
    type: "array",
    nonZh: "consecutive",
  })
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

  return toLowercasePinyin(generated) || "n/a";
}

export function SelectionPinyinModal({
  text,
  onClose,
}: SelectionPinyinModalProps) {
  const characters = useMemo(() => extractHanziCharacters(text), [text]);
  const characterPinyin = useMemo(
    () => characters.map((character) => getCharacterPinyin(character)),
    [characters],
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [onClose]);

  if (typeof document === "undefined" || characters.length === 0) {
    return null;
  }

  return createPortal(
    <div
      id="selection-pinyin-modal"
      className="fixed inset-0 z-500 grid place-items-center bg-stone-900/35 p-3 dark:bg-slate-950/70"
      role="dialog"
      aria-modal="true"
      aria-labelledby="selection-pinyin-title"
      onClick={onClose}
    >
      <section
        className="custom-scrollbar max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-md border border-stone-200 bg-white p-4 shadow-xl dark:border-border dark:bg-card sm:p-5"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-stone-500">
              Selected Chinese
            </p>
            <h2
              id="selection-pinyin-title"
              className="mt-1 wrap-break-word text-2xl font-black tracking-tight text-stone-900 dark:text-foreground"
            >
              {characters.join("")}
            </h2>
            <p className="mt-1 text-sm text-stone-500">
              Pinyin and stroke order for each character
            </p>
          </div>

          <button
            type="button"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-stone-300 bg-white text-stone-700 shadow-sm transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 dark:border-border dark:bg-card dark:text-foreground"
            onClick={onClose}
            aria-label="Close pinyin modal"
            title="Close"
          >
            <X size={15} aria-hidden />
          </button>
        </header>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {characters.map((character, index) => (
            <details
              key={`${character}:${index}`}
              className="group rounded-md border border-stone-200 bg-stone-50 p-3 dark:border-border dark:bg-muted/20"
              open={characters.length <= 2}
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
                <span className="flex min-w-0 items-center gap-3">
                  <span className="text-4xl font-black leading-none text-red-700">
                    {character}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-base font-semibold text-amber-700">
                      {characterPinyin[index]}
                    </span>
                    <span className="block text-xs text-stone-500">
                      {characters.length > 2
                        ? "Tap to show stroke order"
                        : "Stroke order"}
                    </span>
                  </span>
                </span>
                <span className="shrink-0 text-xs font-semibold text-stone-400 group-open:hidden">
                  Show
                </span>
              </summary>

              <div className="mt-3 border-t border-stone-200 pt-3 dark:border-border">
                <HanziStrokeOrderList
                  word={character}
                  pinyinNumbered={characterPinyin[index] ?? ""}
                />
              </div>
            </details>
          ))}
        </div>
      </section>
    </div>,
    document.body,
  );
}