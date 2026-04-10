import { injectable, inject } from "tsyringe";
import { BaseService } from "@/lib/core/BaseService.js";
import { QueryBuilder } from "@/lib/core/QueryBuilder.js";
import AppError from "@/lib/errors/AppError.js";
import { toPinyinOrSelf } from "@/lib/utils/pinyin.js";
import { CourseRepository } from "./course.repository.js";
import { ICourseDocument } from "./course.interface.js";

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
    return new QueryBuilder(this.repository.getModel(), query)
      .search(["name", "titleEn", "titleZh"])
      .filter(["level", "isPublished"])
      .sort("order")
      .paginate()
      .lean()
      .execute();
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
