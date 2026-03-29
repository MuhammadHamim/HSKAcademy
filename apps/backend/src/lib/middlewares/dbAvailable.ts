import type { NextFunction, Request, Response } from "express";
import { isDbConnected } from "../db.js";

/**
 * Circuit breaker: return 503 if MongoDB is unavailable.
 * Placed after /health route so health check always responds.
 */
export const dbAvailable = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  if (req.path === "/v1/ping/health" || req.path === "/v1/ping/health/") {
    next();
    return;
  }

  if (!isDbConnected()) {
    res.status(503).json({
      success: false,
      message: "Service unavailable — database connection lost",
      errorSources: [{ path: "", message: "Database not connected" }],
    });
    return;
  }
  next();
};
