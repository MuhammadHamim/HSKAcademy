import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  coursesInfiniteQueryOptions,
  coursesQueryOptions,
} from "@repo/queries";
import { queryClient } from "@/lib/query-client";
import { AppRouter } from "@/Route/AppRouter";
import { ThemeProvider } from "@/app/theme/ThemeProvider";
import { CATALOG_QUERY_STALE_TIME_MS } from "@/lib/queryStaleTimes";
import { startWebVitalTracking } from "@/lib/webVitals";
import "./index.css";

const LEARNER_COURSE_FIELDS =
  "slug,level,titleZh,titleEn,titlePinyin,isPublished,order";

declare global {
  interface Window {
    __HSK_API_URL__?: string;
  }
}

const envApiBase = import.meta.env.VITE_API_URL;
if (envApiBase) {
  window.__HSK_API_URL__ = envApiBase;
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/dictionary-sw.js").catch(() => {
      // Service worker is optional for offline dictionary caching.
    });
  });
}

if (typeof window !== "undefined") {
  startWebVitalTracking();

  const pathname = window.location.pathname;
  const isCatalogPath = pathname === "/" || pathname === "/courses";

  if (isCatalogPath) {
    // Start catalog fetch as early as possible without blocking first paint.
    void Promise.allSettled([
      queryClient.prefetchQuery({
        ...coursesQueryOptions({
          sort: "order",
          isPublished: true,
          pagination: "cursor",
          limit: 8,
          fields: LEARNER_COURSE_FIELDS,
        }),
        staleTime: CATALOG_QUERY_STALE_TIME_MS,
      }),
      queryClient.prefetchInfiniteQuery(
        coursesInfiniteQueryOptions(
          {
            sort: "order",
            isPublished: true,
            pagination: "cursor",
            fields: LEARNER_COURSE_FIELDS,
          },
          {
            limit: 24,
            staleTime: CATALOG_QUERY_STALE_TIME_MS,
          },
        ),
      ),
    ]);
  }
}

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AppRouter />
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>,
);
