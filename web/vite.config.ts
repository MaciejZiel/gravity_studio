import { createReadStream, existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

/** The planet maps live once, in ../assets/planets, shared with the desktop app. */
const PLANET_MAPS = fileURLToPath(new URL("../assets/planets/", import.meta.url));

/** Serves the planet maps at textures/ in development and copies them there in the build. */
function planetMaps(): Plugin {
  return {
    name: "planet-maps",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = /^\/textures\/([\w-]+\.(?:jpg|png))$/.exec((req.url ?? "").split("?")[0]!)?.[1];
        if (!name || !existsSync(PLANET_MAPS + name)) return next();
        res.setHeader("Content-Type", name.endsWith(".png") ? "image/png" : "image/jpeg");
        createReadStream(PLANET_MAPS + name).pipe(res);
      });
    },
    generateBundle() {
      for (const name of readdirSync(PLANET_MAPS)) {
        this.emitFile({ type: "asset", fileName: `textures/${name}`, source: readFileSync(PLANET_MAPS + name) });
      }
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [planetMaps()],
  build: { outDir: "dist", target: "es2022", chunkSizeWarningLimit: 900 },
  test: { include: ["tests/**/*.test.ts"] },
});
