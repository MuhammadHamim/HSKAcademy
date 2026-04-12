import type { RequestHandler } from "express";

const PUBLIC_CACHE_CONTROL =
  "public, max-age=300, s-maxage=1800, stale-while-revalidate=3600, stale-if-error=86400";
const PRIVATE_NO_STORE_CACHE_CONTROL = "private, no-store, max-age=0";

const LESSON_CONTENT_PATH_PATTERN =
  /^\/lessons\/[^/]+\/(vocabulary|readings|grammar|exercises|characters)\/?$/;

const PUBLIC_READ_PATH_PATTERNS: RegExp[] = [
  /^\/courses\/?$/,
  /^\/courses\/[^/]+\/?$/,
  /^\/courses\/[^/]+\/lessons\/?$/,
  /^\/lessons\/[^/]+\/?$/,
];

function isCacheablePublicReadPath(path: string): boolean {
  return PUBLIC_READ_PATH_PATTERNS.some((pattern) => pattern.test(path));
}

export const publicReadCacheControl: RequestHandler = (req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    next();
    return;
  }

  res.vary("Accept-Encoding");
  res.vary("Origin");
  res.vary("Authorization");
  res.vary("Cookie");

  if (req.headers.authorization || req.cookies?.accessToken) {
    res.setHeader("Cache-Control", PRIVATE_NO_STORE_CACHE_CONTROL);
    next();
    return;
  }

  if (LESSON_CONTENT_PATH_PATTERN.test(req.path)) {
    res.setHeader("Cache-Control", PRIVATE_NO_STORE_CACHE_CONTROL);
    next();
    return;
  }

  if (isCacheablePublicReadPath(req.path)) {
    res.setHeader("Cache-Control", PUBLIC_CACHE_CONTROL);
    next();
    return;
  }

  res.setHeader("Cache-Control", PRIVATE_NO_STORE_CACHE_CONTROL);
  next();
};
