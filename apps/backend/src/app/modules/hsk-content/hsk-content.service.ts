import { injectable } from "tsyringe";
import { CourseModel } from "@/app/modules/course/course.model.js";
import { ExerciseModel } from "@/app/modules/exercise/exercise.model.js";
import { GrammarModel } from "@/app/modules/grammar/grammar.model.js";
import { VocabularyModel } from "@/app/modules/vocabulary/vocabulary.model.js";

export type HskVocabularyItem = {
  _id: string;
  titleZh: string;
  pinyin: string;
  titleEn: string;
  partsOfSpeech: string;
  level: number;
  lessonId: string;
  courseId: string;
};

export type HskGrammarItem = {
  _id: string;
  title: string;
  structure: string;
  explanation: string;
  level: number;
  lessonId: string;
  courseId: string;
};

export type HskQuizPoolItem = {
  _id: string;
  type: string;
  section: string;
  title: {
    zh: string;
    en: string;
  };
  order: number;
  courseId: string;
  lessonId: string;
};

export type HskRadicalItem = {
  radical: string;
  count: number;
};

const CHINESE_CHAR_PATTERN = /[\u3400-\u9fff]/;

@injectable()
export class HskContentService {
  async getVocabularyByLevel(level: number): Promise<HskVocabularyItem[]> {
    const records = await VocabularyModel.aggregate<{
      _id: unknown;
      titleZh: string;
      pinyin: string;
      titleEn: string;
      partsOfSpeech: string;
      lesson: unknown;
      course: unknown;
      level: number;
    }>([
      {
        $lookup: {
          from: "courses",
          localField: "course",
          foreignField: "_id",
          as: "courseDoc",
        },
      },
      { $unwind: "$courseDoc" },
      {
        $match: {
          "courseDoc.level": level,
          "courseDoc.isPublished": true,
        },
      },
      {
        $project: {
          titleZh: 1,
          pinyin: 1,
          titleEn: 1,
          partsOfSpeech: 1,
          lesson: 1,
          course: 1,
          level: "$courseDoc.level",
          order: 1,
        },
      },
      { $sort: { order: 1, _id: 1 } },
    ]).exec();

    return records.map((record) => ({
      _id: String(record._id),
      titleZh: record.titleZh,
      pinyin: record.pinyin,
      titleEn: record.titleEn,
      partsOfSpeech: record.partsOfSpeech,
      level: record.level,
      lessonId: String(record.lesson),
      courseId: String(record.course),
    }));
  }

  async getGrammarByCategory(category: string): Promise<HskGrammarItem[]> {
    const normalizedCategory = category.trim();
    const regex = new RegExp(normalizedCategory, "i");

    const records = await GrammarModel.aggregate<{
      _id: unknown;
      title: string;
      structure: string;
      explanation: string;
      lesson: unknown;
      course: unknown;
      level: number;
      order: number;
    }>([
      {
        $lookup: {
          from: "courses",
          localField: "course",
          foreignField: "_id",
          as: "courseDoc",
        },
      },
      { $unwind: "$courseDoc" },
      {
        $match:
          normalizedCategory.toLowerCase() === "all"
            ? { "courseDoc.isPublished": true }
            : {
                "courseDoc.isPublished": true,
                $or: [
                  { title: regex },
                  { structure: regex },
                  { explanation: regex },
                ],
              },
      },
      {
        $project: {
          title: 1,
          structure: 1,
          explanation: 1,
          lesson: 1,
          course: 1,
          level: "$courseDoc.level",
          order: 1,
        },
      },
      { $sort: { level: 1, order: 1, _id: 1 } },
      { $limit: 2000 },
    ]).exec();

    return records.map((record) => ({
      _id: String(record._id),
      title: record.title,
      structure: record.structure,
      explanation: record.explanation,
      level: record.level,
      lessonId: String(record.lesson),
      courseId: String(record.course),
    }));
  }

  async getQuizPoolByLevel(level: number): Promise<HskQuizPoolItem[]> {
    const records = await ExerciseModel.aggregate<{
      _id: unknown;
      type: string;
      section: string;
      title: { zh: string; en: string };
      order: number;
      course: unknown;
      lesson: unknown;
    }>([
      {
        $lookup: {
          from: "courses",
          localField: "course",
          foreignField: "_id",
          as: "courseDoc",
        },
      },
      { $unwind: "$courseDoc" },
      {
        $match: {
          "courseDoc.level": level,
          "courseDoc.isPublished": true,
        },
      },
      {
        $project: {
          type: 1,
          section: 1,
          title: 1,
          order: 1,
          course: 1,
          lesson: 1,
        },
      },
      { $sort: { order: 1, _id: 1 } },
      { $limit: 5000 },
    ]).exec();

    return records.map((record) => ({
      _id: String(record._id),
      type: record.type,
      section: record.section,
      title: record.title,
      order: record.order,
      courseId: String(record.course),
      lessonId: String(record.lesson),
    }));
  }

  async getRadicals(): Promise<HskRadicalItem[]> {
    const vocabulary = await VocabularyModel.find({})
      .select({ _id: 0, titleZh: 1 })
      .lean()
      .exec();

    const radicalMap = new Map<string, number>();

    for (const item of vocabulary) {
      for (const character of Array.from(item.titleZh ?? "")) {
        if (!CHINESE_CHAR_PATTERN.test(character)) {
          continue;
        }

        const current = radicalMap.get(character) ?? 0;
        radicalMap.set(character, current + 1);
      }
    }

    return Array.from(radicalMap.entries())
      .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
      .slice(0, 300)
      .map(([radical, count]) => ({ radical, count }));
  }

  async getHskLevels() {
    return CourseModel.find({ isPublished: true })
      .select({
        _id: 1,
        level: 1,
        titleEn: 1,
        titleZh: 1,
        titlePinyin: 1,
        slug: 1,
        order: 1,
      })
      .sort({ level: 1, order: 1 })
      .lean()
      .exec();
  }

  async searchHskContent(query: string, level?: number) {
    const normalizedQuery = query.trim();
    const regex = new RegExp(normalizedQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

    const matchStage: Record<string, unknown> = {
      $or: [{ titleZh: regex }, { pinyin: regex }, { titleEn: regex }],
    };

    const records = await VocabularyModel.aggregate<{
      _id: unknown;
      titleZh: string;
      pinyin: string;
      titleEn: string;
      course: unknown;
      lesson: unknown;
      level: number;
      partsOfSpeech: string;
    }>([
      {
        $lookup: {
          from: "courses",
          localField: "course",
          foreignField: "_id",
          as: "courseDoc",
        },
      },
      { $unwind: "$courseDoc" },
      {
        $match:
          typeof level === "number"
            ? { ...matchStage, "courseDoc.level": level }
            : matchStage,
      },
      {
        $project: {
          titleZh: 1,
          pinyin: 1,
          titleEn: 1,
          partsOfSpeech: 1,
          course: 1,
          lesson: 1,
          level: "$courseDoc.level",
        },
      },
      { $limit: 60 },
    ]).exec();

    return records.map((record) => ({
      _id: String(record._id),
      titleZh: record.titleZh,
      pinyin: record.pinyin,
      titleEn: record.titleEn,
      partsOfSpeech: record.partsOfSpeech,
      level: record.level,
      courseId: String(record.course),
      lessonId: String(record.lesson),
    }));
  }
}
