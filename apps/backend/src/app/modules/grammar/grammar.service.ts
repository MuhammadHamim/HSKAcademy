import { injectable, inject } from "tsyringe";
import { BaseService } from "@/lib/core/BaseService.js";
import { QueryBuilder } from "@/lib/core/QueryBuilder.js";
import { IGrammarDocument } from "./grammar.interface.js";
import { GrammarRepository } from "./grammar.repository.js";

@injectable()
export class GrammarService extends BaseService<
  IGrammarDocument,
  GrammarRepository
> {
  constructor(@inject(GrammarRepository) repository: GrammarRepository) {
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
