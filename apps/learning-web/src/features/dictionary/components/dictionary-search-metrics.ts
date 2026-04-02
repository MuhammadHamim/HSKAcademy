import type { IDictionarySearchResponse } from "@repo/types";

const STORAGE_KEY = "hsk:dictionary:metrics:v1";
const MAX_SAMPLES = 240;

type DictionarySource = IDictionarySearchResponse["source"];

type PersistedDictionaryMetrics = {
  samples: number[];
  totalSearches: number;
  under200Count: number;
  sourceCounts: Record<DictionarySource, number>;
};

export type DictionaryMetricsSummary = {
  totalSearches: number;
  under200Rate: number;
  p50Ms: number;
  p95Ms: number;
};

const EMPTY_METRICS: PersistedDictionaryMetrics = {
  samples: [],
  totalSearches: 0,
  under200Count: 0,
  sourceCounts: {
    database: 0,
    "redis-cache": 0,
    "memory-cache": 0,
    "offline-cache": 0,
  },
};

function readPersistedMetrics(): PersistedDictionaryMetrics {
  if (typeof window === "undefined") {
    return EMPTY_METRICS;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return EMPTY_METRICS;
    }

    const parsed = JSON.parse(raw) as Partial<PersistedDictionaryMetrics>;
    if (!parsed || !Array.isArray(parsed.samples)) {
      return EMPTY_METRICS;
    }

    return {
      samples: parsed.samples
        .filter((value) => Number.isFinite(value))
        .slice(-MAX_SAMPLES),
      totalSearches:
        typeof parsed.totalSearches === "number" && parsed.totalSearches > 0
          ? Math.trunc(parsed.totalSearches)
          : 0,
      under200Count:
        typeof parsed.under200Count === "number" && parsed.under200Count > 0
          ? Math.trunc(parsed.under200Count)
          : 0,
      sourceCounts: {
        database: parsed.sourceCounts?.database ?? 0,
        "redis-cache": parsed.sourceCounts?.["redis-cache"] ?? 0,
        "memory-cache": parsed.sourceCounts?.["memory-cache"] ?? 0,
        "offline-cache": parsed.sourceCounts?.["offline-cache"] ?? 0,
      },
    };
  } catch {
    return EMPTY_METRICS;
  }
}

function writePersistedMetrics(metrics: PersistedDictionaryMetrics): void {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(metrics));
  } catch {
    // Ignore storage failures; metrics are best-effort only.
  }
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

  return Math.round(sorted[index] ?? 0);
}

export function recordDictionarySearchMetric(input: {
  source: DictionarySource;
  firstResultLatencyMs?: number;
}): DictionaryMetricsSummary {
  const current = readPersistedMetrics();

  const next: PersistedDictionaryMetrics = {
    samples: [...current.samples],
    totalSearches: current.totalSearches + 1,
    under200Count: current.under200Count,
    sourceCounts: {
      ...current.sourceCounts,
      [input.source]: current.sourceCounts[input.source] + 1,
    },
  };

  if (
    typeof input.firstResultLatencyMs === "number" &&
    Number.isFinite(input.firstResultLatencyMs) &&
    input.firstResultLatencyMs >= 0
  ) {
    const normalized = Math.round(input.firstResultLatencyMs);
    next.samples.push(normalized);

    if (next.samples.length > MAX_SAMPLES) {
      next.samples = next.samples.slice(next.samples.length - MAX_SAMPLES);
    }

    if (normalized < 200) {
      next.under200Count += 1;
    }
  }

  writePersistedMetrics(next);
  return summarizeDictionarySearchMetrics(next);
}

export function getDictionarySearchMetricsSummary(): DictionaryMetricsSummary {
  return summarizeDictionarySearchMetrics(readPersistedMetrics());
}

function summarizeDictionarySearchMetrics(
  metrics: PersistedDictionaryMetrics,
): DictionaryMetricsSummary {
  const denominator = metrics.samples.length;
  const under200Rate =
    denominator === 0
      ? 0
      : Math.round((metrics.under200Count / denominator) * 100);

  return {
    totalSearches: metrics.totalSearches,
    under200Rate,
    p50Ms: percentile(metrics.samples, 0.5),
    p95Ms: percentile(metrics.samples, 0.95),
  };
}
