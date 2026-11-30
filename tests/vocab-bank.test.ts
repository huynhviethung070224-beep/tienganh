import { DatabaseSync } from "node:sqlite";
import { describe, expect, test } from "vitest";

describe("kho từ", () => {
  const db = new DatabaseSync("bank/vocab.sqlite", { readOnly: true });

  test("có 50000 từ, chia đều bốn cấp B1 đến C2", () => {
    const rows = db.prepare("SELECT level, count(*) AS n FROM words GROUP BY level ORDER BY level").all() as { level: string; n: number }[];
    expect(rows.map((row) => [row.level, Number(row.n)])).toEqual([
      ["B1", 8000],
      ["B2", 12000],
      ["C1", 15000],
      ["C2", 15000],
    ]);
  });

  test("mỗi từ có nghĩa tiếng Việt và một chủ đề", () => {
    const blank = db.prepare("SELECT count(*) AS n FROM words WHERE meaning_vi = '' OR topic = '' OR pos = ''").get() as { n: number };
    expect(Number(blank.n)).toBe(0);
    const topics = db.prepare("SELECT count(DISTINCT topic) AS n FROM words").get() as { n: number };
    expect(Number(topics.n)).toBeGreaterThan(10);
  });
});
