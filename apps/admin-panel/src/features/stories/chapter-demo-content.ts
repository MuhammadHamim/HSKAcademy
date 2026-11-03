import type { ChapterDraft } from "./story-import.service";

export const CHAPTER_JSON_EXAMPLE = JSON.stringify(
  {
    titleEn: "The Teacher in the Park",
    titleZh: "公园里的老师",
    titlePinyin: "Gōngyuán lǐ de lǎoshī",
    publishStatus: "draft",
    focusedWords: ["遇见", "散步"],
    paragraphs: [
      {
        hanzi: "星期六早上，李明在公园里遇见了他的老师。",
        translation:
          "On Saturday morning, Li Ming met his teacher in the park.",
      },
      {
        hanzi: "老师正在湖边散步，还带着一只小狗。",
        translation:
          "The teacher was walking by the lake and had brought a little dog.",
      },
    ],
  } satisfies ChapterDraft,
  null,
  2,
);

export const CHAPTER_JSON_PROMPT = `Create one Chinese story chapter for the selected story. Return valid JSON only, without markdown or comments. Follow the exact schema below. Use one Chinese sentence or line per paragraphs item and provide its natural English meaning in translation. Do not include word glosses; the reader checks the HSK vocabulary collection for word meanings. Use simplified Chinese.\n\n${CHAPTER_JSON_EXAMPLE}`;
