import { Document, Types } from "mongoose";

export interface IStoryToken {
  index: number;
  hanzi: string;
  pinyin: string;       // tone marks e.g. "pǎo bù"
  pinyinNumbered: string; // e.g. "pao3 bu4"
  tones: number[];      // [3, 4] per syllable
  hskLevel: number | null;
  wordId?: string;      // dictionary ref
  isWord: boolean;
  isParagraphBreak?: boolean;
}

export interface IWordTiming {
  tokenIndex: number;
  startMs: number;
  endMs: number;
}

export interface IStoryChapterAudioMeta {
  cloudinaryPublicId?: string;
  source?: string;
  purpose?: string;
  uploadScopeKey?: string;
  assignedAt?: Date;
}

export interface IStoryChapter {
  story: Types.ObjectId;
  chapterNumber: number;
  titleZh: string;
  titleEn: string;
  titlePinyin: string;
  slug: string;
  rawText: string;             // original Chinese text as entered by admin
  tokens: IStoryToken[];       // processed tokens (populated after text processing)
  tokensProcessedAt?: Date;    // when text was last processed
  audioUrl?: string;           // Cloudinary MP3 URL
  audioMeta?: IStoryChapterAudioMeta;
  audioDurationMs?: number;
  wordTimings?: IWordTiming[];
  timingSource?: "estimated" | "aligned"; // how timings were generated
  publishStatus: "draft" | "published";
  readingTimeMinutes?: number;
  wordCount?: number;
}

export interface IStoryChapterDocument extends Document, IStoryChapter {
  createdAt: Date;
  updatedAt: Date;
}

export interface ICreateStoryChapterInput
  extends Omit<IStoryChapter, "story" | "tokens" | "wordTimings"> {
  story: string;
  tokens?: IStoryToken[];
  wordTimings?: IWordTiming[];
}

export type IUpdateStoryChapterInput = Partial<ICreateStoryChapterInput>;
