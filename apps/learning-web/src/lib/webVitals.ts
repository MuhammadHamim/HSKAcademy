type WebVitalMetric = {
  name: "LCP" | "CLS" | "INP" | "FCP" | "TTFB";
  value: number;
  rating: "good" | "needs-improvement" | "poor";
  timestamp: number;
};

const webVitalBuffer: WebVitalMetric[] = [];

function rateMetric(metric: WebVitalMetric): WebVitalMetric["rating"] {
  switch (metric.name) {
    case "LCP":
      if (metric.value <= 2500) return "good";
      if (metric.value <= 4000) return "needs-improvement";
      return "poor";
    case "CLS":
      if (metric.value <= 0.1) return "good";
      if (metric.value <= 0.25) return "needs-improvement";
      return "poor";
    case "INP":
      if (metric.value <= 200) return "good";
      if (metric.value <= 500) return "needs-improvement";
      return "poor";
    case "FCP":
      if (metric.value <= 1800) return "good";
      if (metric.value <= 3000) return "needs-improvement";
      return "poor";
    case "TTFB":
      if (metric.value <= 800) return "good";
      if (metric.value <= 1800) return "needs-improvement";
      return "poor";
    default:
      return "needs-improvement";
  }
}

function pushMetric(name: WebVitalMetric["name"], value: number): void {
  const metric: WebVitalMetric = {
    name,
    value,
    rating: "good",
    timestamp: Date.now(),
  };

  metric.rating = rateMetric(metric);
  webVitalBuffer.push(metric);

  if (import.meta.env.DEV) {
    // Development visibility for local perf tuning.
    console.info("[web-vital]", metric);
  }
}

function observeLCP(): void {
  if (!("PerformanceObserver" in window)) {
    return;
  }

  const observer = new PerformanceObserver((list) => {
    const entries = list.getEntries();
    const last = entries[entries.length - 1];

    if (!last) {
      return;
    }

    pushMetric("LCP", last.startTime);
  });

  observer.observe({ type: "largest-contentful-paint", buffered: true });
}

function observeCLS(): void {
  if (!("PerformanceObserver" in window)) {
    return;
  }

  let cumulativeScore = 0;

  const observer = new PerformanceObserver((list) => {
    for (const entry of list.getEntries() as Array<
      PerformanceEntry & { value?: number; hadRecentInput?: boolean }
    >) {
      if (!entry.hadRecentInput && typeof entry.value === "number") {
        cumulativeScore += entry.value;
      }
    }

    pushMetric("CLS", cumulativeScore);
  });

  observer.observe({ type: "layout-shift", buffered: true });
}

function observeINP(): void {
  if (!("PerformanceObserver" in window)) {
    return;
  }

  const observer = new PerformanceObserver((list) => {
    let maxDuration = 0;

    for (const entry of list.getEntries() as Array<
      PerformanceEntry & { duration?: number }
    >) {
      if (typeof entry.duration === "number") {
        maxDuration = Math.max(maxDuration, entry.duration);
      }
    }

    if (maxDuration > 0) {
      pushMetric("INP", maxDuration);
    }
  });

  observer.observe({ type: "event", buffered: true });
}

function observeFCP(): void {
  const fcpEntry = performance
    .getEntriesByType("paint")
    .find((entry) => entry.name === "first-contentful-paint");

  if (fcpEntry) {
    pushMetric("FCP", fcpEntry.startTime);
  }
}

function observeTTFB(): void {
  const [navEntry] = performance.getEntriesByType(
    "navigation",
  ) as PerformanceNavigationTiming[];

  if (!navEntry) {
    return;
  }

  pushMetric("TTFB", navEntry.responseStart);
}

export function getWebVitalSnapshot(): WebVitalMetric[] {
  return [...webVitalBuffer];
}

export function startWebVitalTracking(): void {
  if (typeof window === "undefined") {
    return;
  }

  observeLCP();
  observeCLS();
  observeINP();
  observeFCP();
  observeTTFB();
}
