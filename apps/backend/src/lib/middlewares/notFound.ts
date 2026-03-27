import type { NextFunction, Request, Response } from "express";
import AppError from "../errors/AppError.js";

const notFound = (req: Request, _res: Response, next: NextFunction) => {
  next(new AppError(404, `Not found: ${req.originalUrl}`));
};

export default notFound;
