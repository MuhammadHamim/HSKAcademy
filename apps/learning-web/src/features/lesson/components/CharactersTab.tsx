import { useEffect, useMemo, useRef, useState } from "react";
import HanziWriter from "hanzi-writer";
import type { LessonCharacter } from "@repo/queries";

type CharactersTabProps = {
  characters: LessonCharacter[];
};

const RADICAL_LOOKUP: Record<string, string> = {
  你: "亻",
  好: "女",
  学: "子",
  习: "乙",
  我: "戈",
  们: "亻",
};

const STROKE_LOOKUP: Record<string, number> = {
  你: 7,
  好: 6,
  学: 8,
  习: 3,
  我: 7,
  们: 5,
};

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

    writerRef.current.innerHTML = "";

    try {
      const writer = HanziWriter.create(writerRef.current, openChar, {
        width: 260,
        height: 260,
        padding: 8,
        showOutline: true,
        strokeAnimationSpeed: 0.9,
      });

      writer.animateCharacter();
    } catch {
      // Render fallback char if animation data fails to load.
      if (writerRef.current) {
        writerRef.current.innerHTML = `<div style=\"font-size:72px;text-align:center;line-height:260px;\">${openChar}</div>`;
      }
    }
  }, [openChar]);

  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="overlay-card"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="toolbar" style={{ justifyContent: "space-between" }}>
          <h3 style={{ margin: 0 }}>Stroke Order</h3>
          <button type="button" className="button ghost" onClick={onClose}>
            Close
          </button>
        </div>
        <div
          style={{ display: "grid", placeItems: "center", padding: "0.8rem 0" }}
        >
          <div ref={writerRef} />
        </div>
        <div className="toolbar" style={{ justifyContent: "space-between" }}>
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
    const map = new Map<string, string | undefined>();
    characters.forEach((item) => map.set(item.char, item.pinyin));
    return Array.from(map.entries()).map(([char, pinyin]) => ({
      char,
      pinyin,
    }));
  }, [characters]);

  return (
    <div className="card list">
      <div className="character-grid">
        {uniqueChars.map((item) => (
          <button
            type="button"
            key={item.char}
            className="character-card"
            onClick={() => setOpenChar(item.char)}
          >
            <div style={{ fontSize: "2rem" }}>{item.char}</div>
            <div style={{ fontSize: "0.85rem", color: "var(--muted)" }}>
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
