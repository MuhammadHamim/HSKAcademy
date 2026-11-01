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
import { ChineseFontProvider } from "@/app/font/ChineseFontProvider";
import { AuthProvider } from "@/contexts/AuthContext";
import { CATALOG_QUERY_STALE_TIME_MS } from "@/lib/queryStaleTimes";
import { startWebVitalTracking } from "@/lib/webVitals";
import "./index.css";
// import Resume from "@/Resume-master";
// import Resume from "@/Resume-Job-ZH";
// import Resume from "@/Resume-course";

const CANONICAL_LEARNER_ORIGIN = "https://hskacademy.vercel.app";
const LEGACY_LEARNER_HOSTS = new Set([
  "hsk-academy-learning-web.vercel.app",
  "hsk-academy.vercel.app",
]);

if (
  typeof window !== "undefined" &&
  LEGACY_LEARNER_HOSTS.has(window.location.hostname)
) {
  window.location.replace(
    `${CANONICAL_LEARNER_ORIGIN}${window.location.pathname}${window.location.search}${window.location.hash}`,
  );
}

function updateKaiAvailabilityClass(): void {
  if (typeof document === "undefined") {
    return;
  }

  const root = document.documentElement;
  const fontSet = document.fonts;

  if (!fontSet || typeof fontSet.check !== "function") {
    root.classList.remove("hsk-kai-available");
    return;
  }

  const applyClass = () => {
    const hasKaiFont = fontSet.check('16px "HSK Chinese Kai"', "汉字");
    root.classList.toggle("hsk-kai-available", hasKaiFont);
  };

  applyClass();

  void fontSet.ready
    .then(() => {
      applyClass();
    })
    .catch(() => {
      root.classList.remove("hsk-kai-available");
    });
}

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
  const assetRecoveryKey = "hsk-asset-recovery-attempted";
  const recoverFromStaleBuild = () => {
    try {
      if (sessionStorage.getItem(assetRecoveryKey) === "1") return;
      sessionStorage.setItem(assetRecoveryKey, "1");
      void caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((key) => key.startsWith("hsk-learning-"))
              .map((key) => caches.delete(key)),
          ),
        )
        .finally(() => window.location.reload());
    } catch {
      window.location.reload();
    }
  };
  window.addEventListener("error", (event) => {
    const message = event.message ?? "";
    const filename = event.filename ?? "";
    if (
      message.includes("Failed to load module script") ||
      message.includes("Failed to fetch dynamically imported module") ||
      /\.(?:js|css)(?:$|\?)/.test(filename)
    ) {
      recoverFromStaleBuild();
    }
  });

  const hadController = Boolean(navigator.serviceWorker.controller);
  let isReloadingForWorkerUpdate = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || isReloadingForWorkerUpdate) return;
    isReloadingForWorkerUpdate = true;
    window.location.reload();
  });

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
  void navigator.serviceWorker
    .register("/sw.js", { updateViaCache: "none" })
    .then((registration) => registration.update().catch(() => undefined))
    .catch((error) => {
      console.warn("The offline app worker could not be registered.", error);
    });
}

if (typeof window !== "undefined") {
  updateKaiAvailabilityClass();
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
      <ChineseFontProvider>
        <AuthProvider>
          <AppRouter />
        </AuthProvider>
      </ChineseFontProvider>
    </ThemeProvider>
    {/* <Resume /> */}
    {/* <Resume /> */}
  
  </StrictMode>,
);
