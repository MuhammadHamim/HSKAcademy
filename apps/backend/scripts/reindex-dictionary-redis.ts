import "reflect-metadata";
import mongoose from "mongoose";
import { container } from "tsyringe";
import { connectDB } from "../src/lib/db.js";
import { DictionaryService } from "../src/app/modules/dictionary/dictionary.service.js";

async function main() {
  await connectDB();

  const service = container.resolve(DictionaryService);
  const result = await service.reindex(true);

  console.info("[dictionary:redis] reindex complete");
  console.info(JSON.stringify(result, null, 2));
}

main()
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[error] ${message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
