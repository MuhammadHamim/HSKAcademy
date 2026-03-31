import { injectable, inject } from "tsyringe";
import { BaseService } from "@/lib/core/BaseService.js";
import { QueryBuilder } from "@/lib/core/QueryBuilder.js";
import { IReadingDocument } from "./reading.interface.js";
import { ReadingRepository } from "./reading.repository.js";

@injectable()
export class ReadingService extends BaseService<
  IReadingDocument,
  ReadingRepository
> {
  constructor(@inject(ReadingRepository) repository: ReadingRepository) {
    super(repository);
  }

  async listByLesson(lessonId: string) {
    return this.repository.findByLesson(lessonId);
  }

  async listByQuery(query: Record<string, unknown>) {
    const builder = new QueryBuilder(this.repository.getModel(), query)
      .filter(["lesson", "course"])
      .sort("order")
      .lean();

    if (query.page || query.limit) {
      builder.paginate();
    }

    return builder.execute();
  }
}
