import { injectable } from "tsyringe";
import { BaseRepository } from "@/lib/core/BaseRepository.js";
import { CourseModel } from "./course.model.js";
import { ICourseDocument } from "./course.interface.js";

@injectable()
export class CourseRepository extends BaseRepository<ICourseDocument> {
  constructor() {
    super(CourseModel);
  }

  async findBySlug(slug: string): Promise<ICourseDocument | null> {
    return CourseModel.findOne({ slug }).exec();
  }

  async findPublished(): Promise<ICourseDocument[]> {
    return CourseModel.find({ isPublished: true }).sort({ order: 1 }).exec();
  }
}
