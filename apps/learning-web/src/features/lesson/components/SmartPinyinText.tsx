import { useMemo } from "react";
import { pinyin } from "pinyin-pro";
import { getPinyinTone, getToneTextClass } from "@/lib/chinese-tone";

const HANZI = /[\u3400-\u9fff\uf900-\ufaff]/u;
const WORD_SEGMENTER =
  typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter("zh-CN", { granularity: "word" })
    : null;

type SmartPinyinSegment = {
  text: string;
  syllables: string[];
  tones: number[];
};

function buildSmartPinyinSegments(
  chinese: string,
  pinyinText?: string,
): SmartPinyinSegment[] {
  const generatedPinyin = pinyin(chinese, {
    type: "array",
    toneType: "symbol",
  });
  const characters = Array.from(chinese);
  const suppliedPinyin = pinyinText?.match(/[\p{L}üv]+[1-5]?/giu) ?? [];
  const hanziCount = characters.filter((character) =>
    HANZI.test(character),
  ).length;
  const syllables =
    suppliedPinyin.length === hanziCount ? suppliedPinyin : generatedPinyin;
  const pieces = WORD_SEGMENTER
    ? Array.from(WORD_SEGMENTER.segment(chinese), ({ segment }) => segment)
    : characters;
  let characterIndex = 0;
  let hanziIndex = 0;

  return pieces.map((text) => {
    const wordSyllables: string[] = [];
    const tones: number[] = [];
    for (const character of Array.from(text)) {
      const syllable =
        syllables[syllables === generatedPinyin ? characterIndex : hanziIndex];
      if (HANZI.test(character)) {
        hanziIndex += 1;
        if (syllable) {
          wordSyllables.push(syllable);
          tones.push(getPinyinTone(syllable));
        }
      }
      characterIndex += 1;
    }
    return { text, syllables: wordSyllables, tones };
  });
}

export type SmartPinyinTextProps = {
  chinese: string;
  pinyinText?: string;
  showPinyin: boolean;
  toneColors: boolean;
};

/** Renders aligned, word-wise ruby pinyin and optional tone-colored Hanzi. */
export function SmartPinyinText({
  chinese,
  pinyinText,
  showPinyin,
  toneColors,
}: SmartPinyinTextProps) {
  const segments = useMemo(
    () => buildSmartPinyinSegments(chinese, pinyinText),
    [chinese, pinyinText],
  );

  return (
    <>
      {segments.map(({ text, syllables, tones }, segmentIndex) => {
        const hasHanzi = Array.from(text).some((character) =>
          HANZI.test(character),
        );
        let localHanziIndex = 0;
        const base = Array.from(text).map((character, index) => {
          if (!HANZI.test(character)) return character;
          const tone = tones[localHanziIndex++];
          return toneColors && tone ? (
            <span
              key={`${segmentIndex}:${index}:${character}`}
              className={`font-[inherit] ${getToneTextClass(tone)}`}
            >
              {character}
            </span>
          ) : (
            <span
              key={`${segmentIndex}:${index}:${character}`}
              className="font-[inherit]"
            >
              {character}
            </span>
          );
        });

        if (!hasHanzi) {
          return <span key={`${segmentIndex}:${text}`}>{text}</span>;
        }

        if (!showPinyin) {
          return (
            <span
              key={`${segmentIndex}:${text}`}
              className="whitespace-normal break-words [overflow-wrap:anywhere]"
            >
              {base}
            </span>
          );
        }

        return (
          <ruby
            key={`${segmentIndex}:${text}`}
            className="ruby-word align-baseline whitespace-normal break-words [overflow-wrap:anywhere]"
          >
            {base}
            {showPinyin && syllables.length ? (
              <rt className="mb-[0.18em] select-none whitespace-nowrap text-[0.38em] font-normal leading-none text-muted-foreground">
                {syllables.map((syllable, index) => (
                  <span
                    key={`${index}:${syllable}`}
                    className={
                      toneColors
                        ? getToneTextClass(tones[index] ?? 5)
                        : undefined
                    }
                  >
                    {index ? " " : ""}
                    {syllable}
                  </span>
                ))}
              </rt>
            ) : null}
          </ruby>
        );
      })}
    </>
  );
}
