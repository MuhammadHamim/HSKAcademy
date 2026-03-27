import { injectable } from "tsyringe";
import { BaseRepository } from "@/lib/core/BaseRepository.js";
import { CultureModel, ICultureDocument } from "./culture.model.js";

type UpsertLessonCultureInput = {
  lessonId: string;
  sourceHash: string;
  status: "placeholder" | "ready";
  title: string;
  body: string;
  relatedTopics: string[];
};

@injectable()
export class CultureRepository extends BaseRepository<ICultureDocument> {
  constructor() {
    super(CultureModel);
  }

  async findByLesson(lessonId: string) {
    return CultureModel.findOne({ lesson: lessonId }).exec();
  }

  async upsertByLesson(input: UpsertLessonCultureInput) {
    return CultureModel.findOneAndUpdate(
      { lesson: input.lessonId },
      {
        $set: {
          sourceHash: input.sourceHash,
          status: input.status,
          title: input.title,
          body: input.body,
          relatedTopics: input.relatedTopics,
          generatedAt: new Date(),
        },
        $setOnInsert: {
          lesson: input.lessonId,
        },
      },
      {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true,
        runValidators: true,
      },
    ).exec();
  }
}
