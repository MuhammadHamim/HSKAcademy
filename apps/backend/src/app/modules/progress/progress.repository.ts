import { injectable } from "tsyringe";
import { BaseRepository } from "@/lib/core/BaseRepository.js";
import { IProgressDocument, ProgressModel } from "./progress.model.js";
import { Types } from "mongoose";

@injectable()
export class ProgressRepository extends BaseRepository<IProgressDocument> {
  constructor() {
    super(ProgressModel);
  }

  async findByUser(userId: string) {
    return ProgressModel.find({ user: userId }).sort({ updatedAt: -1 }).exec();
  }

  async findByUserAndCourse(userId: string, courseId: string) {
    return ProgressModel.findOne({ user: userId, course: courseId }).exec();
  }

  async markLessonTab(
    userId: string,
    courseId: string,
    lessonId: string,
    tab: string,
    completed: boolean,
  ) {
    const update: {
      $set: { lastVisitedLesson: string };
      $setOnInsert: { user: string; course: string };
      $addToSet?: { completedTabs: { lesson: string; tab: string } };
    } = {
      $set: { lastVisitedLesson: lessonId },
      $setOnInsert: { user: userId, course: courseId },
    };

    if (completed) {
      update.$addToSet = {
        completedTabs: {
          lesson: lessonId,
          tab,
        },
      };
    }

    return ProgressModel.findOneAndUpdate(
      { user: userId, course: courseId },
      update,
      {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true,
        runValidators: true,
      },
    ).exec();
  }

  async markExerciseAttempt(
    userId: string,
    courseId: string,
    lessonId: string,
    exerciseId: string,
    section: string,
    correct: boolean,
  ) {
    const progress = await ProgressModel.findOneAndUpdate(
      { user: userId, course: courseId },
      {
        $set: { lastVisitedLesson: lessonId },
        $setOnInsert: { user: userId, course: courseId },
      },
      {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true,
        runValidators: true,
      },
    ).exec();

    if (!progress) return null;

    const existing = progress.exerciseAttempts.find(
      (item) =>
        String(item.lesson) === lessonId &&
        String(item.exercise) === exerciseId,
    );

    if (existing) {
      existing.attempts += 1;
      existing.correctAttempts += correct ? 1 : 0;
      existing.lastResult = correct;
      existing.lastSubmittedAt = new Date();
      existing.section = section;
    } else {
      progress.exerciseAttempts.push({
        lesson: new Types.ObjectId(lessonId),
        exercise: new Types.ObjectId(exerciseId),
        section,
        attempts: 1,
        correctAttempts: correct ? 1 : 0,
        lastResult: correct,
        lastSubmittedAt: new Date(),
      });
    }

    await progress.save();
    return progress;
  }
}
