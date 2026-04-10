import { pinyin } from "pinyin-pro";

export function toPinyin(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) {
    return "";
  }

  return pinyin(trimmed, {
    toneType: "symbol",
    type: "array",
    nonZh: "consecutive",
  })
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

export function toPinyinOrSelf(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) {
    return "";
  }

  const generated = toPinyin(trimmed);
  return generated || trimmed;
}
