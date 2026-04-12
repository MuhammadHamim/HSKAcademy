import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/query-client";
import { AppRouter } from "@/Route/AppRouter";
import { ThemeProvider } from "@/app/theme/ThemeProvider";
import "./index.css";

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

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AppRouter />
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>,
);
