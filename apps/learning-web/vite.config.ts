import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  envPrefix: [
    "VITE_",
    "APP_",
    "APP_API_",
    "APP_FIREBASE_",
    "APP_FIRESTORE_",
    "APP_BUILD_",
    "APP_VERCEL_",
    "APP_GIT_",
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) {
            return;
          }

          if (id.includes("react-router")) {
            return "vendor-router";
          }

          if (id.includes("lucide-react")) {
            return "vendor-icons";
          }

          if (id.includes("hanzi-writer")) {
            return "vendor-hanzi";
          }

          if (id.includes("pinyin-pro")) {
            return "vendor-pinyin";
          }

          if (
            id.includes("scheduler") ||
            id.includes("node_modules/react/") ||
            id.includes("node_modules/react-dom/") ||
            id.includes("node_modules\\react\\") ||
            id.includes("node_modules\\react-dom\\")
          ) {
            return "vendor-react";
          }

          return "vendor";
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: { port: 5173, host: true },
});
