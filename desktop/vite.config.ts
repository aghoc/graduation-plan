import { rm } from "node:fs/promises";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const desktopDirectory = dirname(fileURLToPath(import.meta.url));

// public/ 전체가 앱 실행 파일에 내장되므로, 웹 공유 미리보기에만 쓰는 파일은 뺀다.
const WEB_ONLY_ASSETS = ["og.png"];

function excludeWebOnlyAssets(): Plugin {
  let outDir = "";
  return {
    name: "exclude-web-only-assets",
    apply: "build",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    async closeBundle() {
      await Promise.all(WEB_ONLY_ASSETS.map((file) => rm(resolve(outDir, file), { force: true })));
    },
  };
}

export default defineConfig({
  root: desktopDirectory,
  publicDir: resolve(desktopDirectory, "../public"),
  base: "./",
  plugins: [react(), excludeWebOnlyAssets()],
  server: {
    host: process.env.TAURI_DEV_HOST || "127.0.0.1",
    port: 1420,
    strictPort: true,
  },
  build: {
    outDir: resolve(desktopDirectory, "../desktop-dist"),
    emptyOutDir: true,
    target: process.env.TAURI_ENV_PLATFORM === "windows" ? "chrome105" : "safari13",
  },
});
