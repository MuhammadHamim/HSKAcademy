import { injectable, inject } from "tsyringe";
import { BaseService } from "@/lib/core/BaseService.js";
import { QueryBuilder } from "@/lib/core/QueryBuilder.js";
import AppError from "@/lib/errors/AppError.js";
import { toPinyinOrSelf } from "@/lib/utils/pinyin.js";
import { TtsAudioService } from "@/app/modules/media/tts-audio.service.js";
import { StoryRepository } from "./story.repository.js";
import type { IStoryDocument } from "./story.interface.js";

@injectable()
export class StoryService extends BaseService<IStoryDocument, StoryRepository> {
  constructor(
    @inject(StoryRepository) repository: StoryRepository,
    @inject(TtsAudioService)
    private readonly ttsAudioService: TtsAudioService,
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

  async create(data: unknown) {
    return this.catchError(async () => {
      const payload =
        data && typeof data === "object"
          ? ({ ...(data as Record<string, unknown>) } as Record<
              string,
              unknown
            >)
          : {};

      const titleZh = this.toTrimmedString(payload.titleZh);
      const titleEn = this.toTrimmedString(payload.titleEn);

      if (titleZh) {
        payload.titleZh = titleZh;
        payload.titlePinyin = toPinyinOrSelf(titleZh);
      }

      if (titleEn) {
        payload.titleEn = titleEn;
      }

      // Auto-generate slug from titleEn if not provided
      if (!payload.slug && titleEn) {
        payload.slug = this.toSlug(titleEn);
      } else if (payload.slug) {
        payload.slug = this.toTrimmedString(payload.slug);
      }

      // Check slug uniqueness
      const slugStr = String(payload.slug ?? "");
      if (slugStr) {
        const existing = await this.repository.findBySlug(slugStr);
        if (existing) {
          throw new AppError(
            409,
            `A story with slug '${slugStr}' already exists.`,
          );
        }
      }

      payload.totalChapters = 0;

      return super.create(payload);
    });
  }

  async update(id: string, data: unknown) {
    return this.catchError(async () => {
      const existing = await this.repository.findById(id);
      if (!existing) {
        throw new AppError(404, "Story not found");
      }

      const payload =
        data && typeof data === "object"
          ? ({ ...(data as Record<string, unknown>) } as Record<
              string,
              unknown
            >)
          : {};

      const hasTitleZhUpdate = this.hasOwn(payload, "titleZh");
      const hasTitlePinyinUpdate = this.hasOwn(payload, "titlePinyin");

      if (hasTitleZhUpdate) {
        payload.titleZh = this.toTrimmedString(payload.titleZh);
      }

      if (hasTitleZhUpdate || hasTitlePinyinUpdate) {
        const nextTitleZh = hasTitleZhUpdate
          ? this.toTrimmedString(payload.titleZh)
          : this.toTrimmedString(existing.titleZh);

        payload.titlePinyin = nextTitleZh ? toPinyinOrSelf(nextTitleZh) : "";
      }

      if (this.hasOwn(payload, "titleEn")) {
        payload.titleEn = this.toTrimmedString(payload.titleEn);
      }

      // If slug is being updated, check uniqueness
      if (this.hasOwn(payload, "slug") && payload.slug) {
        payload.slug = this.toTrimmedString(payload.slug);
        const slugStr = String(payload.slug);
        const existingBySlug = await this.repository.findBySlug(slugStr);
        if (existingBySlug && String(existingBySlug._id) !== id) {
          throw new AppError(
            409,
            `A story with slug '${slugStr}' already exists.`,
          );
        }
      }

      return super.update(id, payload);
    });
  }

  async getBySlug(slug: string): Promise<IStoryDocument> {
    return this.catchError(async () => {
      const story = await this.repository.findBySlug(slug);
      if (!story || story.publishStatus !== "published") {
        throw new AppError(404, `Story '${slug}' not found`);
      }
      return story;
    });
  }

  async listByQuery(query: Record<string, unknown>) {
    const builder = new QueryBuilder(this.repository.getModel(), query)
      .filter(["hskLevel", "genre", "publishStatus", "isFeatured"])
      .search(["titleEn", "titleZh"])
      .sort("hskLevel")
      .paginate();

    return builder.execute();
  }

  async togglePublish(id: string) {
    return this.catchError(async () => {
      const story = await this.repository.findById(id);
      if (!story) {
        throw new AppError(404, "Story not found");
      }

      const nextStatus =
        story.publishStatus === "published" ? "draft" : "published";
      return this.repository.update(id, { publishStatus: nextStatus });
    });
  }

  async incrementChapterCount(id: string) {
    return this.repository
      .getModel()
      .findByIdAndUpdate(id, { $inc: { totalChapters: 1 } }, { new: true })
      .exec();
  }

  async decrementChapterCount(id: string) {
    return this.repository
      .getModel()
      .findByIdAndUpdate(
        id,
        [
          {
            $set: {
              totalChapters: {
                $max: [{ $subtract: ["$totalChapters", 1] }, 0],
              },
            },
          },
        ],
        { new: true },
      )
      .exec();
  }
}
