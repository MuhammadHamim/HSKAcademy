import { injectable, inject } from "tsyringe";
import { BaseService } from "@/lib/core/BaseService.js";
import { QueryBuilder } from "@/lib/core/QueryBuilder.js";
import AppError from "@/lib/errors/AppError.js";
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
