import { useEffect, useMemo, useRef, useState } from "react";
import {
  extractHanziCharacters,
  splitToneSyllables,
} from "@/features/dictionary/components/dictionary-utils";

type HanziWriterInstance = {
  animateCharacter: () => Promise<void> | void;
};

type HanziWriterModule = {
  default: {
    create: (
      target: HTMLElement,
      character: string,
      options: Record<string, unknown>,
    ) => HanziWriterInstance;
  };
};

type VocabularyStrokeOrderProps = {
  word: string;
  pinyin: string;
};

type StrokeCardProps = {
  char: string;
  pinyin: string;
};

function StrokeCard({ char, pinyin }: StrokeCardProps) {
  const writerContainerRef = useRef<HTMLDivElement | null>(null);
  const [writerReady, setWriterReady] = useState(true);

  useEffect(() => {
    if (!writerContainerRef.current) {
      return;
    }

    let isDisposed = false;
    const container = writerContainerRef.current;
    container.innerHTML = "";
    setWriterReady(true);

    const createWriter = async () => {
      try {
        const { default: HanziWriter } =
          (await import("hanzi-writer")) as HanziWriterModule;

        if (isDisposed) {
          return;
        }

        const writer = HanziWriter.create(container, char, {
          width: 160,
          height: 160,
          padding: 6,
          showOutline: true,
          strokeAnimationSpeed: 0.9,
        });

        void writer.animateCharacter();
      } catch {
        if (!isDisposed) {
          setWriterReady(false);
        }
      }
    };

    void createWriter();

    return () => {
      isDisposed = true;
      container.innerHTML = "";
    };
  }, [char]);

  return (
    <section className="grid gap-2 rounded-md border border-stone-200 bg-white p-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-base font-semibold text-red-700">{char}</p>
        <p className="text-xs font-semibold tracking-[0.08em] text-amber-700">
          {pinyin || "N/A"}
        </p>
      </div>

      <div className="grid min-h-40 place-items-center rounded-md border border-stone-200 bg-stone-50 p-2">
        {writerReady ? (
          <div
            ref={writerContainerRef}
            aria-label={`Stroke order animation for ${char}`}
          />
        ) : (
          <span className="text-4xl font-black text-red-700">{char}</span>
        )}
      </div>
    </section>
  );
}

export function VocabularyStrokeOrder({
  word,
  pinyin,
}: VocabularyStrokeOrderProps) {
  const characters = useMemo(() => extractHanziCharacters(word), [word]);
  const toneSyllables = useMemo(() => splitToneSyllables(pinyin), [pinyin]);

  if (characters.length === 0) {
    return (
      <div className="rounded-md border border-stone-200 bg-white px-3 py-2 text-sm text-stone-600">
        Stroke animation is available for Hanzi entries.
      </div>
    );
  }

  return (
    <div className="grid gap-2">
      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-stone-500">
        Stroke Order
      </p>

      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {characters.map((char, index) => (
          <StrokeCard
            key={`${char}:${index}`}
            char={char}
            pinyin={toneSyllables[index] ?? toneSyllables[0] ?? ""}
          />
        ))}
      </div>
    </div>
  );
}
