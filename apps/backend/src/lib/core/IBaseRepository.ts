import { z } from "zod";
import { FilterRuleGroupSchema, OrderDirection } from "./FilterBuilder.js";

export type ID = string;

export type FindOptionsQuery = {
  where?: Record<string, unknown>;
  limit?: number;
  offset?: number;
  orderBy?: {
    field: string;
    direction: "asc" | "desc";
  }[];
};

export const FindOptionsSchema = z
  .object({
    where: FilterRuleGroupSchema,
    limit: z.coerce.number().default(10),
    offset: z.coerce.number().default(0),
    orderBy: z.array(
      z.object({
        field: z.string(),
        direction: z.enum(OrderDirection),
      }),
    ),
  })
  .partial();

export type FindOptions = z.infer<typeof FindOptionsSchema>;

export interface IBaseRepository<
  TDocument,
  TCreate,
  TUpdate = Partial<TCreate>,
> {
  // Queries
  findAll(options?: FindOptionsQuery): Promise<TDocument[]>;
  findById(id: ID): Promise<TDocument | null>;
  findOne(where: Record<string, unknown>): Promise<TDocument | null>;
  findAndCount(options?: FindOptionsQuery): Promise<[TDocument[], number]>;

  count(where?: Record<string, unknown>): Promise<number>;
  checkExists(where: Record<string, unknown>): Promise<boolean>;

  // Mutations: Create
  create(data: TCreate): Promise<TDocument>;
  createMany(data: TCreate[]): Promise<TDocument[]>;

  // Mutations: Update
  update(id: ID, data: TUpdate): Promise<TDocument | null>;

  // Mutations: Delete
  delete(id: ID): Promise<void>;
  deleteMany(ids: ID[]): Promise<void>;
}
