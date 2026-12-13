import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { pinyin } from "pinyin-pro";
import { segmentChineseWords } from "@repo/utils/chinese/segmentChineseWords";
import { firestoreDb } from "@/lib/firebase/client";

export type Genre =
  | "slice-of-life"
  | "mystery"
  | "romance"
  | "sci-fi"
  | "historical"
  | "wuxia"
  | "adventure"
  | "horror"
  | "comedy"
  | "other";
export type Sentence = {
  hanzi: string;
  translation: string;
};
type Token = {
  index: number;
  hanzi: string;
  pinyin: string;
  pinyinNumbered: string;
  tones: number[];
  hskLevel: number | null;
  isWord: boolean;
  isParagraphBreak?: boolean;
  sentenceMeaningEn?: string;
};
export type StoryDraft = {
  titleEn: string;
  titleZh: string;
  titlePinyin?: string;
  slug?: string;
  hskLevel: number;
  genre: Genre;
  description: string;
  descriptionZh?: string;
  tags?: string[];
  isFeatured?: boolean;
  publishStatus?: "draft" | "published";
};
export type ChapterDraft = {
  titleEn: string;
  titleZh: string;
  titlePinyin?: string;
  audioUrl?: string;
  publishStatus?: "draft" | "published";
  paragraphs: Sentence[];
  focusedWords?: string[];
};

const slugify = (value: string) =>
  value
    .toLocaleLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const makeChapterSlug = (chapterNumber: number, title: string) =>
  `chapter-${chapterNumber}-${slugify(title)}`;
const MAX_CHAPTER_PARAGRAPHS = 500;
const MAX_CHAPTER_CHARACTERS = 24_000;
const MAX_CHAPTER_TOKENS = 5_000;
const MAX_CHAPTER_DOCUMENT_BYTES = 800 * 1024;

export function isChapterDraft(value: unknown): value is ChapterDraft {
  if (!value || typeof value !== "object") return false;
  const data = value as Partial<ChapterDraft>;
  return (
    typeof data.titleEn === "string" &&
    data.titleEn.trim().length > 0 &&
    data.titleEn.length <= 160 &&
    typeof data.titleZh === "string" &&
    data.titleZh.trim().length > 0 &&
    data.titleZh.length <= 120 &&
    (data.titlePinyin === undefined ||
      (typeof data.titlePinyin === "string" &&
        data.titlePinyin.length <= 240)) &&
    (data.audioUrl === undefined ||
      (typeof data.audioUrl === "string" && data.audioUrl.length <= 2048)) &&
    (data.publishStatus === undefined ||
      data.publishStatus === "draft" ||
      data.publishStatus === "published") &&
    (data.focusedWords === undefined ||
      (Array.isArray(data.focusedWords) &&
        data.focusedWords.length <= 50 &&
        data.focusedWords.every(
          (word) =>
            typeof word === "string" &&
            word.trim().length > 0 &&
            word.trim().length <= 40,
        ))) &&
    Array.isArray(data.paragraphs) &&
    data.paragraphs.length > 0 &&
    data.paragraphs.length <= MAX_CHAPTER_PARAGRAPHS &&
    data.paragraphs.every(
      (paragraph) =>
        !!paragraph &&
        typeof paragraph.hanzi === "string" &&
        paragraph.hanzi.trim().length > 0 &&
        paragraph.hanzi.length <= 12000 &&
        typeof paragraph.translation === "string" &&
        paragraph.translation.trim().length > 0 &&
        paragraph.translation.length <= 4000,
    )
  );
}
function makeTokens(paragraphs: Sentence[]): Token[] {
  const tokens: Token[] = [];
  const pushBreak = () =>
    tokens.push({
      index: tokens.length,
      hanzi: "",
      pinyin: "",
      pinyinNumbered: "",
      tones: [],
      hskLevel: null,
      isWord: false,
      isParagraphBreak: true,
    });
  paragraphs.forEach((sentence, paragraphIndex) => {
    if (paragraphIndex) pushBreak();
    for (const part of segmentChineseWords(sentence.hanzi)) {
      const reading = part.isWord ? pinyin(part.text, { toneType: "num" }) : "";
      const tones = [...reading.matchAll(/[1-5]/g)].map((match) =>
        Number(match[0]),
      );
      tokens.push({
        index: tokens.length,
        hanzi: part.text,
        pinyin: part.isWord ? pinyin(part.text) : "",
        pinyinNumbered: reading,
        tones,
        hskLevel: null,
        isWord: part.isWord,
        ...(sentence.translation
          ? { sentenceMeaningEn: sentence.translation }
          : {}),
      });
    }
  });
  return tokens;
}
function toStoryDoc(draft: StoryDraft, now: string, totalChapters = 0) {
  const slug = slugify(draft.slug || draft.titleEn);
  if (!slug) throw new Error("The story needs an English title or slug.");
  const cleanDraft = Object.fromEntries(
    Object.entries(draft).filter(([, value]) => value !== undefined),
  ) as StoryDraft;
  return {
    ...cleanDraft,
    slug,
    titlePinyin: draft.titlePinyin || pinyin(draft.titleZh),
    tags: draft.tags ?? [],
    isFeatured: draft.isFeatured ?? false,
    totalChapters,
    publishStatus: draft.publishStatus ?? "draft",
    createdAt: now,
    updatedAt: now,
  };
}

export async function persistStoryMetadata(
  draft: StoryDraft,
  existingId?: string,
) {
  const now = new Date().toISOString();
  const slugBase = slugify(draft.slug || draft.titleEn);
  if (!slugBase) throw new Error("Add an English title to create a story.");

  let slug = slugBase;
  let suffix = 2;
  while (true) {
    const matches = await getDocs(
      query(collection(firestoreDb, "stories"), where("slug", "==", slug)),
    );
    if (matches.docs.every((match) => match.id === existingId)) break;
    slug = `${slugBase}-${suffix++}`;
  }

  const storyId = existingId ?? doc(collection(firestoreDb, "stories")).id;
  const ref = doc(firestoreDb, "stories", storyId);
  const existing = existingId ? await getDoc(ref) : null;
  const totalChapters = Number(existing?.data()?.totalChapters ?? 0);
  const story = toStoryDoc({ ...draft, slug }, now, totalChapters);
  story.createdAt = String(existing?.data()?.createdAt ?? now);
  await setDoc(ref, story);
  return { id: storyId, story };
}

export async function persistSingleChapter(
  storyId: string,
  draft: ChapterDraft,
  chapterNumber: number,
  existingChapterId?: string,
  storyStatus: "draft" | "published" = "draft",
) {
  const now = new Date().toISOString();
  const chapterId =
    existingChapterId ?? `chapter-${String(chapterNumber).padStart(2, "0")}`;
  const sentences = draft.paragraphs.map(({ hanzi, translation }) => ({
    hanzi,
    translation,
  }));
  const rawText = sentences.map((line) => line.hanzi).join("\n\n");
  const tokens = makeTokens(sentences);
  if (
    rawText.length > MAX_CHAPTER_CHARACTERS ||
    tokens.length > MAX_CHAPTER_TOKENS
  ) {
    throw new Error(
      "Keep a chapter under 24,000 characters and 5,000 word tokens.",
    );
  }
  const chapterRef = doc(
    firestoreDb,
    "stories",
    storyId,
    "chapters",
    chapterId,
  );
  const existing = await getDoc(chapterRef);
  const existingData = existing.data();
  const canKeepAudioSegments = existingData?.rawText === rawText;
  const chapter = {
    story: storyId,
    chapterNumber,
    titleZh: draft.titleZh,
    titleEn: draft.titleEn,
    titlePinyin: draft.titlePinyin || pinyin(draft.titleZh),
    slug: makeChapterSlug(chapterNumber, draft.titleEn),
    rawText,
    sentences,
    tokens,
    tokensProcessedAt: now,
    wordCount: tokens.filter((token) => token.isWord).length,
    readingTimeMinutes: Math.max(1, Math.ceil(rawText.length / 300)),
    publishStatus: draft.publishStatus ?? storyStatus,
    createdAt: String(existing.data()?.createdAt ?? now),
    updatedAt: now,
    ...(draft.audioUrl?.trim()
      ? { audioUrl: draft.audioUrl.trim() }
      : canKeepAudioSegments && existingData?.audioUrl
        ? { audioUrl: existingData.audioUrl }
        : {}),
    ...(draft.audioUrl?.trim() &&
    draft.audioUrl.trim() !== existingData?.audioUrl
      ? { audioSegments: [], audioSegmentsStatus: "incomplete" }
      : {}),
    ...(canKeepAudioSegments &&
    (!draft.audioUrl?.trim() ||
      draft.audioUrl.trim() === existingData?.audioUrl) &&
    Array.isArray(existingData?.audioSegments)
      ? {
          audioSegments: existingData.audioSegments,
          audioSegmentsStatus: existingData.audioSegmentsStatus,
          ...(typeof existingData.audioDurationMs === "number"
            ? { audioDurationMs: existingData.audioDurationMs }
            : {}),
        }
      : {}),
  };
  const documentBytes = new TextEncoder().encode(JSON.stringify(chapter)).byteLength;
  if (documentBytes > MAX_CHAPTER_DOCUMENT_BYTES) {
    throw new Error(
      "This chapter is too large to store as one Firestore document. Split it into shorter chapters.",
    );
  }
  await setDoc(chapterRef, chapter);
  await setDoc(doc(chapterRef, "focusedWords", "content"), {
    words: [
      ...new Set(
        (draft.focusedWords ?? []).map((word) => word.trim()).filter(Boolean),
      ),
    ],
    updatedAt: now,
  });
  const storyRef = doc(firestoreDb, "stories", storyId);
  const storySnapshot = await getDoc(storyRef);
  const currentCount = Number(storySnapshot.data()?.totalChapters ?? 0);
  if (chapterNumber > currentCount) {
    await updateDoc(storyRef, { totalChapters: chapterNumber, updatedAt: now });
  }
  return chapterId;
}
