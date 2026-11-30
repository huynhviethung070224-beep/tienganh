import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export type VocabWord = {
  id: number;
  lemma: string;
  pos: string;
  meaningVi: string;
  exampleEn: string;
  level: string;
  topic: string;
};

const LEVELS = ["B1", "B2", "C1", "C2"];

let bank: DatabaseSync | null = null;
let missing = false;

function openBank() {
  if (bank || missing) return bank;
  const here = dirname(fileURLToPath(import.meta.url));
  const found = [join(here, "../bank/vocab.sqlite"), join(process.cwd(), "bank/vocab.sqlite")].find((path) => existsSync(path));
  if (!found) {
    missing = true;
    return null;
  }
  bank = new DatabaseSync(found, { readOnly: true });
  return bank;
}

function like(value: string) {
  return value.replace(/[%_]/g, "");
}

export function searchVocab(input: { level?: string; topic?: string; q?: string; offset?: number; limit?: number }) {
  const database = openBank();
  if (!database) return null;
  const level = input.level && LEVELS.includes(input.level) ? input.level : "";
  const topic = String(input.topic || "").trim().slice(0, 40);
  const q = like(String(input.q || "").trim().slice(0, 40));
  const limit = Math.min(40, Math.max(1, Number(input.limit) || 30));
  const offset = Math.max(0, Number(input.offset) || 0);
  const where = "WHERE (? = '' OR level = ?) AND (? = '' OR topic = ?) AND (? = '' OR lemma LIKE ? OR meaning_vi LIKE ?)";
  const params = [level, level, topic, topic, q, `${q}%`, `%${q}%`];
  const total = database.prepare(`SELECT count(*) AS n FROM words ${where}`).get(...params) as { n: number };
  const words = database.prepare(
    `SELECT id, lemma, pos, meaning_vi AS meaningVi, example_en AS exampleEn, level, topic
     FROM words ${where} ORDER BY rank LIMIT ? OFFSET ?`,
  ).all(...params, limit, offset) as VocabWord[];
  const levels = database.prepare("SELECT level, count(*) AS count FROM words GROUP BY level").all() as { level: string; count: number }[];
  const topics = database.prepare("SELECT topic, count(*) AS count FROM words GROUP BY topic ORDER BY count DESC").all() as { topic: string; count: number }[];
  const all = database.prepare("SELECT count(*) AS n FROM words").get() as { n: number };
  return { total: Number(total.n), bankTotal: Number(all.n), words, levels, topics };
}
