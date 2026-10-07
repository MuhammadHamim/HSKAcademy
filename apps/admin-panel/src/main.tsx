import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerChunkErrorRecovery } from "@/lib/chunk-error-recovery";
import { setupFirebaseAuth } from "@/lib/firebase/auth";
import { initializeFirebaseServices } from "@/lib/firebase/client";
import { ThemeProvider } from "@/app/theme/ThemeProvider";
import { App } from "@/App";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "./index.css";

declare global {
  interface Window {
    __HSK_API_URL__?: string;
  }
}

function readEnvString(name: string, legacyName?: string): string {
  const env = import.meta.env as Record<string, unknown>;
  const value = env[name];
  if (typeof value === "string" && value.trim()) {
    return value.trim();
  }

  if (legacyName) {
    const legacyValue = env[legacyName];
    if (typeof legacyValue === "string" && legacyValue.trim()) {
      return legacyValue.trim();
    }
  }

  return "";
}

const envApiBase = readEnvString("APP_API_URL", "VITE_API_URL");
if (envApiBase) {
  window.__HSK_API_URL__ = envApiBase;
}

const queryClient = new QueryClient();

registerChunkErrorRecovery();
void initializeFirebaseServices().catch(() => {
  // Firebase still works online if persistence setup is unavailable.
});
void setupFirebaseAuth().catch(() => {
  // Firebase auth init failures are handled by route-level auth guards.
});

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>,
);
