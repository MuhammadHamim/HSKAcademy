import mongoose from "mongoose";
import "reflect-metadata";
import config from "@/app/config/index.js";
import { CourseModel } from "@/app/modules/course/course.model.js";

async function main() {
  await mongoose.connect(config.database_url as string);

  const query = {
    isPublished: true,
  };

  const projection = {
    slug: 1,
    level: 1,
    titleZh: 1,
    titleEn: 1,
    titlePinyin: 1,
    isPublished: 1,
    order: 1,
    updatedAt: 1,
  };

  const execution = await CourseModel.find(query)
    .select(projection)
    .sort({ order: 1, _id: 1 })
    .limit(24)
    .lean()
    .explain("executionStats");

  console.log(JSON.stringify(execution, null, 2));

  await mongoose.disconnect();
}

void main().catch((error) => {
  console.error(error);
  process.exit(1);
});
