import "reflect-metadata";
import app from "./app.js";
import config from "@/app/config/index.js";
import { connectDB } from "@/lib/db.js";
import logger from "@/lib/logger.js";

async function main() {
  try {
    await connectDB();
    app.listen(config.port, () => {
      logger.info(`🚀 HSKAcademy API running on port ${config.port} [${config.NODE_ENV}]`);
    });
  } catch (error) {
    logger.error({ error }, "Failed to start server");
    process.exit(1);
  }
}

main();
