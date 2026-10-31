import { injectable } from "tsyringe";
import { BaseRepository } from "@/lib/core/BaseRepository.js";
import { StoryModel } from "./story.model.js";
import { IStoryDocument } from "./story.interface.js";

@injectable()
export class StoryRepository extends BaseRepository<IStoryDocument> {
  constructor() {
    super(StoryModel);
  }

  async findBySlug(slug: string): Promise<IStoryDocument | null> {
    return StoryModel.findOne({ slug }).exec();
  }

  async findPublished(hskLevel?: number, genre?: string) {
    const filter: Record<string, unknown> = { publishStatus: "published" };

    if (hskLevel !== undefined) {
      filter.hskLevel = hskLevel;
    }

    if (genre) {
      filter.genre = genre;
    }

    return StoryModel.find(filter)
      .select({ __v: 0 })
      .sort({ hskLevel: 1, createdAt: -1 })
      .lean()
      .exec();
  }
}
