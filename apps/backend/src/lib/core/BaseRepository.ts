import mongoose, { Model, SortOrder, UpdateQuery } from "mongoose";
import { FindOptionsQuery, IBaseRepository, ID } from "./IBaseRepository.js";

export abstract class BaseRepository<
  TDocument extends mongoose.Document,
  TCreate = Partial<TDocument>,
  TUpdate = Partial<TDocument>,
> implements IBaseRepository<TDocument, TCreate, TUpdate>
{
  constructor(protected readonly model: Model<TDocument>) {}

  // ─── Queries ─────────────────────────────────────────────────

  async findAll(options?: FindOptionsQuery): Promise<TDocument[]> {
    const where = options?.where ?? {};
    const limit = options?.limit ?? 10;
    const offset = options?.offset ?? 0;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let query = this.model.find(where as Record<string, any>).skip(offset).limit(limit);

    if (options?.orderBy && options.orderBy.length > 0) {
      const sort: Record<string, SortOrder> = {};
      for (const order of options.orderBy) {
        sort[order.field] = order.direction === "asc" ? 1 : -1;
      }
      query = query.sort(sort);
    }

    return query.exec();
  }

  async findById(id: ID): Promise<TDocument | null> {
    return this.model.findById(id).exec();
  }

  async findOne(where: Record<string, unknown>): Promise<TDocument | null> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return this.model.findOne(where as Record<string, any>).exec();
  }

  async findAndCount(options?: FindOptionsQuery): Promise<[TDocument[], number]> {
    const [records, total] = await Promise.all([
      this.findAll(options),
      this.count(options?.where),
    ]);
    return [records, total];
  }

  async count(where?: Record<string, unknown>): Promise<number> {
    return this.model
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .countDocuments((where ?? {}) as Record<string, any>)
      .exec();
  }

  async checkExists(where: Record<string, unknown>): Promise<boolean> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const doc = await this.model.exists(where as Record<string, any>);
    return doc !== null;
  }

  async checkExistsById(id: ID): Promise<boolean> {
    const doc = await this.model.exists({ _id: id });
    return doc !== null;
  }

  // ─── Mutations: Create ────────────────────────────────────────

  async create(data: TCreate): Promise<TDocument> {
    const doc = new this.model(data);
    return doc.save() as Promise<TDocument>;
  }

  async createMany(data: TCreate[]): Promise<TDocument[]> {
    return this.model.insertMany(data) as unknown as Promise<TDocument[]>;
  }

  // ─── Mutations: Update ────────────────────────────────────────

  async update(id: ID, data: TUpdate): Promise<TDocument | null> {
    return this.model
      .findByIdAndUpdate(id, data as UpdateQuery<TDocument>, { new: true })
      .exec();
  }

  // ─── Mutations: Delete ────────────────────────────────────────

  async delete(id: ID): Promise<void> {
    await this.model.findByIdAndDelete(id).exec();
  }

  async deleteMany(ids: ID[]): Promise<void> {
    await this.model
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .deleteMany({ _id: { $in: ids } } as Record<string, any>)
      .exec();
  }

  // ─── Utility ─────────────────────────────────────────────────

  getModel(): Model<TDocument> {
    return this.model;
  }
}
