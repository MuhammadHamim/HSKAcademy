import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import type { Plugin } from "vite";

function offlineAssetManifestPlugin(): Plugin {
  return {
    name: "learning-web-offline-asset-manifest",
    generateBundle(_options, bundle) {
      const assets = Object.values(bundle)
        .filter(
          (output) =>
            output.type === "chunk" ||
            (output.type === "asset" &&
              /\.(?:css|woff2?|ttf|otf|png|jpe?g|svg|webp)$/i.test(output.fileName)),
        )
        .map((output) => `/${output.fileName}`);
      this.emitFile({
        type: "asset",
        fileName: "offline-assets.json",
        source: JSON.stringify([...new Set(assets)]),
      });
    },
  };
}

const MARKDOWN_VENDOR_PATTERN =
  /node_modules[\\/](?:react-markdown|remark-|rehype-|micromark|mdast-|hast-|unist-|vfile|unified|property-information|space-separated-tokens|comma-separated-tokens|character-|decode-named-character-reference|stringify-entities|trim-lines|markdown-table|parse-entities|style-to-object|html-url-attributes|web-namespaces|longest-streak|is-plain-obj|devlop|trough|zwitch|ccount|bail)/;

export default defineConfig({
  plugins: [react(), tailwindcss(), offlineAssetManifestPlugin()],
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
    // Workspace-linked packages can resolve their own React copy. Keep every
    // import on the app's React runtime so hooks share the renderer dispatcher.
    dedupe: ["react", "react-dom"],
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: { port: 5173, host: true, strictPort: true },
});
