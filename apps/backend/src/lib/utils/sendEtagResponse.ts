import { createHash } from "node:crypto";
import type { Request, Response } from "express";
import sendResponse from "@/lib/utils/sendResponse.js";

type EtagResponsePayload<T> = {
  statusCode: number;
  success?: boolean;
  message?: string;
  data: T;
  meta?: Record<string, unknown>;
};

function buildResponseBody<T>(payload: EtagResponsePayload<T>) {
  const body: Record<string, unknown> = {
    success: payload.success ?? payload.statusCode < 400,
    message: payload.message,
    data: payload.data,
  };

  if (payload.meta) {
    body.meta = payload.meta;
  }

  return body;
}

function buildWeakEtag(body: unknown): string {
  const digest = createHash("sha1").update(JSON.stringify(body)).digest("base64");
  return `W/"${digest}"`;
}

function requestMatchesEtag(req: Request, etag: string): boolean {
  const ifNoneMatchHeader = req.headers["if-none-match"];

  if (!ifNoneMatchHeader) {
    return false;
  }

  const normalizedValue = Array.isArray(ifNoneMatchHeader)
    ? ifNoneMatchHeader.join(",")
    : ifNoneMatchHeader;

  return normalizedValue
    .split(",")
    .map((value) => value.trim())
    .some((value) => value === etag || value === "*");
}

export function sendEtagResponse<T>(
  req: Request,
  res: Response,
  payload: EtagResponsePayload<T>,
) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    sendResponse(res, payload);
    return;
  }

  const responseBody = buildResponseBody(payload);
  const etag = buildWeakEtag(responseBody);

  res.setHeader("ETag", etag);

  if (requestMatchesEtag(req, etag)) {
    res.status(304).end();
    return;
  }

  res.status(payload.statusCode).json(responseBody);
}