import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/query-client";
import { AppRouter } from "@/Route/AppRouter";
import "./index.css";

declare global {
  interface Window {
    __HSK_API_URL__?: string;
  }
}

// Try to get API URL from environment variables (set at build time)
const envApiBase = import.meta.env.VITE_API_URL as string | undefined;

// If not set, check if it's already configured on window (can be set by external config or script)
// Otherwise use development default
if (!window.__HSK_API_URL__) {
  if (envApiBase) {
    window.__HSK_API_URL__ = envApiBase;
  } else if (import.meta.env.DEV) {
    // Development: use localhost default
    window.__HSK_API_URL__ = "http://localhost:5000/api/v1";
  } else {
    // Production: require it to be configured
    console.error(
      "VITE_API_URL is not configured. Please set it in your Vercel environment variables.",
    );
    throw new Error(
      "API base URL is not configured. Set VITE_API_URL in your build environment.",
    );
  }
}

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AppRouter />
    </QueryClientProvider>
  </StrictMode>,
);
