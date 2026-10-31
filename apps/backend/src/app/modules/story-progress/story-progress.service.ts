import { injectable, inject } from "tsyringe";
import { Types } from "mongoose";
import AppError from "@/lib/errors/AppError.js";
import { StoryProgressRepository } from "./story-progress.repository.js";
import type { IUpsertProgressInput } from "./story-progress.interface.js";

@injectable()
export class StoryProgressService {
  constructor(
    @inject(StoryProgressRepository)
    private readonly repository: StoryProgressRepository,
  ) {}

  async upsertProgress(userId: string, data: IUpsertProgressInput) {
    if (!userId) {
      throw new AppError(401, "User ID required");
    }

    const { storyId, chapterNumber, scrollProgress, additionalTimeMs, markCompleted } = data;

    if (!storyId || !Types.ObjectId.isValid(storyId)) {
      throw new AppError(400, "storyId must be a valid ObjectId");
    }

    const model = this.repository.getModel();

    const update: Record<string, unknown> = {
      lastReadAt: new Date(),
    };

    const setOps: Record<string, unknown> = { lastReadAt: new Date() };
    const incOps: Record<string, unknown> = {};
    const addToSetOps: Record<string, unknown> = {};
    const maxOps: Record<string, unknown> = {};

    if (chapterNumber !== undefined && chapterNumber >= 1) {
      maxOps["lastChapterNumber"] = chapterNumber;
    }

    if (scrollProgress !== undefined && chapterNumber !== undefined) {
      setOps[`scrollProgressByChapter.${chapterNumber}`] = Math.min(
        100,
        Math.max(0, scrollProgress),
      );
    }

    if (additionalTimeMs !== undefined && additionalTimeMs > 0) {
      incOps["totalReadingTimeMs"] = additionalTimeMs;
    }

    if (markCompleted && chapterNumber !== undefined) {
      addToSetOps["completedChapterNumbers"] = chapterNumber;
    }

    const updateDoc: Record<string, unknown> = {};
    if (Object.keys(setOps).length > 0) updateDoc["$set"] = setOps;
    if (Object.keys(incOps).length > 0) updateDoc["$inc"] = incOps;
    if (Object.keys(addToSetOps).length > 0) updateDoc["$addToSet"] = addToSetOps;
    if (Object.keys(maxOps).length > 0) updateDoc["$max"] = maxOps;

    if (Object.keys(updateDoc).length === 0) {
      // Nothing to update, just return existing
      return this.repository.findByUserAndStory(userId, storyId);
    }

    return model
      .findOneAndUpdate(
        { userId, story: new Types.ObjectId(storyId) },
        updateDoc,
        { upsert: true, new: true },
      )
      .select({ __v: 0 })
      .lean()
      .exec();
  }

  async getUserProgress(userId: string, storyId: string) {
    if (!userId) throw new AppError(401, "User ID required");
    return this.repository.findByUserAndStory(userId, storyId);
  }

  async getAllUserProgress(userId: string) {
    if (!userId) throw new AppError(401, "User ID required");
    return this.repository.findByUser(userId);
  }
}
