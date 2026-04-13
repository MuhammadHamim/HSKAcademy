import type { RequestHandler, Response } from "express";
import logger from "@/lib/logger.js";

type RouteLatencyAccumulator = {
  samples: number[];
  totalRequests: number;
  status4xx: number;
  status5xx: number;
};

type RouteLatencySnapshot = {
  route: string;
  sampleCount: number;
  p50Ms: number;
  p95Ms: number;
  maxMs: number;
  meanMs: number;
  totalRequests: number;
  status4xx: number;
  status5xx: number;
};

const TRACKED_ROUTE_PATTERNS: Array<{ pattern: RegExp; key: string }> = [
  { pattern: /^\/courses\/?$/, key: "GET /courses" },
  { pattern: /^\/courses\/[^/]+\/?$/, key: "GET /courses/:slug" },
  {
    pattern: /^\/courses\/[^/]+\/lessons\/?$/,
    key: "GET /courses/:slug/lessons",
  },
  {
    pattern: /^\/courses\/[^/]+\/lessons\/\d+\/bootstrap\/?$/,
    key: "GET /courses/:slug/lessons/:order/bootstrap",
  },
  { pattern: /^\/lessons\/[^/]+\/?$/, key: "GET /lessons/:id" },
  {
    pattern:
      /^\/lessons\/[^/]+\/(vocabulary|readings|grammar|exercises|characters)\/?$/,
    key: "GET /lessons/:id/:content",
  },
];

const MAX_ROUTE_SAMPLES = 500;
const SUMMARY_LOG_INTERVAL_MS = 60_000;

const routeMetrics = new Map<string, RouteLatencyAccumulator>();
let nextSummaryLogAt = Date.now() + SUMMARY_LOG_INTERVAL_MS;

function resolveTrackedRoute(path: string): string | null {
  for (const entry of TRACKED_ROUTE_PATTERNS) {
    if (entry.pattern.test(path)) {
      return entry.key;
    }
  }

  return null;
}

function getOrCreateAccumulator(route: string): RouteLatencyAccumulator {
  const existing = routeMetrics.get(route);
  if (existing) {
    return existing;
  }

  const created: RouteLatencyAccumulator = {
    samples: [],
    totalRequests: 0,
    status4xx: 0,
    status5xx: 0,
  };

  routeMetrics.set(route, created);
  return created;
}

function percentile(samples: number[], ratio: number): number {
  if (samples.length === 0) {
    return 0;
  }

  const sorted = [...samples].sort((left, right) => left - right);
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil(sorted.length * ratio) - 1),
  );

  return sorted[index] ?? 0;
}

function buildLatencySnapshot(): RouteLatencySnapshot[] {
  const snapshots: RouteLatencySnapshot[] = [];

  for (const [route, accumulator] of routeMetrics.entries()) {
    if (accumulator.samples.length === 0) {
      continue;
    }

    const maxMs = Math.max(...accumulator.samples);
    const sumMs = accumulator.samples.reduce((sum, sample) => sum + sample, 0);

    snapshots.push({
      route,
      sampleCount: accumulator.samples.length,
      p50Ms: percentile(accumulator.samples, 0.5),
      p95Ms: percentile(accumulator.samples, 0.95),
      maxMs,
      meanMs: sumMs / accumulator.samples.length,
      totalRequests: accumulator.totalRequests,
      status4xx: accumulator.status4xx,
      status5xx: accumulator.status5xx,
    });
  }

  return snapshots.sort((left, right) => right.p95Ms - left.p95Ms);
}

function maybeLogSummary(): void {
  const now = Date.now();
  if (now < nextSummaryLogAt) {
    return;
  }

  nextSummaryLogAt = now + SUMMARY_LOG_INTERVAL_MS;

  const snapshot = buildLatencySnapshot();
  if (snapshot.length === 0) {
    return;
  }

  logger.info(
    {
      learnerReadLatency: snapshot,
      sampleWindowPerRoute: MAX_ROUTE_SAMPLES,
      summaryIntervalMs: SUMMARY_LOG_INTERVAL_MS,
    },
    "Learner read latency summary (p50/p95)",
  );
}

export function getLearnerReadLatencySnapshot(): {
  generatedAt: string;
  routes: RouteLatencySnapshot[];
} {
  return {
    generatedAt: new Date().toISOString(),
    routes: buildLatencySnapshot(),
  };
}

export const learnerReadLatencyMetrics: RequestHandler = (req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    next();
    return;
  }

  const trackedRoute = resolveTrackedRoute(req.path);
  if (!trackedRoute) {
    next();
    return;
  }

  const startedAt = process.hrtime.bigint();
  const originalWriteHead = res.writeHead.bind(res);

  res.writeHead = ((...args: Parameters<Response["writeHead"]>) => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    const timingValue = `app;dur=${durationMs.toFixed(2)}`;
    const existing = res.getHeader("Server-Timing");

    if (typeof existing === "string" && existing.trim().length > 0) {
      res.setHeader("Server-Timing", `${existing}, ${timingValue}`);
    } else {
      res.setHeader("Server-Timing", timingValue);
    }

    return originalWriteHead(...args);
  }) as Response["writeHead"];

  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;

    const metric = getOrCreateAccumulator(trackedRoute);
    metric.totalRequests += 1;

    if (res.statusCode >= 500) {
      metric.status5xx += 1;
    } else if (res.statusCode >= 400) {
      metric.status4xx += 1;
    }

    metric.samples.push(durationMs);
    if (metric.samples.length > MAX_ROUTE_SAMPLES) {
      metric.samples.shift();
    }

    maybeLogSummary();
  });

  next();
};
