import { injectable, inject } from "tsyringe";
import { Types } from "mongoose";
import { BaseService } from "@/lib/core/BaseService.js";
import { QueryBuilder } from "@/lib/core/QueryBuilder.js";
import AppError from "@/lib/errors/AppError.js";
import { toPinyinOrSelf } from "@/lib/utils/pinyin.js";
import { CourseRepository } from "./course.repository.js";
import { ICourseDocument } from "./course.interface.js";

const COURSE_LIST_DEFAULT_FIELDS =
  "name slug level version titleZh titleEn titlePinyin description isPublished order createdAt updatedAt";
const COURSE_LIST_ALLOWED_FIELDS = new Set([
  "_id",
  ...COURSE_LIST_DEFAULT_FIELDS.split(" "),
]);
const CURSOR_LIMIT_DEFAULT = 24;
const CURSOR_LIMIT_MAX = 100;

type CourseCursor = {
  order: number;
  id: string;
};

@injectable()
export class CourseService extends BaseService<
  ICourseDocument,
  CourseRepository
> {
  constructor(@inject(CourseRepository) repository: CourseRepository) {
    super(repository);
  }

  private toTrimmedString(value: unknown) {
    return typeof value === "string" ? value.trim() : "";
  }

  private hasOwn(payload: Record<string, unknown>, key: string) {
    return Object.prototype.hasOwnProperty.call(payload, key);
  }

  private coerceBoolean(value: unknown): boolean | undefined {
    if (typeof value === "boolean") {
      return value;
    }

    if (typeof value !== "string") {
      return undefined;
    }

    const normalized = value.trim().toLowerCase();
    if (normalized === "true") {
      return true;
    }

    if (normalized === "false") {
      return false;
    }

    return undefined;
  }

  private parseCursorLimit(value: unknown): number {
    const parsed = Number.parseInt(String(value ?? CURSOR_LIMIT_DEFAULT), 10);

    if (!Number.isFinite(parsed) || Number.isNaN(parsed)) {
      return CURSOR_LIMIT_DEFAULT;
    }

    return Math.min(CURSOR_LIMIT_MAX, Math.max(1, parsed));
  }

  private resolveCourseListSelectFields(
    query: Record<string, unknown>,
  ): string {
    const requestedFields = this.toTrimmedString(query.fields);
    if (!requestedFields) {
      return COURSE_LIST_DEFAULT_FIELDS;
    }

    const filtered = requestedFields
      .split(",")
      .map((field) => field.trim())
      .filter(
        (field) =>
          field.length > 0 &&
          /^[A-Za-z0-9_]+$/.test(field) &&
          COURSE_LIST_ALLOWED_FIELDS.has(field),
      );

    if (filtered.length === 0) {
      return COURSE_LIST_DEFAULT_FIELDS;
    }

    const unique = Array.from(new Set(filtered));
    if (!unique.includes("order")) {
      unique.push("order");
    }
    if (!unique.includes("updatedAt")) {
      unique.push("updatedAt");
    }

    return unique.join(" ");
  }

  private buildCourseListBaseFilter(query: Record<string, unknown>) {
    const filter: Record<string, unknown> = {};

    const level = Number(query.level);
    if (Number.isFinite(level) && level > 0) {
      filter.level = level;
    }

    const isPublished = this.coerceBoolean(query.isPublished);
    if (typeof isPublished === "boolean") {
      filter.isPublished = isPublished;
    }

    return filter;
  }

  private encodeCursor(cursor: CourseCursor): string {
    return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
  }

  private decodeCursor(value: string): CourseCursor {
    try {
      const decoded = Buffer.from(value, "base64url").toString("utf8");
      const parsed = JSON.parse(decoded) as Partial<CourseCursor>;

      const order = Number(parsed.order);
      const id = typeof parsed.id === "string" ? parsed.id.trim() : "";

      if (!Number.isFinite(order) || !id) {
        throw new Error("Invalid cursor payload");
      }

      return { order, id };
    } catch {
      throw new AppError(400, "Invalid cursor");
    }
  }

  async create(data: unknown) {
    return this.catchError(async () => {
      const payload =
        data && typeof data === "object"
          ? ({ ...(data as Record<string, unknown>) } as Record<
              string,
              unknown
            >)
          : {};

      const titleZh = this.toTrimmedString(payload.titleZh);
      if (titleZh) {
        payload.titleZh = titleZh;
        payload.titlePinyin = toPinyinOrSelf(titleZh);
      }

      return super.create(payload);
    });
  }

  async update(id: string, data: unknown) {
    return this.catchError(async () => {
      const existingCourse = await this.repository.findById(id);
      if (!existingCourse) {
        throw new AppError(404, "Course not found");
      }

      const payload =
        data && typeof data === "object"
          ? ({ ...(data as Record<string, unknown>) } as Record<
              string,
              unknown
            >)
          : {};

      const hasTitleZhUpdate = this.hasOwn(payload, "titleZh");
      const hasTitlePinyinUpdate = this.hasOwn(payload, "titlePinyin");

      if (hasTitleZhUpdate) {
        payload.titleZh = this.toTrimmedString(payload.titleZh);
      }

      if (hasTitleZhUpdate || hasTitlePinyinUpdate) {
        const nextTitleZh = hasTitleZhUpdate
          ? this.toTrimmedString(payload.titleZh)
          : this.toTrimmedString(existingCourse.titleZh);

        payload.titlePinyin = nextTitleZh ? toPinyinOrSelf(nextTitleZh) : "";
      }

      return super.update(id, payload);
    });
  }

  async listCourses(query: Record<string, unknown>) {
    const cursor = this.toTrimmedString(query.cursor);
    const searchTerm = this.toTrimmedString(query.search);
    const paginationMode = this.toTrimmedString(query.pagination).toLowerCase();
    const prefersCursorPagination = paginationMode === "cursor";
    const selectFields = this.resolveCourseListSelectFields(query);
    const safeQuery = { ...query };
    delete safeQuery.fields;

    // Keep offset pagination for search/admin use-cases; cursor mode focuses on read-heavy listing.
    if ((!cursor && !prefersCursorPagination) || searchTerm) {
      const pagedResult = await new QueryBuilder(
        this.repository.getModel(),
        safeQuery,
      )
        .search(["name", "titleEn", "titleZh"])
        .filter(["level", "isPublished"])
        .sort("order")
        .paginate(24)
        .select(selectFields)
        .lean()
        .execute();

      const lastItem = pagedResult.data[pagedResult.data.length - 1] as
        | { _id?: unknown; order?: unknown }
        | undefined;

      const hasMore = pagedResult.meta.page < pagedResult.meta.totalPages;
      const nextCursor =
        hasMore && lastItem?._id != null && typeof lastItem.order === "number"
          ? this.encodeCursor({
              id: String(lastItem._id),
              order: lastItem.order,
            })
          : null;

      return {
        data: pagedResult.data,
        meta: {
          ...pagedResult.meta,
          hasMore,
          nextCursor,
          paginationType: "offset",
        },
      };
    }

    const limit = this.parseCursorLimit(query.limit);
    const baseFilter = this.buildCourseListBaseFilter(query);

    let cursorFilter: Record<string, unknown> = { ...baseFilter };

    if (cursor) {
      const parsedCursor = this.decodeCursor(cursor);

      let cursorId: Types.ObjectId;
      try {
        cursorId = new Types.ObjectId(parsedCursor.id);
      } catch {
        throw new AppError(400, "Invalid cursor");
      }

      cursorFilter = {
        ...baseFilter,
        $or: [
          { order: { $gt: parsedCursor.order } },
          {
            order: parsedCursor.order,
            _id: { $gt: cursorId },
          },
        ],
      };
    }

    const courses = await this.repository
      .getModel()
      .find(cursorFilter)
      .select(selectFields)
      .sort({ order: 1, _id: 1 })
      .limit(limit + 1)
      .lean()
      .exec();

    const hasMore = courses.length > limit;
    const pageItems = hasMore ? courses.slice(0, limit) : courses;
    const lastItem = pageItems[pageItems.length - 1] as
      | { _id?: unknown; order?: unknown }
      | undefined;

    const nextCursor =
      hasMore && lastItem?._id != null && typeof lastItem.order === "number"
        ? this.encodeCursor({
            id: String(lastItem._id),
            order: lastItem.order,
          })
        : null;

    return {
      data: pageItems,
      meta: {
        page: 1,
        limit,
        total: pageItems.length,
        totalPages: hasMore ? 2 : 1,
        hasMore,
        nextCursor,
        paginationType: "cursor",
      },
    };
  }

  async streamCourses(
    query: Record<string, unknown>,
    onChunk: (course: unknown) => void | Promise<void>,
  ) {
    const baseFilter = this.buildCourseListBaseFilter(query);
    const selectFields = this.resolveCourseListSelectFields(query);

    const cursor = this.repository
      .getModel()
      .find(baseFilter)
      .select(selectFields)
      .sort({ order: 1, _id: 1 })
      .lean()
      .cursor();

    let streamed = 0;

    for await (const course of cursor) {
      await onChunk(course);
      streamed += 1;
    }

    return streamed;
  }

  async getCourseBySlug(slug: string) {
    const course = await this.repository.findBySlug(slug);
    if (!course) throw new AppError(404, `Course '${slug}' not found`);
    return course;
  }

  async togglePublish(id: string) {
    const course = await this.repository.findById(id);
    if (!course) throw new AppError(404, "Course not found");
    return this.repository.update(id, { isPublished: !course.isPublished });
  }
}
