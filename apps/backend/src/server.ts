import "reflect-metadata";
import { container } from "tsyringe";
import app from "./app.js";
import config from "@/app/config/index.js";
import { DictionaryService } from "@/app/modules/dictionary/dictionary.service.js";
import { connectDB } from "@/lib/db.js";
import logger from "@/lib/logger.js";

// Vercel serverless: @vercel/node expects a default export of the Express app.
export default app;

async function main(): Promise<void> {
  try {
    await connectDB();
    app.listen(config.port, () => {
      logger.info(
        `🚀 HSKAcademy API running on port ${config.port} [${config.NODE_ENV}]`,
      );

      // Warm dictionary indexing in the background to avoid first-query latency.
      void container
        .resolve(DictionaryService)
        .reindex(false)
        .catch((error) => {
          logger.warn({ error }, "Dictionary warm indexing skipped");
        });
    });
  } catch (error) {
    logger.error({ error }, "Failed to start server");
    process.exit(1);
  }
}

// Local/Docker: start HTTP server normally.
// Vercel: @vercel/node handles requests through the default export.
if (!process.env.VERCEL) {
  main();
}
