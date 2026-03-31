import { injectable, inject } from "tsyringe";
import { BaseService } from "@/lib/core/BaseService.js";
import { QueryBuilder } from "@/lib/core/QueryBuilder.js";
import { IVocabularyDocument } from "./vocabulary.interface.js";
import { VocabularyRepository } from "./vocabulary.repository.js";

@injectable()
export class VocabularyService extends BaseService<
  IVocabularyDocument,
  VocabularyRepository
> {
  constructor(@inject(VocabularyRepository) repository: VocabularyRepository) {
    super(repository);
  }

  async listByLesson(lessonId: string) {
    return this.repository.findByLesson(lessonId);
  }

  async listByQuery(query: Record<string, unknown>) {
    const builder = new QueryBuilder(this.repository.getModel(), query)
      .filter(["lesson", "course", "reading"])
      .sort("order")
      .lean();

    if (query.page || query.limit) {
      builder.paginate();
    }

    return builder.execute();
  }
}
