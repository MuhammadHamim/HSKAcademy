import mongoose from "mongoose";
import config from "@/app/config/index.js";
import logger from "@/lib/logger.js";

let connectionPromise: Promise<typeof mongoose> | null = null;
let dbConnected = false;

export function setDbConnected(value: boolean): void {
  dbConnected = value;
}

export function isDbConnected(): boolean {
  return mongoose.connection.readyState === 1 || dbConnected;
}

export async function connectDB(): Promise<void> {
  if (mongoose.connection.readyState === 1) return;

  if (!connectionPromise) {
    connectionPromise = mongoose
      .connect(config.database_url as string)
      .then((m) => {
        setDbConnected(true);
        logger.info("Database connected");
        return m;
      })
      .catch((err: unknown) => {
        connectionPromise = null;
        setDbConnected(false);
        logger.error({ err }, "Database connection failed");
        throw err;
      });
  }

  await connectionPromise;
}
