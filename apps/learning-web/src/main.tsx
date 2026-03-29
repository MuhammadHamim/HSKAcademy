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

const envApiBase = import.meta.env.VITE_API_URL;
if (envApiBase) {
  window.__HSK_API_URL__ = envApiBase;
}

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AppRouter />
    </QueryClientProvider>
  </StrictMode>,
);
