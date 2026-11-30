import { readFileSync } from "node:fs";
import { build } from "esbuild";

const schema = readFileSync(new URL("../server/schema.sql", import.meta.url), "utf8");

await build({
  entryPoints: ["server/vercel-entry.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  outfile: "api/[...path].js",
  define: {
    "process.env.GOC_TU_SCHEMA": JSON.stringify(schema),
  },
});
