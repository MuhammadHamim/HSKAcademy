export const TONE_TEXT_CLASS: Record<number, string> = {
  1: "text-rose-600 dark:text-rose-400",
  2: "text-amber-600 dark:text-amber-400",
  3: "text-emerald-700 dark:text-emerald-400",
  4: "text-sky-700 dark:text-sky-400",
  5: "text-muted-foreground",
};

const TONE_MARKS: Record<string, number> = {
  ā: 1,
  ē: 1,
  ī: 1,
  ō: 1,
  ū: 1,
  ǖ: 1,
  á: 2,
  é: 2,
  í: 2,
  ó: 2,
  ú: 2,
  ǘ: 2,
  ń: 2,
  ǎ: 3,
  ě: 3,
  ǐ: 3,
  ǒ: 3,
  ǔ: 3,
  ǚ: 3,
  à: 4,
  è: 4,
  ì: 4,
  ò: 4,
  ù: 4,
  ǜ: 4,
};

export function getPinyinTone(syllable: string): number {
  const number = syllable.match(/[1-5]$/)?.[0];
  if (number) return Number(number);
  for (const character of syllable.toLowerCase()) {
    const tone = TONE_MARKS[character];
    if (tone) return tone;
  }
  return 5;
}

export function getToneTextClass(tone: number): string {
  return TONE_TEXT_CLASS[tone] ?? TONE_TEXT_CLASS[5] ?? "";
}
