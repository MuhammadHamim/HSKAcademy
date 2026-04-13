import express, { Application, Request, Response } from "express";
import cors from "cors";
import compression from "compression";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import morgan from "morgan";
import "reflect-metadata";
import config, { configValidation } from "@/app/config/index.js";
import globalErrorHandler from "@/lib/errors/error.middleware.js";
import notFound from "@/lib/middlewares/notFound.js";
import { globalLimiter } from "@/lib/middlewares/rateLimiter.js";
import { dbAvailable } from "@/lib/middlewares/dbAvailable.js";
import { publicReadCacheControl } from "@/lib/middlewares/publicReadCacheControl.js";
import { learnerReadLatencyMetrics } from "@/lib/middlewares/learnerReadLatencyMetrics.js";
import { registerControllers } from "@/lib/core/registerControllers.js";
import { connectDB, isDbConnected } from "@/lib/db.js";
import { pingRedis } from "@/lib/redis/redis.client.js";
import logger from "@/lib/logger.js";

// ─── Module imports ───────────────────────────────────────────
import { PingController } from "@/app/modules/ping/ping.controller.js";
import { AuthController } from "@/app/modules/auth/auth.controller.js";
import { AdminController } from "@/app/modules/admin/admin.controller.js";
import { UserController } from "@/app/modules/user/user.controller.js";
import { CourseController } from "@/app/modules/course/course.controller.js";
import { LessonController } from "@/app/modules/lesson/lesson.controller.js";
import { VocabularyController } from "@/app/modules/vocabulary/vocabulary.controller.js";
import { ReadingController } from "@/app/modules/reading/reading.controller.js";
import { GrammarController } from "@/app/modules/grammar/grammar.controller.js";
import { ExerciseController } from "@/app/modules/exercise/exercise.controller.js";
import { MediaController } from "@/app/modules/media/media.controller.js";
import { ImportController } from "@/app/modules/import-export/import.controller.js";
import { ProgressController } from "@/app/modules/progress/progress.controller.js";
import { DictionaryController } from "@/app/modules/dictionary/dictionary.controller.js";
import { HskContentController } from "@/app/modules/hsk-content/hsk-content.controller.js";
import { QuizController } from "@/app/modules/quiz/quiz.controller.js";
import { LeaderboardController } from "@/app/modules/leaderboard/leaderboard.controller.js";
import { FeedbackController } from "@/app/modules/feedback/feedback.controller.js";

const app: Application = express();

if (process.env.VERCEL) {
  // Warm DB handshake during function bootstrap to reduce first-request latency.
  void connectDB().catch((error) => {
    logger.warn({ error }, "Initial DB warmup failed; request-time retry enabled");
  });
}

app.set("trust proxy", 1);

// CORS — must be first
app.use(
  cors({
    origin: config.corsOrigin.split(",").map((o) => o.trim()),
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Auth-Role"],
  }),
);

// Compression
app.use(compression({ level: 6, threshold: 1024 }));

// Logging
if (config.NODE_ENV === "development") {
  app.use(morgan("dev"));
} else {
  app.use(morgan("combined"));
}

// Security headers
app.use(helmet());

// Rate limiting
app.use("/api", globalLimiter);

// Parsers
app.use(express.json({ limit: "50kb" }));
app.use(express.urlencoded({ extended: true, limit: "50kb" }));
app.use(cookieParser());

// ─── Root / Health ────────────────────────────────────────────
app.get("/", (_req: Request, res: Response) => {
  res.json({
    status: "success",
    message: "HSKAcademy API",
    version: "1.0.0",
    timestamp: new Date().toISOString(),
    endpoints: { api: "/api/v1", health: "/api/v1/ping/health" },
  });
});

app.get("/api/health", async (_req: Request, res: Response) => {
  const redisOk = await pingRedis();

  res.status(redisOk ? 200 : 503).json({
    success: redisOk,
    data: {
      db: isDbConnected() ? "connected" : "disconnected",
      redis: redisOk ? "connected" : "disconnected",
      timestamp: new Date().toISOString(),
    },
  });
});

// If required environment is invalid, return explicit 503 instead of crashing the function.
if (!configValidation.isValid) {
  app.use((req: Request, res: Response, next) => {
    const path = req.path || "";
    const isDiagnosticsPath =
      path === "/" ||
      path === "/api/health" ||
      path === "/api/health/" ||
      path === "/api/v1/ping/health" ||
      path === "/api/v1/ping/health/";

    if (isDiagnosticsPath) {
      next();
      return;
    }

    res.status(503).json({
      success: false,
      message: "Service configuration is incomplete",
      errorSources: configValidation.issues.map((issue) => ({
        path: issue.path,
        message: issue.message,
      })),
    });
  });
}

// Lazy DB connection
app.use((req, _res, next) => {
  if (
    req.path === "/api/v1/ping/health" ||
    req.path === "/api/v1/ping/health/"
  ) {
    next();
    return;
  }

  connectDB()
    .then(() => next())
    .catch(next);
});

// DB circuit breaker (after health endpoint)
app.use("/api", dbAvailable);

// Cache policy for public learner read endpoints.
app.use("/api/v1", publicReadCacheControl);

// In-process latency instrumentation for learner read endpoints.
app.use("/api/v1", learnerReadLatencyMetrics);

// ─── Controllers ─────────────────────────────────────────────
registerControllers(app, [
  PingController,
  AuthController,
  AdminController,
  UserController,
  CourseController,
  LessonController,
  VocabularyController,
  ReadingController,
  GrammarController,
  ExerciseController,
  MediaController,
  ImportController,
  ProgressController,
  DictionaryController,
  HskContentController,
  QuizController,
  LeaderboardController,
  FeedbackController,
]);

// 404 + global error handler
app.use(notFound);
app.use(globalErrorHandler);

export default app;
