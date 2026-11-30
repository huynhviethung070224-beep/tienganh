import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { createApp } from "./app";
import { initDb } from "./db";
import { seedIfEmpty } from "./seed";

let app: ReturnType<typeof createApp> | null = null;

const types: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".json": "application/json",
  ".woff2": "font/woff2",
};

export function boot() {
  if (app) return app;
  const dataDir = process.env.VERCEL ? "/tmp/goc-tu" : process.env.DATA_DIR || join(process.cwd(), "data");
  mkdirSync(join(dataDir, "uploads"), { recursive: true });
  initDb(join(dataDir, "goc-tu.db"));
  seedIfEmpty();
  app = createApp();
  const dist = join(process.cwd(), "dist");
  if (existsSync(dist)) {
    app.get("*", async (c, next) => {
      if (c.req.path.startsWith("/api")) return next();
      const requested = c.req.path === "/" ? "/index.html" : c.req.path;
      const file = normalize(join(dist, requested));
      if (!file.startsWith(normalize(dist))) return c.text("Không thấy trang", 404);
      try {
        const data = readFileSync(file);
        return c.body(data, 200, { "Content-Type": types[extname(file)] || "application/octet-stream" });
      } catch {
        if (!existsSync(join(dist, "index.html"))) return next();
        const html = readFileSync(join(dist, "index.html"));
        return c.body(html, 200, { "Content-Type": "text/html; charset=utf-8" });
      }
    });
  }
  return app;
}
