import type { Genre, Sentence } from "./story-import.service";

export type Story = {
  _id: string;
  slug: string;
  titlePinyin?: string;
  titleEn: string;
  titleZh: string;
  hskLevel: number;
  genre: Genre;
  totalChapters: number;
  publishStatus: "draft" | "published";
  description: string;
  descriptionZh?: string;
  tags: string[];
  isFeatured?: boolean;
};

export type StoryToken = {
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

export type StoryChapter = {
  _id: string;
  story: string;
  chapterNumber: number;
  titleZh: string;
  titleEn: string;
  titlePinyin?: string;
  slug: string;
  rawText: string;
  tokens: StoryToken[];
  sentences: Sentence[];
  wordCount: number;
  audioUrl?: string;
  audioSegments?: StoryAudioSegment[];
  audioSegmentsStatus?: "generating" | "ready" | "incomplete";
  publishStatus: "draft" | "published";
  focusedWords?: string[];
};

export type StoryAudioSegment = {
  index: number;
  text: string;
  url: string;
  durationSeconds: number;
  voice: string;
  rate: string;
};
