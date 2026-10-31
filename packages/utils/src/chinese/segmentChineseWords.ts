const HAN_CHARACTERS = /\p{Script=Han}/u;

export type ChineseWordSegment = {
  text: string;
  isWord: boolean;
};

/**
 * Splits Chinese text into lexical words using the runtime's ICU Chinese
 * dictionary. The pinyin-pro `AllSegment` format is character based, not a
 * word tokenizer, so it should not be used to create reader word tokens.
 */
export function segmentChineseWords(text: string): ChineseWordSegment[] {
  if (typeof Intl.Segmenter !== "function") {
    return (text.match(/[\p{Script=Han}]+|[^\p{Script=Han}]+/gu) ?? []).map(
      (part) => ({
        text: part,
        isWord: HAN_CHARACTERS.test(part),
      }),
    );
  }

  const segmenter = new Intl.Segmenter("zh-CN", { granularity: "word" });
  return Array.from(segmenter.segment(text), ({ segment, isWordLike }) => ({
    text: segment,
    isWord: Boolean(isWordLike && HAN_CHARACTERS.test(segment)),
  }));
}
