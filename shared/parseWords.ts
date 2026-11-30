import type { ParsedRow } from "./types";

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else quoted = false;
      } else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === "," || char === "\t") {
      row.push(cell.trim());
      cell = "";
    } else if (char === "\n") {
      row.push(cell.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      cell = "";
    } else if (char !== "\r") cell += char;
  }
  if (cell.length || row.length) {
    row.push(cell.trim());
    if (row.some(Boolean)) rows.push(row);
  }
  return rows;
}

function isHeader(cells: string[]): boolean {
  const first = cells[0]?.toLowerCase();
  return first === "từ" || first === "word" || first === "lemma" || first === "từ/cụm";
}

function rowFromCells(cells: string[]): ParsedRow {
  return {
    lemma: cells[0]?.trim() ?? "",
    meaningVi: cells[1]?.trim() ?? "",
    exampleEn: cells[2]?.trim() ?? "",
    note: cells[3]?.trim() ?? "",
    warnings: [],
  };
}

function splitLoose(line: string): string[] {
  if (line.includes("|")) return line.split("|").map((part) => part.trim());
  const dash = line.split(/\s+[—–-]\s+/);
  if (dash.length >= 2) return dash.map((part) => part.trim());
  const colon = line.split(":");
  if (colon.length === 2 && colon[0].length < 40) return colon.map((part) => part.trim());
  return [line.trim()];
}

export function parseWordList(text: string): { mode: string; rows: ParsedRow[] } {
  const source = text.replace(/^\uFEFF/, "").trim();
  if (!source) return { mode: "empty", rows: [] };
  const lines = source.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const useTable = lines.some((line) => line.includes("|") || line.includes("\t") || line.includes(","));
  const tableRows = useTable
    ? lines.some((line) => line.includes("|"))
      ? lines.map((line) => line.split("|").map((part) => part.trim()))
      : parseCsv(source)
    : lines.map(splitLoose);

  const body = tableRows.length && isHeader(tableRows[0]) ? tableRows.slice(1) : tableRows;
  const rows = body.map(rowFromCells).filter((row) => row.lemma);
  const seen = new Set<string>();
  for (const row of rows) {
    const key = `${row.lemma.toLowerCase()}::${row.meaningVi.toLowerCase()}`;
    if (!row.meaningVi) row.warnings.push("Chưa có nghĩa tiếng Việt");
    if (seen.has(key)) row.warnings.push("Từ này bị dán hai lần");
    seen.add(key);
  }
  return { mode: useTable ? "table" : "lines", rows };
}
