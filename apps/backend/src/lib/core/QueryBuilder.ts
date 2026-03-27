import type { Model, Document, PopulateOptions } from "mongoose";

// ─── Types ────────────────────────────────────────────────────

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  [key: string]: unknown;
}

export interface PaginatedResult<T> {
  data: T[];
  meta: PaginationMeta;
}

export interface PopulateOption {
  path: string;
  select?: string;
}

// ─── QueryBuilder ─────────────────────────────────────────────

/**
 * Fluent query builder for Mongoose models.
 * Handles pagination, search, filters, sort, populate, and select
 * through a chainable API.
 */
export class QueryBuilder<T extends Document> {
  private filterQuery: Record<string, unknown> = {};
  private sortStr: string = "-createdAt";
  private pageNum: number = 1;
  private limitNum: number = 10;
  private skipNum: number = 0;
  private selectStr: string = "";
  private populateOptions: PopulateOption[] = [];
  private isPaginated: boolean = false;
  private useLean: boolean = false;

  constructor(
    private readonly model: Model<T>,
    private readonly query: Record<string, unknown> = {},
  ) {}

  private escapeRegex(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  search(fields: string[]): this {
    const searchTerm = this.query.search as string | undefined;
    if (!searchTerm || fields.length === 0) return this;

    const words = searchTerm.split(/[\s+%]+/).filter((w) => w.length > 0);
    if (words.length === 0) return this;

    const orConditions: Record<string, unknown>[] = [];
    for (const word of words) {
      const regex = { $regex: this.escapeRegex(word), $options: "i" };
      for (const field of fields) {
        orConditions.push({ [field]: regex });
      }
    }

    this.filterQuery.$or = orConditions;
    return this;
  }

  filter(allowedFields?: string[]): this {
    const reserved = new Set(["search", "sort", "page", "limit", "fields"]);
    const allowed = allowedFields ? new Set(allowedFields) : null;
    const operatorSuffixes = ["_gt", "_gte", "_lt", "_lte", "_ne", "_in", "_nin"];

    for (const [key, rawValue] of Object.entries(this.query)) {
      if (reserved.has(key) || rawValue === undefined || rawValue === "") continue;

      const operatorMatch = operatorSuffixes.find((suffix) => key.endsWith(suffix));
      const field = operatorMatch ? key.slice(0, -operatorMatch.length) : key;

      if (allowed && !allowed.has(field)) continue;

      if (operatorMatch) {
        const op = `$${operatorMatch.slice(1)}`;
        if (!this.filterQuery[field]) {
          (this.filterQuery as Record<string, Record<string, unknown>>)[field] = {};
        }
        if (op === "$in" || op === "$nin") {
          const values = String(rawValue).split(",").map((v) => v.trim());
          (this.filterQuery as Record<string, Record<string, unknown>>)[field][op] = values;
        } else {
          const numVal = Number(rawValue);
          (this.filterQuery as Record<string, Record<string, unknown>>)[field][op] =
            isNaN(numVal) ? rawValue : numVal;
        }
      } else {
        this.filterQuery[key] = this.coerceValue(rawValue);
      }
    }

    return this;
  }

  addFilter(condition: Record<string, unknown>): this {
    Object.assign(this.filterQuery, condition);
    return this;
  }

  sort(defaultSort?: string): this {
    const sortParam = this.query.sort as string | undefined;
    this.sortStr = sortParam
      ? sortParam.split(",").join(" ")
      : (defaultSort ?? "-createdAt");
    return this;
  }

  paginate(defaultLimit?: number): this {
    const MAX_PAGE_SIZE = 100;
    this.isPaginated = true;
    this.pageNum = Math.max(1, parseInt(String(this.query.page ?? "1"), 10) || 1);
    this.limitNum = Math.min(
      MAX_PAGE_SIZE,
      Math.max(
        1,
        parseInt(String(this.query.limit ?? String(defaultLimit ?? 10)), 10) ||
          (defaultLimit ?? 10),
      ),
    );
    this.skipNum = (this.pageNum - 1) * this.limitNum;
    return this;
  }

  select(defaultFields?: string): this {
    const fieldsParam = this.query.fields as string | undefined;
    this.selectStr = fieldsParam
      ? fieldsParam.split(",").join(" ")
      : (defaultFields ?? "");
    return this;
  }

  populate(options: PopulateOption[]): this {
    this.populateOptions.push(...options);
    return this;
  }

  lean(): this {
    this.useLean = true;
    return this;
  }

  async execute(): Promise<PaginatedResult<T>> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let dataQuery = this.model.find(this.filterQuery as Record<string, any>);

    if (this.sortStr) dataQuery = dataQuery.sort(this.sortStr);
    if (this.isPaginated) dataQuery = dataQuery.skip(this.skipNum).limit(this.limitNum);

    for (const opt of this.populateOptions) {
      dataQuery =
        opt.select != null
          ? dataQuery.populate(opt.path, opt.select)
          : dataQuery.populate(opt as PopulateOptions);
    }

    if (this.selectStr) dataQuery = dataQuery.select(this.selectStr) as typeof dataQuery;
    if (this.useLean) dataQuery = dataQuery.lean() as unknown as typeof dataQuery;

    if (this.isPaginated) {
      const [data, total] = await Promise.all([
        dataQuery.exec(),
        this.model.countDocuments(this.filterQuery as Record<string, unknown>).exec(),
      ]);
      const totalPages = Math.ceil(total / this.limitNum);
      return { data, meta: { page: this.pageNum, limit: this.limitNum, total, totalPages } };
    }

    const data = await dataQuery.exec();
    return { data, meta: { page: 1, limit: data.length, total: data.length, totalPages: 1 } };
  }

  getFilter(): Record<string, unknown> {
    return this.filterQuery;
  }

  private coerceValue(value: unknown): unknown {
    if (value === "true") return true;
    if (value === "false") return false;
    return value;
  }
}
