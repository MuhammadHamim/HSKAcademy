import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/query-client";
import { registerChunkErrorRecovery } from "@/lib/chunk-error-recovery";
import { setupFirebaseAuth } from "@/lib/firebase/auth";
import { ThemeProvider } from "@/app/theme/ThemeProvider";
import { App } from "@/App";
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

registerChunkErrorRecovery();
void setupFirebaseAuth().catch(() => {
  // Firebase auth is optional while admin-panel migrates model-by-model.
});

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </QueryClientProvider>
  </StrictMode>,
);
