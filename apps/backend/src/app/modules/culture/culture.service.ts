import { createHash } from "node:crypto";
import { inject, injectable } from "tsyringe";
import AppError from "@/lib/errors/AppError.js";
import { GrammarModel } from "@/app/modules/grammar/grammar.model.js";
import { LessonModel } from "@/app/modules/lesson/lesson.model.js";
import { ReadingModel } from "@/app/modules/reading/reading.model.js";
import { VocabularyModel } from "@/app/modules/vocabulary/vocabulary.model.js";
import { ILessonCultureResponse } from "./culture.interface.js";
import { CultureRepository } from "./culture.repository.js";
import { ICultureDocument } from "./culture.model.js";

@injectable()
export class CultureService {
  constructor(
    @inject(CultureRepository)
    private readonly cultureRepository: CultureRepository,
  ) {}

  async getLessonCulture(lessonId: string): Promise<ILessonCultureResponse> {
    const lesson = await LessonModel.findById(lessonId)
      .select("_id titleEn titleZh titlePinyin")
      .lean()
      .exec();

    if (!lesson) {
      throw new AppError(404, "Lesson not found");
    }

    const [vocabulary, readings, grammar] = await Promise.all([
      VocabularyModel.find({ lesson: lesson._id })
        .sort({ order: 1 })
        .select("titleZh titleEn partsOfSpeech")
        .limit(30)
        .lean()
        .exec(),
      ReadingModel.find({ lesson: lesson._id })
        .sort({ order: 1 })
        .select("titleEn content")
        .limit(6)
        .lean()
        .exec(),
      GrammarModel.find({ lesson: lesson._id })
        .sort({ order: 1 })
        .select("title structure")
        .limit(8)
        .lean()
        .exec(),
    ]);

    if (!vocabulary.length && !readings.length && !grammar.length) {
      const cachedPlaceholder = await this.cultureRepository.upsertByLesson({
        lessonId,
        sourceHash: "placeholder-empty-lesson",
        status: "placeholder",
        title: "AI Cultural Analysis",
        body: "Cultural analysis content for this lesson will be available soon.",
        relatedTopics: [],
      });

      return this.toResponse(cachedPlaceholder);
    }

    const sourceHash = this.buildSourceHash({
      lessonTitle: lesson.titleEn,
      vocabulary: vocabulary.map((item) => `${item.titleZh}:${item.titleEn}`),
      readingSnippets: readings
        .flatMap((reading) =>
          (reading.content ?? []).slice(0, 2).map((block) => block.textEn),
        )
        .slice(0, 8),
      grammarStructures: grammar.map(
        (item) => `${item.title}:${item.structure}`,
      ),
    });

    const cached = await this.cultureRepository.findByLesson(lessonId);
    if (cached?.status === "ready" && cached.sourceHash === sourceHash) {
      return this.toResponse(cached);
    }

    const keyVocabulary = vocabulary.slice(0, 5).map((item) => item.titleEn);
    const keyStructures = grammar.slice(0, 2).map((item) => item.structure);
    const dialogueClues = readings
      .flatMap((reading) =>
        (reading.content ?? []).slice(0, 2).map((block) => block.textEn),
      )
      .filter(Boolean)
      .slice(0, 2);

    const relatedTopics = Array.from(
      new Set([
        ...keyVocabulary,
        ...grammar.slice(0, 2).map((item) => item.title),
        ...vocabulary.slice(0, 2).map((item) => item.partsOfSpeech),
      ]),
    )
      .filter(Boolean)
      .slice(0, 6);

    const sections: string[] = [];

    if (keyVocabulary.length) {
      sections.push(
        `Key vocabulary in this lesson points to everyday themes around ${keyVocabulary.join(", ")}.`,
      );
    }

    if (keyStructures.length) {
      sections.push(
        `The grammar focus (${keyStructures.join(" / ")}) suggests social situations where tone and sentence structure shape politeness and clarity.`,
      );
    }

    if (dialogueClues.length) {
      sections.push(
        `Reading excerpts such as \"${dialogueClues.join('" and "')}\" hint at practical communication patterns common in modern Chinese daily life.`,
      );
    }

    const cachedReady = await this.cultureRepository.upsertByLesson({
      lessonId,
      sourceHash,
      status: "ready",
      title: `Culture Lens: ${lesson.titleEn}`,
      body: sections.join(" "),
      relatedTopics,
    });

    return this.toResponse(cachedReady);
  }

  private buildSourceHash(input: {
    lessonTitle: string;
    vocabulary: string[];
    readingSnippets: string[];
    grammarStructures: string[];
  }) {
    return createHash("sha256").update(JSON.stringify(input)).digest("hex");
  }

  private toResponse(document: ICultureDocument): ILessonCultureResponse {
    return {
      lessonId: String(document.lesson),
      status: document.status,
      title: document.title,
      body: document.body,
      relatedTopics: document.relatedTopics,
      generatedAt: document.generatedAt.toISOString(),
    };
  }
}
