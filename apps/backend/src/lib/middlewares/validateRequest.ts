import type { NextFunction, Request, Response } from "express";
import { z } from "zod";

/**
 * Express middleware that validates req.body/query/params against a Zod schema.
 */
const validateRequest = (schema: z.ZodType) => {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      schema.parse({
        body: req.body,
        query: req.query,
        params: req.params,
      });
      next();
    } catch (error) {
      next(error);
    }
  };
};

export default validateRequest;
