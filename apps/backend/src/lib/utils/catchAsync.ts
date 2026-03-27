import type { NextFunction, Request, RequestHandler, Response } from "express";

/**
 * Wraps an async Express handler so thrown errors are forwarded to next().
 */
const catchAsync = (fn: RequestHandler) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

export default catchAsync;
