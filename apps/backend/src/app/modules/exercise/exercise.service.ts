import { injectable, inject } from "tsyringe";
import { BaseService } from "@/lib/core/BaseService.js";
import { QueryBuilder } from "@/lib/core/QueryBuilder.js";
import { IExerciseDocument } from "./exercise.interface.js";
import { ExerciseRepository } from "./exercise.repository.js";
import { EXERCISE_TYPE_LABELS } from "./exercise.constant.js";

@injectable()
export class ExerciseService extends BaseService<
  IExerciseDocument,
  ExerciseRepository
> {
  constructor(@inject(ExerciseRepository) repository: ExerciseRepository) {
    super(repository);
  }

  async listByLesson(lessonId: string, type?: string) {
    const exercises = await this.repository.findByLesson(lessonId, type);
    return exercises.map((exercise) => this.toLearnerPayload(exercise));
  }

  async listByQuery(query: Record<string, unknown>) {
    const builder = new QueryBuilder(this.repository.getModel(), query)
      .filter(["lesson", "course", "type", "section"])
      .sort("section,order");

    if (query.page || query.limit) {
      builder.paginate();
    }

    return builder.execute();
  }

  getTypeOptions() {
    return Object.entries(EXERCISE_TYPE_LABELS).map(([value, label]) => ({
      value,
      label,
    }));
  }

  private toLearnerPayload(exercise: IExerciseDocument) {
    const result = exercise.toObject({ virtuals: false }) as Record<
      string,
      unknown
    >;
    const type = String(result.type);

    if (
      Array.isArray(result.questions) &&
      (result.questions as unknown[]).length > 0
    ) {
      const firstQuestion = (
        result.questions as Array<Record<string, unknown>>
      )[0];

      if (
        (type === "listen-choose-picture" || type === "read-choose-picture") &&
        Array.isArray(result.pictures)
      ) {
        result.options = (
          result.pictures as Array<Record<string, unknown>>
        ).map((picture) => ({
          id: String(picture.order ?? ""),
          imageUrl: String(picture.url ?? ""),
        }));
        result.correctOptionId = String(firstQuestion.answer ?? "");
        if (type === "listen-choose-picture") {
          result.audioUrl = result.audio;
        }
      }

      if (
        (type === "listen-choose-options" ||
          type === "read-choose-options" ||
          type === "choose-right-answers") &&
        Array.isArray(firstQuestion.options)
      ) {
        result.question = String(firstQuestion.zh ?? firstQuestion.en ?? "");
        result.options = (
          firstQuestion.options as Array<Record<string, unknown>>
        ).map((option) => ({
          id: String(option.order ?? ""),
          text: String(option.zh ?? option.en ?? ""),
        }));
        result.correctOptionId = String(firstQuestion.answer ?? "");
        if (type === "listen-choose-options") {
          result.audioUrl = result.audio;
        }
      }

      if (
        type === "listen-decide-true-false-picture" ||
        type === "listen-decide-true-false-sentence" ||
        type === "read-decide-true-false-sentence"
      ) {
        result.statement = String(firstQuestion.zh ?? firstQuestion.en ?? "");
        result.isTrue = Boolean(firstQuestion.answer);
        if (type === "listen-decide-true-false-picture") {
          result.imageUrl = firstQuestion.picture;
          result.audioUrl = result.audio;
        }
        if (type === "listen-decide-true-false-sentence") {
          result.audioUrl = result.audio;
        }
      }

      if (type === "fill-the-blanks") {
        result.sentence = String(firstQuestion.zh ?? "");
        result.correctAnswer = String(firstQuestion.answer ?? "");
        if (Array.isArray(result.options)) {
          result.options = (
            result.options as Array<Record<string, unknown> | string>
          ).map((option) =>
            typeof option === "string"
              ? option
              : String(option.zh ?? option.en ?? ""),
          );
        }
      }

      if (type === "match-sentences" && Array.isArray(result.options)) {
        const optionsByOrder = new Map(
          (result.options as Array<Record<string, unknown>>).map((option) => [
            String(option.order ?? ""),
            String(option.zh ?? option.en ?? ""),
          ]),
        );

        result.pairs = (result.questions as Array<Record<string, unknown>>).map(
          (question) => ({
            left: String(question.zh ?? question.en ?? ""),
            right: optionsByOrder.get(String(question.answer ?? "")) ?? "",
          }),
        );
      }

      if (type === "rearrange-words") {
        const words = Array.isArray(firstQuestion.words)
          ? (firstQuestion.words as Array<Record<string, unknown>>)
          : [];
        const ordered = words
          .slice()
          .sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0))
          .map((word) => String(word.zh ?? word.en ?? ""));

        result.correctOrder = ordered;
        result.words = [...ordered].sort(() => Math.random() - 0.5);
      }
    }

    if (Array.isArray(result.questions)) {
      result.questions = undefined;
    }

    return result;
  }
}
