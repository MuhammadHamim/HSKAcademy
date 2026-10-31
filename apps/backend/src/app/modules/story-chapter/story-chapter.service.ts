import { injectable, inject } from "tsyringe";
import { Types } from "mongoose";
import { BaseService } from "@/lib/core/BaseService.js";
import { QueryBuilder } from "@/lib/core/QueryBuilder.js";
import AppError from "@/lib/errors/AppError.js";
import { toPinyinOrSelf } from "@/lib/utils/pinyin.js";
import { TtsAudioService } from "@/app/modules/media/tts-audio.service.js";
import { StoryRepository } from "@/app/modules/story/story.repository.js";
import { StoryChapterRepository } from "./story-chapter.repository.js";
import { DictionaryService } from "@/app/modules/dictionary/dictionary.service.js";
import type {
  ICreateStoryChapterInput,
  IStoryChapterDocument,
  IStoryToken,
  IWordTiming,
} from "./story-chapter.interface.js";

// ─── Import pinyin-pro for text processing ────────────────────────────────────
import { pinyin } from "pinyin-pro";

function extractTonesFromNumbered(pinyinNum: string): number[] {
  const tones: number[] = [];
  const syllables = pinyinNum.trim().split(/\s+/);

  for (const syl of syllables) {
    const match = syl.match(/([1-5])$/);
    if (match && match[1]) {
      tones.push(parseInt(match[1], 10));
    } else if (syl.length > 0 && !/[\u4e00-\u9fff]/.test(syl)) {
      // Non-Chinese, non-toned syllable → neutral/5
      tones.push(5);
    }
  }

  return tones;
}

function isChinese(char: string): boolean {
  return /[\u4e00-\u9fff\u3400-\u4dbf\u20000-\u2a6df]/.test(char);
}

function segmentChineseWords(text: string) {
  const segmenter = new Intl.Segmenter("zh-CN", { granularity: "word" });
  return Array.from(segmenter.segment(text), ({ segment, isWordLike }) => ({
    text: segment,
    isWord: Boolean(isWordLike && /\p{Script=Han}/u.test(segment)),
  }));
}

function segmentChineseText(text: string): IStoryToken[] {
  const tokens: IStoryToken[] = [];
  let tokenIndex = 0;

  const lines = text.split("\n");

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const line = lines[lineIdx];

    if (lineIdx > 0) {
      // Add paragraph break between lines
      tokens.push({
        index: tokenIndex++,
        hanzi: "",
        pinyin: "",
        pinyinNumbered: "",
        tones: [],
        hskLevel: null,
        isWord: false,
        isParagraphBreak: true,
      });
    }

    if (!line.trim()) {
      continue;
    }

    const segments = segmentChineseWords(line);

    for (const seg of segments) {
      const hanzi = seg.text;
      const hasChineseChars = isChinese(hanzi);

      if (!hanzi) continue;

      const pinyinToned = hasChineseChars ? pinyin(hanzi) : "";

      // Get numbered pinyin for tone extraction
      const pinyinNum = hasChineseChars
        ? pinyin(hanzi, {
            toneType: "num",
            type: "array",
            nonZh: "consecutive",
          }).join(" ")
        : "";

      const tones = pinyinNum ? extractTonesFromNumbered(pinyinNum) : [];

      tokens.push({
        index: tokenIndex++,
        hanzi,
        pinyin: pinyinToned,
        pinyinNumbered: pinyinNum,
        tones,
        hskLevel: null,
        isWord: seg.isWord,
        isParagraphBreak: false,
      });
    }
  }

  return tokens;
}

function countWords(tokens: IStoryToken[]): number {
  return tokens.filter((t) => t.isWord && !t.isParagraphBreak).length;
}

function estimateReadingTime(wordCount: number): number {
  // Average Chinese reading speed: ~300 words/min for learners
  return Math.max(1, Math.ceil(wordCount / 200));
}

function estimateWordTimings(
  tokens: IStoryToken[],
  audioDurationMs: number,
): IWordTiming[] {
  const wordTokens = tokens.filter((t) => t.isWord && !t.isParagraphBreak);
  if (wordTokens.length === 0 || audioDurationMs <= 0) return [];

  const msPerToken = audioDurationMs / wordTokens.length;
  let cursor = 0;

  return wordTokens.map((token) => {
    const timing: IWordTiming = {
      tokenIndex: token.index,
      startMs: Math.round(cursor),
      endMs: Math.round(cursor + msPerToken),
    };
    cursor += msPerToken;
    return timing;
  });
}

type GenerateAudioParams = {
  voice?: string;
  rate?: string;
  volume?: string;
  pitch?: string;
  forceRegenerate?: boolean;
};

@injectable()
export class StoryChapterService extends BaseService<
  IStoryChapterDocument,
  StoryChapterRepository
> {
  constructor(
    @inject(StoryChapterRepository) repository: StoryChapterRepository,
    @inject(StoryRepository)
    private readonly storyRepository: StoryRepository,
    @inject(TtsAudioService)
    private readonly ttsAudioService: TtsAudioService,
    @inject(DictionaryService)
    private readonly dictionaryService: DictionaryService,
  ) {
    super(repository);
  }

  private toTrimmedString(value: unknown): string {
    return typeof value === "string" ? value.trim() : "";
  }

  private hasOwn(payload: Record<string, unknown>, key: string): boolean {
    return Object.prototype.hasOwnProperty.call(payload, key);
  }

  private toSlug(text: string): string {
    return text
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  private async processStoryText(text: string): Promise<IStoryToken[]> {
    const tokens = segmentChineseText(text);
    const uniqueWords = [
      ...new Set(
        tokens.filter((token) => token.isWord).map((token) => token.hanzi),
      ),
    ];
    const matches = await Promise.all(
      uniqueWords.map(async (word) => {
        try {
          const result = await this.dictionaryService.search({
            query: word,
            limit: 5,
          });
          const match = result.items.find(
            (entry) => entry.simplified === word || entry.traditional === word,
          );
          return [word, match] as const;
        } catch {
          return [word, undefined] as const;
        }
      }),
    );
    const dictionaryByWord = new Map(matches);

    return tokens.map((token) => {
      if (!token.isWord) return token;
      const entry = dictionaryByWord.get(token.hanzi);
      return entry
        ? { ...token, hskLevel: entry.hskLevel ?? null, wordId: entry.id }
        : token;
    });
  }

  async create(data: ICreateStoryChapterInput) {
    return this.catchError(async () => {
      const storyId = this.toTrimmedString(data.story);
      if (!storyId || !Types.ObjectId.isValid(storyId)) {
        throw new AppError(400, "story must be a valid ObjectId");
      }

      const story = await this.storyRepository.findById(storyId);
      if (!story) {
        throw new AppError(404, `Story '${storyId}' not found`);
      }

      // Check chapter number uniqueness
      const existing = await this.repository.findByStoryAndChapter(
        storyId,
        data.chapterNumber,
      );
      if (existing) {
        throw new AppError(
          409,
          `Chapter ${data.chapterNumber} already exists in this story`,
        );
      }

      const titleZh = this.toTrimmedString(data.titleZh);
      const titleEn = this.toTrimmedString(data.titleEn);

      // Auto-generate slug from titleEn + chapterNumber if not provided
      const slug =
        this.toTrimmedString(data.slug) ||
        this.toSlug(`chapter-${data.chapterNumber}-${titleEn}`);

      const rawText = this.toTrimmedString(data.rawText);

      // Process text segmentation
      const tokens = rawText ? await this.processStoryText(rawText) : [];
      const wordCount = countWords(tokens);
      const readingTimeMinutes =
        data.readingTimeMinutes ?? estimateReadingTime(wordCount);

      const createPayload = {
        story: new Types.ObjectId(storyId),
        chapterNumber: data.chapterNumber,
        titleZh,
        titleEn,
        titlePinyin: titleZh ? toPinyinOrSelf(titleZh) : "",
        slug,
        rawText,
        tokens,
        tokensProcessedAt: new Date(),
        publishStatus: data.publishStatus ?? "draft",
        wordCount,
        readingTimeMinutes,
      };

      const chapter = await super.create(createPayload);

      // Increment story's totalChapters
      await this.storyRepository
        .getModel()
        .findByIdAndUpdate(storyId, { $inc: { totalChapters: 1 } })
        .exec();

      return chapter;
    });
  }

  async update(id: string, data: unknown) {
    return this.catchError(async () => {
      const existing = await this.repository.findById(id);
      if (!existing) {
        throw new AppError(404, "Chapter not found");
      }

      const payload =
        data && typeof data === "object"
          ? ({ ...(data as Record<string, unknown>) } as Record<
              string,
              unknown
            >)
          : {};

      if (this.hasOwn(payload, "titleZh")) {
        const titleZh = this.toTrimmedString(payload.titleZh);
        payload.titleZh = titleZh;
        payload.titlePinyin = titleZh ? toPinyinOrSelf(titleZh) : "";
      }

      if (this.hasOwn(payload, "titleEn")) {
        payload.titleEn = this.toTrimmedString(payload.titleEn);
      }

      // Re-process tokens if rawText is updated
      if (this.hasOwn(payload, "rawText")) {
        const rawText = this.toTrimmedString(payload.rawText);
        payload.rawText = rawText;

        const tokens = rawText ? await this.processStoryText(rawText) : [];
        const wordCount = countWords(tokens);
        payload.tokens = tokens;
        payload.tokensProcessedAt = new Date();
        payload.wordCount = wordCount;
        payload.readingTimeMinutes =
          (payload.readingTimeMinutes as number | undefined) ??
          estimateReadingTime(wordCount);
      }

      return super.update(id, payload);
    });
  }

  async delete(id: string) {
    return this.catchError(async () => {
      const chapter = await this.repository.findById(id);
      if (!chapter) {
        throw new AppError(404, "Chapter not found");
      }

      await super.delete(id);

      // Decrement story chapter count
      const storyId = String(chapter.story);
      await this.storyRepository
        .getModel()
        .findByIdAndUpdate(storyId, [
          {
            $set: {
              totalChapters: {
                $max: [{ $subtract: ["$totalChapters", 1] }, 0],
              },
            },
          },
        ])
        .exec();

      // Delete audio from Cloudinary if present
      if (chapter.audioUrl) {
        await this.ttsAudioService
          .deleteUploadedAudioByUrl(chapter.audioUrl)
          .catch(() => {
            /* best effort */
          });
      }
    });
  }

  async getByStoryAndChapter(storyId: string, chapterNumber: number) {
    return this.catchError(async () => {
      if (!Types.ObjectId.isValid(storyId)) {
        throw new AppError(404, "Story not found");
      }
      const story = await this.storyRepository.findById(storyId);
      if (!story || story.publishStatus !== "published") {
        throw new AppError(404, "Story not found");
      }
      const chapter = await this.repository.findByStoryAndChapter(
        storyId,
        chapterNumber,
      );
      if (!chapter || chapter.publishStatus !== "published") {
        throw new AppError(
          404,
          `Chapter ${chapterNumber} not found in this story`,
        );
      }
      return chapter;
    });
  }

  async listByStory(storyId: string, onlyPublished: boolean) {
    if (!Types.ObjectId.isValid(storyId)) {
      throw new AppError(404, "Story not found");
    }
    const story = await this.storyRepository.findById(storyId);
    if (!story || story.publishStatus !== "published") {
      throw new AppError(404, "Story not found");
    }
    return this.repository.findByStory(storyId, onlyPublished);
  }

  async processText(id: string) {
    return this.catchError(async () => {
      const chapter = await this.repository.findById(id);
      if (!chapter) {
        throw new AppError(404, "Chapter not found");
      }

      const rawText = chapter.rawText?.trim() ?? "";
      if (!rawText) {
        throw new AppError(400, "Chapter has no rawText to process");
      }

      const tokens = await this.processStoryText(rawText);
      const wordCount = countWords(tokens);
      const readingTimeMinutes = estimateReadingTime(wordCount);

      return super.update(id, {
        tokens,
        tokensProcessedAt: new Date(),
        wordCount,
        readingTimeMinutes,
      });
    });
  }

  async generateAudio(id: string, params: GenerateAudioParams) {
    return this.catchError(async () => {
      const chapter = await this.repository.findById(id);
      if (!chapter) {
        throw new AppError(404, "Chapter not found");
      }

      const rawText = chapter.rawText?.trim() ?? "";
      if (!rawText) {
        throw new AppError(400, "Chapter has no text to synthesize");
      }

      const publicId = `story-chapter-${id}-audio`;

      const result = await this.ttsAudioService.synthesizeToCloudinary({
        text: rawText,
        publicId,
        source: "story-chapter",
        purpose: `chapter-${id}-audio`,
        voice: params.voice,
        rate: params.rate,
        volume: params.volume,
        pitch: params.pitch,
        overwrite: params.forceRegenerate,
        tags: ["HSKAcademy", "audio", "tts", "story", `chapter-${id}`],
      });

      // Estimate audio duration from bytes (96kbps mp3 ≈ 12KB/s)
      const estimatedDurationMs = result.bytes
        ? Math.round((result.bytes / 12000) * 1000)
        : 0;

      const updatePayload: Record<string, unknown> = {
        audioUrl: result.url,
        audioMeta: {
          cloudinaryPublicId: result.publicId,
          source: "story-chapter",
          purpose: `chapter-${id}-audio`,
          assignedAt: new Date(),
        },
        audioDurationMs: estimatedDurationMs,
      };

      // Generate estimated word timings if we have audio duration
      if (estimatedDurationMs > 0 && chapter.tokens?.length > 0) {
        const timings = estimateWordTimings(
          chapter.tokens,
          estimatedDurationMs,
        );
        updatePayload.wordTimings = timings;
        updatePayload.timingSource = "estimated";
      }

      return super.update(id, updatePayload);
    });
  }

  async togglePublish(id: string) {
    return this.catchError(async () => {
      const chapter = await this.repository.findById(id);
      if (!chapter) {
        throw new AppError(404, "Chapter not found");
      }

      const nextStatus =
        chapter.publishStatus === "published" ? "draft" : "published";
      return super.update(id, { publishStatus: nextStatus });
    });
  }

  async listByQuery(query: Record<string, unknown>) {
    return new QueryBuilder(this.repository.getModel(), query)
      .filter(["story", "publishStatus"])
      .sort("chapterNumber")
      .paginate()
      .lean()
      .execute();
  }

  async getAdjacentChapters(storyId: string, chapterNumber: number) {
    return this.repository.findAdjacentChapters(storyId, chapterNumber);
  }
}
