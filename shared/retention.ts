import { daysBetween } from "./time";

export type RetentionAttempt = {
  senseId: string;
  skill: string;
  responseType: string;
  date: string;
  outcome: string;
  usedHint: boolean;
  sawSolution: boolean;
  excluded: boolean;
  counts: boolean;
};

export type RetentionItem = {
  senseId: string;
  date: string;
  correct: boolean;
  usedHint: boolean;
  outcome: string;
};

export type RetentionReport = {
  correct: number;
  total: number;
  ready: boolean;
  text: string;
  items: RetentionItem[];
};

function previousContact(sorted: RetentionAttempt[], index: number): string | null {
  for (let i = index - 1; i >= 0; i -= 1) {
    if (!sorted[i].excluded) return sorted[i].date;
  }
  return null;
}

export function retentionSeven(
  attempts: RetentionAttempt[],
  window?: { from: string; to: string },
): RetentionReport {
  const bySense = new Map<string, RetentionAttempt[]>();
  for (const attempt of attempts) {
    const list = bySense.get(attempt.senseId) ?? [];
    list.push(attempt);
    bySense.set(attempt.senseId, list);
  }

  const items: RetentionItem[] = [];
  for (const [senseId, list] of bySense) {
    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date) || a.outcome.localeCompare(b.outcome));
    let chosen: RetentionItem | null = null;
    for (let index = 0; index < sorted.length; index += 1) {
      const attempt = sorted[index];
      if (!attempt.counts || attempt.excluded) continue;
      if (attempt.skill !== "recall" || attempt.responseType !== "typed") continue;
      if (attempt.outcome === "practice" || attempt.outcome === "seen" || attempt.sawSolution) continue;
      if (window && (attempt.date < window.from || attempt.date > window.to)) continue;
      const prior = previousContact(sorted, index);
      if (!prior || daysBetween(prior, attempt.date) < 7) continue;
      const correct = attempt.outcome === "correct" && !attempt.usedHint;
      chosen = { senseId, date: attempt.date, correct, usedHint: attempt.usedHint, outcome: attempt.outcome };
      break;
    }
    if (chosen) items.push(chosen);
  }

  const total = items.length;
  const correct = items.filter((item) => item.correct).length;
  if (total === 0) {
    return { correct: 0, total: 0, ready: false, text: "Chưa đủ dữ liệu", items };
  }
  return { correct, total, ready: true, text: `${correct}/${total}`, items };
}

export function isFirm(attempts: RetentionAttempt[], skill: string): boolean {
  const sorted = [...attempts]
    .filter((attempt) => !attempt.excluded)
    .sort((a, b) => a.date.localeCompare(b.date));
  const goods = sorted.filter(
    (attempt) =>
      attempt.skill === skill &&
      attempt.counts &&
      attempt.outcome === "correct" &&
      !attempt.usedHint &&
      !attempt.sawSolution,
  );
  const days = new Set(goods.map((attempt) => attempt.date));
  if (days.size < 2) return false;
  return goods.some((attempt) => {
    const index = sorted.indexOf(attempt);
    const prior = previousContact(sorted, index);
    return prior !== null && daysBetween(prior, attempt.date) >= 7;
  });
}
