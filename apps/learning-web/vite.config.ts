import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

const MARKDOWN_VENDOR_PATTERN =
  /node_modules[\\/](?:react-markdown|remark-|rehype-|micromark|mdast-|hast-|unist-|vfile|unified|property-information|space-separated-tokens|comma-separated-tokens|character-|decode-named-character-reference|stringify-entities|trim-lines|markdown-table|parse-entities|style-to-object|html-url-attributes|web-namespaces|longest-streak|is-plain-obj|devlop|trough|zwitch|ccount|bail)/;

export default defineConfig({
  plugins: [react(), tailwindcss()],
  envPrefix: ["APP_", "VITE_"],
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

          if (MARKDOWN_VENDOR_PATTERN.test(id)) {
            return "vendor-markdown";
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
