import { BaseRepository } from "./BaseRepository.js";
import { FilterBuilder } from "./FilterBuilder.js";
import { FindOptions, ID } from "./IBaseRepository.js";
import AppError from "../errors/AppError.js";
import mongoose from "mongoose";

export abstract class BaseService<
  TDocument extends mongoose.Document,
  TRepository extends BaseRepository<TDocument, unknown, unknown> =
    BaseRepository<TDocument, unknown, unknown>,
> {
  constructor(protected readonly repository: TRepository) {}

  async findAll(options?: FindOptions) {
    try {
      const filter = options?.where
        ? FilterBuilder.build(options.where)
        : undefined;

      return await this.repository.findAll({
        where: filter,
        limit: options?.limit ?? 10,
        offset: options?.offset ?? 0,
        orderBy: options?.orderBy,
      });
    } catch (error) {
      this.handleError(error);
    }
  }

  async findById(id: ID) {
    try {
      const item = await this.repository.findById(id);
      if (!item) throw new AppError(404, "Item not found");
      return item;
    } catch (error) {
      this.handleError(error);
    }
  }

  async create(data: unknown) {
    try {
      return await this.repository.create(data as unknown);
    } catch (error) {
      this.handleError(error);
    }
  }

  async update(id: ID, data: unknown) {
    try {
      const item = await this.repository.update(id, data as unknown);
      if (!item) throw new AppError(404, "Item not found");
      return item;
    } catch (error) {
      this.handleError(error);
    }
  }

  async delete(id: ID) {
    try {
      await this.repository.delete(id);
    } catch (error) {
      this.handleError(error);
    }
  }

  async checkExists(id: ID): Promise<boolean> {
    return this.repository.checkExistsById(id);
  }

  // ─── Error handling ───────────────────────────────────────────

  protected handleError(error: unknown): never {
    if (error instanceof Error) throw error;
    throw new Error(
      typeof error === "string" ? error : "An unexpected error occurred",
    );
  }

  protected async catchError<T>(callback: () => Promise<T>): Promise<T> {
    try {
      return await callback();
    } catch (error) {
      this.handleError(error);
    }
  }

  // ─── Order helpers ────────────────────────────────────────────

  protected transformOrderBy(
    orderBy?: { column: string; direction: "asc" | "desc" }[],
  ): { field: string; direction: "asc" | "desc" }[] | undefined {
    if (!orderBy) return undefined;
    return orderBy.map((order) => ({
      field: order.column,
      direction: order.direction,
    }));
  }
}
