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
import { registerControllers } from "@/lib/core/registerControllers.js";
import { pingRedis } from "@/lib/redis/redis.client.js";
import { connectDB } from "@/lib/db.js";

// Module imports
import { PingController } from "@/app/modules/ping/ping.controller.js";
import { MediaController } from "@/app/modules/media/media.controller.js";
import { FirebaseAdminAccountController } from "@/app/modules/admin/firebase-admin-account.controller.js";
import {
  ActivityController,
  AdminActivityController,
} from "@/app/modules/activity/activity.controller.js";
import { StoryController } from "@/app/modules/story/story.controller.js";
import { StoryChapterController } from "@/app/modules/story-chapter/story-chapter.controller.js";
import { StoryProgressController } from "@/app/modules/story-progress/story-progress.controller.js";

const app: Application = express();

app.set("trust proxy", 1);

// CORS must be first
const configuredCorsOrigins = new Set(
  config.corsOrigin
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);

function isAllowedVercelOrigin(origin: string): boolean {
  try {
    const { protocol, hostname } = new URL(origin);
    if (protocol !== "https:") return false;

    // Vercel preview deployments use project-git-branch-owner.vercel.app.
    // Match only this app's known project prefixes, never arbitrary Vercel apps.
    return /^(?:adminhskacademy|hskacademy|hsk-academy-admin-panel|hsk-academy|hskadmin)(?:-git-[a-z0-9-]+)?\.vercel\.app$/i.test(
      hostname,
    );
  } catch {
    return false;
  }
}

app.use(
  cors({
    origin: (origin, callback) => {
      if (
        !origin ||
        configuredCorsOrigins.has(origin) ||
        isAllowedVercelOrigin(origin)
      ) {
        callback(null, true);
        return;
      }

      callback(null, false);
    },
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

// Root / health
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
      redis: redisOk ? "connected" : "disconnected",
      timestamp: new Date().toISOString(),
    },
  });
});

app.use(async (req: Request, _res: Response, next) => {
  const path = req.path || "";
  const isHealthPath =
    path === "/" ||
    path === "/api/health" ||
    path === "/api/v1/ping/health" ||
    path === "/api/v1/ping/health/";
  const isMediaSynthesisRequest =
    req.method === "POST" && path === "/api/v1/media/synthesize";

  if (isHealthPath || isMediaSynthesisRequest) {
    next();
    return;
  }

  try {
    await connectDB();
    next();
  } catch (error) {
    next(error);
  }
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

// Controllers
registerControllers(app, [
  PingController,
  MediaController,
  FirebaseAdminAccountController,
  ActivityController,
  AdminActivityController,
  StoryController,
  StoryChapterController,
  StoryProgressController,
]);

// 404 + global error handler
app.use(notFound);
app.use(globalErrorHandler);

export default app;
