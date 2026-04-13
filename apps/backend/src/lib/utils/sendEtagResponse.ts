import { createHash } from "node:crypto";
import type { Request, Response } from "express";
import sendResponse from "@/lib/utils/sendResponse.js";

type EtagResponsePayload<T> = {
  statusCode: number;
  success?: boolean;
  message?: string;
  data: T;
  meta?: Record<string, unknown>;
  lastModifiedAt?: string | Date;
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
  const digest = createHash("sha1")
    .update(JSON.stringify(body))
    .digest("base64");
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

function normalizeLastModifiedHeader(value: string | Date): string | null {
  const date = value instanceof Date ? value : new Date(value);
  const timestamp = date.getTime();

  if (!Number.isFinite(timestamp)) {
    return null;
  }

  return new Date(timestamp).toUTCString();
}

function requestMatchesLastModified(
  req: Request,
  lastModifiedHeader: string,
): boolean {
  const ifModifiedSince = req.headers["if-modified-since"];

  if (!ifModifiedSince || Array.isArray(ifModifiedSince)) {
    return false;
  }

  const requestTimestamp = new Date(ifModifiedSince).getTime();
  const resourceTimestamp = new Date(lastModifiedHeader).getTime();

  if (
    !Number.isFinite(requestTimestamp) ||
    !Number.isFinite(resourceTimestamp)
  ) {
    return false;
  }

  return requestTimestamp >= resourceTimestamp;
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
  const lastModifiedHeader = payload.lastModifiedAt
    ? normalizeLastModifiedHeader(payload.lastModifiedAt)
    : null;

  res.setHeader("ETag", etag);

  if (lastModifiedHeader) {
    res.setHeader("Last-Modified", lastModifiedHeader);
  }

  if (
    requestMatchesEtag(req, etag) ||
    (lastModifiedHeader && requestMatchesLastModified(req, lastModifiedHeader))
  ) {
    res.status(304).end();
    return;
  }

  res.status(payload.statusCode).json(responseBody);
}
