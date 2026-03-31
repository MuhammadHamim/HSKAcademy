import { useEffect, useMemo, useRef, useState } from "react";
import { RefreshCcw } from "lucide-react";
import { extractHanziCharacters, splitToneSyllables } from "./dictionary-utils";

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

type HanziStrokeOrderListProps = {
  word: string;
  pinyinNumbered: string;
};

type HanziStrokeCardProps = {
  char: string;
  pinyin: string;
};

function HanziStrokeCard({ char, pinyin }: HanziStrokeCardProps) {
  const writerContainerRef = useRef<HTMLDivElement | null>(null);
  const writerInstanceRef = useRef<HanziWriterInstance | null>(null);
  const [writerReady, setWriterReady] = useState(true);

  useEffect(() => {
    if (!writerContainerRef.current) {
      return;
    }

    let isDisposed = false;
    const container = writerContainerRef.current;
    container.innerHTML = "";
    writerInstanceRef.current = null;
    setWriterReady(true);

    const createWriter = async () => {
      try {
        const { default: HanziWriter } =
          (await import("hanzi-writer")) as HanziWriterModule;

        if (isDisposed) {
          return;
        }

        const writer = HanziWriter.create(container, char, {
          width: 220,
          height: 220,
          padding: 10,
          showOutline: true,
          strokeAnimationSpeed: 0.9,
        });

        writerInstanceRef.current = writer;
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
      writerInstanceRef.current = null;
    };
  }, [char]);

  return (
    <section className="grid gap-2 rounded-md border border-stone-200 bg-white p-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-lg font-black leading-none text-red-700">{char}</p>
          <p className="mt-1 text-xs font-semibold tracking-[0.04em] text-amber-700">
            {pinyin || "N/A"}
          </p>
        </div>

        <button
          type="button"
          className="inline-flex h-7 items-center gap-1 rounded-md border border-stone-200 bg-white px-2 text-xs font-semibold text-stone-700 transition hover:border-red-200 hover:text-red-700"
          onClick={() => {
            if (!writerInstanceRef.current) {
              return;
            }
            void writerInstanceRef.current.animateCharacter();
          }}
          aria-label={`Replay stroke animation for ${char}`}
        >
          <RefreshCcw size={12} aria-hidden />
          Replay
        </button>
      </div>

      <div className="grid min-h-56 place-items-center rounded-md border border-stone-200 bg-stone-50 p-2">
        {writerReady ? (
          <div
            ref={writerContainerRef}
            aria-label={`Stroke order animation for ${char}`}
          />
        ) : (
          <span className="text-6xl font-black text-red-700">{char}</span>
        )}
      </div>
    </section>
  );
}

export function HanziStrokeOrderList({
  word,
  pinyinNumbered,
}: HanziStrokeOrderListProps) {
  const characters = useMemo(() => extractHanziCharacters(word), [word]);
  const toneSyllables = useMemo(
    () => splitToneSyllables(pinyinNumbered),
    [pinyinNumbered],
  );

  if (characters.length === 0) {
    return (
      <section className="grid gap-2 rounded-md border border-stone-200 bg-white p-3">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-stone-500">
          Stroke Order
        </p>
        <p className="text-sm text-stone-600">
          Stroke animation is available for Hanzi entries.
        </p>
      </section>
    );
  }

  return (
    <div className="grid gap-3">
      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-stone-500">
        Stroke Order
      </p>

      {characters.map((char, index) => (
        <HanziStrokeCard
          key={`${char}:${index}`}
          char={char}
          pinyin={toneSyllables[index] ?? toneSyllables[0] ?? ""}
        />
      ))}
    </div>
  );
}
