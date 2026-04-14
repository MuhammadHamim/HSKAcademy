import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import {
  preloadPublishedCourses,
  preloadPublishedCoursesFirstPage,
} from "@/features/course/queries/firestore-course.queries";
import { initializeFirebaseAuthSessionSync } from "@/features/auth/services/firebase-auth-session-sync";
import { setupFirebaseAuth } from "@/lib/firebase/auth";
import { initializeFirebaseServices } from "@/lib/firebase/client";
import { AppRouter } from "@/Route/AppRouter";
import { ThemeProvider } from "@/app/theme/ThemeProvider";
import { AuthProvider } from "@/contexts/AuthContext";
import { CATALOG_QUERY_STALE_TIME_MS } from "@/lib/queryStaleTimes";
import { startWebVitalTracking } from "@/lib/webVitals";
import "./index.css";

void initializeFirebaseServices().catch(() => {
  // Firebase still works online if persistence setup is unavailable.
});

void setupFirebaseAuth()
  .catch(() => {
    // Authentication can continue with default or fallback persistence.
  })
  .finally(() => {
    initializeFirebaseAuthSessionSync();
  });

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    // Legacy dictionary service worker proxied backend API paths; remove it after Firebase migration.
    void navigator.serviceWorker
      .getRegistrations()
      .then((registrations) =>
        Promise.all(
          registrations
            .filter((registration) =>
              registration.active?.scriptURL.includes("/dictionary-sw.js"),
            )
            .map((registration) => registration.unregister()),
        ),
      )
      .catch(() => {
        // Cleanup is best effort.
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
      preloadPublishedCourses({
        limit: 8,
        staleTimeMs: CATALOG_QUERY_STALE_TIME_MS,
      }),
      preloadPublishedCoursesFirstPage({
        pageSize: 24,
        staleTimeMs: CATALOG_QUERY_STALE_TIME_MS,
      }),
    ]);
  }
}

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <ThemeProvider>
      <AuthProvider>
        <AppRouter />
      </AuthProvider>
    </ThemeProvider>
  </StrictMode>,
);
