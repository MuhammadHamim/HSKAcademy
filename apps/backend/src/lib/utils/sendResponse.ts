import type { Response } from "express";

type TResponse<T> = {
  statusCode: number;
  success?: boolean;
  message?: string;
  data: T;
  meta?: Record<string, unknown>;
};

/**
 * Sends a standardized JSON response.
 * `success` is auto-inferred from statusCode if not provided.
 */
const sendResponse = <T>(res: Response, data: TResponse<T>) => {
  const responseBody: Record<string, unknown> = {
    success: data.success ?? data.statusCode < 400,
    message: data.message,
    data: data.data,
  };
  if (data.meta) {
    responseBody.meta = data.meta;
  }
  res.status(data.statusCode).json(responseBody);
};

export default sendResponse;
