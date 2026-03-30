import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import logger from "@/lib/logger.js";
import AppError from "./AppError.js";
import { isMongoStorageQuotaError } from "./mongo.error.js";

export type TErrorSource = {
  path: string | number;
  message: string;
};

const globalErrorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  let statusCode = 500;
  let message = "Something went wrong";
  let errorSources: TErrorSource[] = [
    { path: "", message: "Something went wrong" },
  ];

  // ─── Zod Validation Error ──────────────────────────────────────
  if (err instanceof ZodError) {
    statusCode = 400;
    message = "Validation error";
    errorSources = err.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));
  }
  // ─── Application Error ─────────────────────────────────────────
  else if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
    errorSources = [{ path: "", message: err.message }];
  }
  // ─── JWT Token Expired ─────────────────────────────────────────
  else if (err instanceof jwt.TokenExpiredError) {
    statusCode = 401;
    message = "Token has expired. Please log in again.";
    errorSources = [{ path: "token", message }];
  }
  // ─── JWT Invalid Token ─────────────────────────────────────────
  else if (err instanceof jwt.JsonWebTokenError) {
    statusCode = 401;
    message = "Invalid token. Please log in again.";
    errorSources = [{ path: "token", message }];
  }
  // ─── Mongoose Validation Error ─────────────────────────────────
  else if (err instanceof mongoose.Error.ValidationError) {
    statusCode = 400;
    message = "Validation error";
    errorSources = Object.values(err.errors).map((e) => ({
      path: e.path,
      message: e.message,
    }));
  }
  // ─── Mongoose Cast Error ───────────────────────────────────────
  else if (err instanceof mongoose.Error.CastError) {
    statusCode = 400;
    message = `Invalid ${err.path}: ${err.value}`;
    errorSources = [{ path: err.path, message }];
  }
  // ─── MongoDB Duplicate Key ──────────────────────────────────────
  else if ((err as Record<string, unknown>).code === 11000) {
    statusCode = 409;
    const keyValue = (err as Record<string, Record<string, unknown>>).keyValue;
    const field = Object.keys(keyValue || {})[0] ?? "field";
    message = `Duplicate value for '${field}'`;
    errorSources = [{ path: field, message }];
  }
  // ─── MongoDB Storage Quota Exceeded ───────────────────────────
  else if (isMongoStorageQuotaError(err)) {
    statusCode = 503;
    message =
      "Database storage quota exceeded. Free up storage or upgrade the MongoDB Atlas plan.";
    errorSources = [{ path: "database", message }];
  }
  // ─── Malformed JSON ────────────────────────────────────────────
  else if (
    err instanceof SyntaxError &&
    "body" in err &&
    (err as Record<string, unknown>).type === "entity.parse.failed"
  ) {
    statusCode = 400;
    message = "Invalid JSON in request body";
    errorSources = [{ path: "body", message }];
  }
  // ─── Generic Error ─────────────────────────────────────────────
  else if (err instanceof Error) {
    const safeMessage =
      process.env.NODE_ENV === "production"
        ? "Something went wrong"
        : err.message;
    message = safeMessage;
    errorSources = [{ path: "", message: safeMessage }];
  }

  if (statusCode >= 500) {
    logger.error(
      { err, statusCode, url: _req.url, method: _req.method },
      message,
    );
  }

  res.status(statusCode).json({
    success: false,
    message,
    errorSources,
    stack: process.env.NODE_ENV === "development" ? err?.stack : undefined,
  });
};

export default globalErrorHandler;
