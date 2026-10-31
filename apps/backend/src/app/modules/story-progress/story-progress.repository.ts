import { injectable } from "tsyringe";
import { BaseRepository } from "@/lib/core/BaseRepository.js";
import { StoryProgressModel } from "./story-progress.model.js";
import { IStoryProgressDocument } from "./story-progress.interface.js";

@injectable()
export class StoryProgressRepository extends BaseRepository<IStoryProgressDocument> {
  constructor() {
    super(StoryProgressModel);
  }

  async findByUserAndStory(userId: string, storyId: string) {
    return StoryProgressModel.findOne({ userId, story: storyId })
      .select({ __v: 0 })
      .lean()
      .exec();
  }

  async findByUser(userId: string) {
    return StoryProgressModel.find({ userId })
      .populate("story", "slug titleZh titleEn hskLevel genre coverImageUrl totalChapters")
      .select({ __v: 0 })
      .sort({ lastReadAt: -1 })
      .lean()
      .exec();
  }
}
