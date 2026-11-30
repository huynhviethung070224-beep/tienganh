import { DatabaseSync } from "node:sqlite";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export type Row = Record<string, any>;

export class HttpError extends Error {
  status: number;
  detail?: unknown;

  constructor(status: number, message: string, detail?: unknown) {
    super(message);
    this.status = status;
    this.detail = detail;
  }
}

let database: DatabaseSync | null = null;

export function initDb(filename: string) {
  database = new DatabaseSync(filename);
  database.exec("PRAGMA foreign_keys = ON");
  database.exec("PRAGMA busy_timeout = 4000");
  database.exec(loadSchema());
  return database;
}

export function getDb() {
  if (!database) throw new Error("Cơ sở dữ liệu chưa được mở.");
  return database;
}

function loadSchema() {
  const embedded = process.env.GOC_TU_SCHEMA;
  if (embedded && embedded.includes("CREATE TABLE")) return embedded;
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    join(here, "schema.sql"),
    join(here, "../server/schema.sql"),
    join(process.cwd(), "server/schema.sql"),
  ];
  const found = candidates.find((path) => existsSync(path));
  if (!found) throw new Error("Không thấy schema.sql");
  return readFileSync(found, "utf8");
}

function args(params: Array<string | number | null | undefined>) {
  return params.map((value) => (value === undefined ? null : value));
}

export function q(sql: string, ...params: Array<string | number | null | undefined>): Row[] {
  return getDb().prepare(sql).all(...args(params)) as Row[];
}

export function one(sql: string, ...params: Array<string | number | null | undefined>): Row | undefined {
  return getDb().prepare(sql).get(...args(params)) as Row | undefined;
}

export function run(sql: string, ...params: Array<string | number | null | undefined>) {
  return getDb().prepare(sql).run(...args(params));
}

export function tx<T>(fn: () => T): T {
  const db = getDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      /* already closed */
    }
    throw error;
  }
}
