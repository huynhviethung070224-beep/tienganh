import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { initDb } from "./db";
import { seedDemo, seedEmpty } from "./seed";

const mode = process.argv[2] === "empty" ? "empty" : "demo";
const dataDir = process.env.DATA_DIR || join(process.cwd(), "data");
rmSync(dataDir, { recursive: true, force: true });
mkdirSync(dataDir, { recursive: true });
initDb(join(dataDir, "goc-tu.db"));
if (mode === "empty") seedEmpty();
else seedDemo();
