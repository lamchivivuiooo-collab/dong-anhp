import { defineConfig, type Plugin } from "vite";
import { fileURLToPath } from "node:url";

// base './' keeps every URL relative so the site works on GitHub Pages
// from any repository path. Output is kept FLAT (no subfolders) so the
// built files can be uploaded to GitHub one folder at a time on iPhone.
//
// Cấu trúc repo đang deploy trên GitHub Pages:
//   /index.html     = trang chủ repo (redirect sang ./dist/), KHÔNG phải entry Vite.
//   /src/index.html = HTML giao diện game — ENTRY của vite build (output: dist/index.html).
//
// Vì entry nằm trong src/, rollup emit HTML ở dist/src/index.html và ghi
// "../game.js". Plugin dưới đây đưa HTML về đúng dist/index.html (cấu trúc
// phẳng) và đổi các tham chiếu "../x" thành "./x".
function htmlToDistRoot(): Plugin {
  return {
    name: "html-to-dist-root",
    enforce: "post",
    generateBundle(_options, bundle) {
      const entry = "src/index.html";
      const asset = bundle[entry];
      if (!asset || asset.type !== "asset") return;
      let html: string =
        typeof asset.source === "string"
          ? asset.source
          : new TextDecoder().decode(asset.source as Uint8Array);
      html = html.replaceAll('"../', '"./');
      delete bundle[entry];
      asset.fileName = "index.html";
      asset.source = html;
      bundle["index.html"] = asset;
    },
  };
}

export default defineConfig({
  base: "./",
  server: { host: true, port: 3000 },
  build: {
    target: "es2019",
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      input: fileURLToPath(new URL("./src/index.html", import.meta.url)),
      output: {
        entryFileNames: "game.js",
        chunkFileNames: "game.js",
        assetFileNames: "[name][extname]",
      },
    },
  },
  plugins: [htmlToDistRoot()],
});
