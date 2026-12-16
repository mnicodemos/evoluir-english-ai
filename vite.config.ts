// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { loadEnv } from "vite";

// Load all env vars (including non-VITE_ server secrets) into process.env for server routes only.
const serverEnv = loadEnv(
  process.env["NODE_ENV"] || "development",
  process.cwd(),
  "",
);
Object.assign(process.env, serverEnv);

/**
 * "Conheça o app" tutorial shorts (2026-12-15): the mp4 files are stored
 * base64-encoded in src/assets/shorts-tutoriais (the GitHub connector only
 * pushes UTF-8) and emitted as real mp4 assets at build time; in dev they
 * are served decoded by middleware. URLs: /shorts-tutoriais/<file>.mp4
 */
function tutorialShortsPlugin() {
  // Tutorial series plus the Christmas series (2026-12-16), same mechanism.
  const series = ["shorts-tutoriais", "shorts-natal"] as const;
  const decode = (seriesName: string, name: string) =>
    Buffer.from(
      readFileSync(
        path.resolve(process.cwd(), "src/assets", seriesName, name),
        "utf8",
      ),
      "base64",
    );
  return {
    name: "tutorial-shorts",
    buildStart(this: { emitFile: (file: object) => void }) {
      for (const seriesName of series) {
        const dir = path.resolve(process.cwd(), "src/assets", seriesName);
        for (const name of readdirSync(dir).filter((file) =>
          file.endsWith(".mp4.b64"),
        )) {
          this.emitFile({
            type: "asset",
            fileName: `${seriesName}/${name.slice(0, -4)}`,
            source: decode(seriesName, name),
          });
        }
      }
    },
    configureServer(server: {
      middlewares: {
        use: (fn: (req: never, res: never, next: () => void) => void) => void;
      };
    }) {
      server.middlewares.use((req, res, next) => {
        const url = (req as { url?: string }).url ?? "";
        const match = url.match(
          /^\/(shorts-tutoriais|shorts-natal)\/([\w.-]+\.mp4)$/,
        );
        if (!match) return next();
        try {
          const body = decode(match[1], `${match[2]}.b64`);
          (res as { setHeader: (k: string, v: string) => void }).setHeader(
            "Content-Type",
            "video/mp4",
          );
          (res as { end: (body: Buffer) => void }).end(body);
        } catch {
          next();
        }
      });
    },
  };
}

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    plugins: [tutorialShortsPlugin()],
    resolve: {
      alias: [
        {
          find: /^entities\/lib\/decode\.js$/,
          replacement: path.resolve(
            process.cwd(),
            "node_modules/entities/lib/decode.js",
          ),
        },
        {
          find: /^entities\/lib\/encode\.js$/,
          replacement: path.resolve(
            process.cwd(),
            "node_modules/entities/lib/encode.js",
          ),
        },
        // Exact match only — subpaths like "entities/decode" (parse5's own v6 copy) must resolve normally.
        {
          find: /^entities$/,
          replacement: path.resolve(process.cwd(), "node_modules/entities"),
        },
      ],
    },
  },
});
