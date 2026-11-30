import { isFirm, retentionSeven, type RetentionAttempt } from "../shared/retention";
import { firmLabel, skillLabel } from "../shared/phrases";
import { addDays, zonedDate } from "../shared/time";
import { q, type Row } from "./db";
import { dueSenses, todayFor } from "./learning";

function dated(attempt: Row, timeZone: string): RetentionAttempt {
  return {
    senseId: attempt.sense_id || "",
    skill: attempt.skill,
    responseType: attempt.response_type,
    date: zonedDate(timeZone, new Date(attempt.created_at)),
    outcome: attempt.outcome,
    usedHint: Boolean(attempt.used_hint),
    sawSolution: Boolean(attempt.saw_solution),
    excluded: Boolean(attempt.excluded),
    counts: Boolean(attempt.counts_toward_review),
  };
}

export function buildProgress(studentId: string, classroom: Row) {
  const today = todayFor(classroom);
  const timezone = classroom.timezone || "Asia/Ho_Chi_Minh";
  const attempts = q(
    `SELECT a.*, s.lemma, s.meaning_vi
     FROM attempts a LEFT JOIN senses s ON s.id = a.sense_id
     WHERE a.student_id = ? AND a.excluded = 0 AND a.source != 'survey'
     ORDER BY a.created_at`,
    studentId,
  );
  const mapped = attempts.map((attempt) => dated(attempt, timezone));
  const retention = retentionSeven(mapped, { from: addDays(today, -28), to: today });
  const lemmas = new Map(attempts.map((attempt) => [attempt.sense_id, { lemma: attempt.lemma, meaningVi: attempt.meaning_vi }]));
  const withLemma = (senseId: string) => ({ senseId, lemma: lemmas.get(senseId)?.lemma || "Từ", meaningVi: lemmas.get(senseId)?.meaningVi || "" });

  const skills = ["recognize", "recall", "listen", "use"].map((skill) => {
    const rows = mapped.filter((attempt) => attempt.skill === skill && attempt.counts && ["correct", "hinted", "again", "unknown"].includes(attempt.outcome));
    const senses = [...new Set(rows.map((attempt) => attempt.senseId))];
    const firm = senses.filter((senseId) => isFirm(mapped.filter((attempt) => attempt.senseId === senseId), skill));
    return {
      skill,
      label: skillLabel(skill),
      firmLabel: firmLabel(skill),
      correct: rows.filter((attempt) => attempt.outcome === "correct" && !attempt.usedHint).length,
      total: rows.length,
      firm: firm.length,
      items: senses.map((senseId) => {
        const latest = [...rows].reverse().find((attempt) => attempt.senseId === senseId);
        return { ...withLemma(senseId), outcome: latest?.outcome || "", firm: firm.includes(senseId) };
      }),
    };
  });

  const wrongs = new Map<string, number>();
  for (const attempt of mapped) {
    if (attempt.outcome === "again" || attempt.outcome === "unknown") {
      wrongs.set(attempt.senseId, (wrongs.get(attempt.senseId) || 0) + 1);
    }
  }
  const confused = [...wrongs.entries()]
    .map(([senseId, count]) => ({ ...withLemma(senseId), count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const dates = [...new Set(mapped.map((attempt) => attempt.date))].sort();
  const weekStart = addDays(today, -6);
  const weekDates = dates.filter((date) => date >= weekStart && date <= today);
  const states = q("SELECT * FROM review_state WHERE student_id = ?", studentId);
  const improving = states.filter((state) => state.skill === "recall" && state.step >= 2);
  const due = dueSenses(studentId, today);

  return {
    studyDays: dates.length,
    improving: improving.length,
    improvingItems: improving.map((state) => withLemma(state.sense_id)),
    weekDays: weekDates.length,
    weekCorrect: mapped.filter((attempt) => attempt.date >= weekStart && attempt.outcome === "correct" && !attempt.usedHint).length,
    due: due.length,
    dueItems: due.map((item) => ({ senseId: item.senseId, lemma: item.draft.lemma, meaningVi: item.draft.meaningVi, dueOn: item.dueOn, skill: item.skill })),
    retention: {
      ...retention,
      items: retention.items.map((item) => ({ ...item, ...withLemma(item.senseId) })),
    },
    skills,
    confused,
    oral: attempts.filter((attempt) => attempt.source === "oral").length,
  };
}
