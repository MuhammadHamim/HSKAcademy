import { injectable } from "tsyringe";
import { BaseRepository } from "@/lib/core/BaseRepository.js";
import { DictionaryModel } from "./dictionary.model.js";
import type {
  IDictionaryDocument,
  IDictionaryEntry,
} from "./dictionary.interface.js";

@injectable()
export class DictionaryRepository extends BaseRepository<IDictionaryDocument> {
  constructor() {
    super(DictionaryModel);
  }

  async estimatedCount(): Promise<number> {
    return DictionaryModel.estimatedDocumentCount().exec();
  }

  async clearAll(): Promise<void> {
    await DictionaryModel.deleteMany({}).exec();
  }

  async insertBatch(entries: IDictionaryEntry[]): Promise<number> {
    if (entries.length === 0) {
      return 0;
    }

    await DictionaryModel.insertMany(entries, { ordered: false });
    return entries.length;
  }

  async findCandidates(
    filter: Record<string, unknown>,
    limit: number,
  ): Promise<Array<IDictionaryEntry & { _id: unknown }>> {
    const docs = await DictionaryModel.find(filter as Record<string, unknown>)
      .select({
        traditional: 1,
        simplified: 1,
        pinyinNumbered: 1,
        pinyinToneAgnostic: 1,
        englishDefinitions: 1,
        englishNormalized: 1,
        hskLevel: 1,
        "searchTokens.exact": 1,
        "searchTokens.toneAgnostic": 1,
        "searchTokens.initials": 1,
        "searchTokens.english": 1,
      })
      .limit(limit)
      .lean()
      .exec();

    return docs as Array<IDictionaryEntry & { _id: unknown }>;
  }
}
