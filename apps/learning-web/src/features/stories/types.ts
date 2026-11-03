export type StoryGenre =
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

export const STORY_GENRES: { value: StoryGenre; label: string }[] = [
  { value: "slice-of-life", label: "Slice of Life" },
  { value: "mystery", label: "Mystery" },
  { value: "romance", label: "Romance" },
  { value: "sci-fi", label: "Sci-Fi" },
  { value: "historical", label: "Historical" },
  { value: "wuxia", label: "Wuxia" },
  { value: "adventure", label: "Adventure" },
  { value: "horror", label: "Horror" },
  { value: "comedy", label: "Comedy" },
  { value: "other", label: "Other" },
];

export interface IStory {
  _id: string;
  slug: string;
  titleZh: string;
  titleEn: string;
  titlePinyin: string;
  hskLevel: number;
  genre: StoryGenre;
  coverImageUrl?: string;
  description: string;
  descriptionZh?: string;
  totalChapters: number;
  publishStatus: "draft" | "published";
  tags: string[];
  isFeatured: boolean;
  difficultyNote?: string;
  readingTimeMinutes?: number;
  createdAt: string;
  updatedAt: string;
}

export interface IStoryToken {
  index: number;
  hanzi: string;
  pinyin: string;
  pinyinNumbered: string;
  tones: number[];
  hskLevel: number | null;
  isWord: boolean;
  sentenceMeaningEn?: string;
  isParagraphBreak?: boolean;
}

export interface IWordTiming {
  tokenIndex: number;
  startMs: number;
  endMs: number;
}

export interface IStoryAudioSegment {
  index: number;
  text: string;
  url: string;
  durationSeconds: number;
  voice: string;
  rate: string;
}

export interface IStoryChapter {
  _id: string;
  story: string;
  chapterNumber: number;
  titleZh: string;
  titleEn: string;
  titlePinyin: string;
  slug: string;
  rawText: string;
  tokens: IStoryToken[];
  sentences?: Array<{ hanzi: string; translation: string }>;
  tokensProcessedAt?: string;
  audioUrl?: string;
  audioSegments?: IStoryAudioSegment[];
  audioSegmentsStatus?: "generating" | "ready" | "incomplete";
  audioDurationMs?: number;
  wordTimings?: IWordTiming[];
  timingSource?: "estimated" | "aligned";
  publishStatus: "draft" | "published";
  readingTimeMinutes?: number;
  wordCount?: number;
  createdAt: string;
  updatedAt: string;
  focusedWords?: string[];
}

export interface IStoryProgress {
  _id?: string;
  userId: string;
  story: string | IStory;
  lastChapterNumber: number;
  completedChapterNumbers: number[];
  scrollProgressByChapter: Record<string, number>;
  lastReadAt: string;
  totalReadingTimeMs: number;
}

export interface ReaderSettings {
  pinyinMode: "off" | "smart" | "all";
  fontSizePx: number;
  toneColors: boolean;
  showTranslation: boolean;
  playbackRate: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}
