import { defineConfig } from "vite";

// base './' keeps every URL relative so the site works on GitHub Pages
// from any repository path. Output is kept FLAT (no subfolders) so the
// built files can be uploaded to GitHub one folder at a time on iPhone.
export default defineConfig({
  base: "./",
  server: { host: true, port: 3000 },
  build: {
    target: "es2019",
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        entryFileNames: "game.js",
        chunkFileNames: "game.js",
        assetFileNames: "[name][extname]",
      },
    },
  },
});
