import { injectable } from "tsyringe";
import { BaseRepository } from "@/lib/core/BaseRepository.js";
import { StoryChapterModel } from "./story-chapter.model.js";
import { IStoryChapterDocument } from "./story-chapter.interface.js";

@injectable()
export class StoryChapterRepository extends BaseRepository<IStoryChapterDocument> {
  constructor() {
    super(StoryChapterModel);
  }

  async findByStory(storyId: string, onlyPublished = false) {
    const query = onlyPublished
      ? { story: storyId, publishStatus: "published" }
      : { story: storyId };

    return StoryChapterModel.find(query)
      .select({ __v: 0, tokens: 0, wordTimings: 0 })
      .sort({ chapterNumber: 1 })
      .lean()
      .exec();
  }

  async findByStoryWithTokens(storyId: string, onlyPublished = false) {
    const query = onlyPublished
      ? { story: storyId, publishStatus: "published" }
      : { story: storyId };

    return StoryChapterModel.find(query)
      .select({ __v: 0 })
      .sort({ chapterNumber: 1 })
      .lean()
      .exec();
  }

  async findByStoryAndChapter(storyId: string, chapterNumber: number) {
    return StoryChapterModel.findOne({ story: storyId, chapterNumber })
      .select({ __v: 0 })
      .lean()
      .exec();
  }

  async findByStoryAndSlug(storyId: string, slug: string) {
    return StoryChapterModel.findOne({ story: storyId, slug })
      .select({ __v: 0 })
      .lean()
      .exec();
  }

  async findAdjacentChapters(storyId: string, chapterNumber: number) {
    const [prev, next] = await Promise.all([
      StoryChapterModel.findOne({
        story: storyId,
        chapterNumber: { $lt: chapterNumber },
        publishStatus: "published",
      })
        .select({ chapterNumber: 1, titleEn: 1, titleZh: 1, slug: 1 })
        .sort({ chapterNumber: -1 })
        .lean()
        .exec(),
      StoryChapterModel.findOne({
        story: storyId,
        chapterNumber: { $gt: chapterNumber },
        publishStatus: "published",
      })
        .select({ chapterNumber: 1, titleEn: 1, titleZh: 1, slug: 1 })
        .sort({ chapterNumber: 1 })
        .lean()
        .exec(),
    ]);

    return { prev, next };
  }
}
