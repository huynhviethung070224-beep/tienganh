import { randomUUID } from "node:crypto";
import { buildReviewStep, progressLabel, responseType } from "../shared/activities";
import { finalizeGrade, gradeActivity, spellingDiff, normalizeAnswer } from "../shared/grade";
import { applyReview, parseIntervals } from "../shared/review";
import { zonedDate } from "../shared/time";
import type { Activity, Grade, ReviewKind, ReviewState, Step, WordDraft } from "../shared/types";
import { HttpError, one, q, run, tx, type Row } from "./db";

export function isoNow() {
  return new Date().toISOString();
}

export function todayFor(classroom: Row) {
  return zonedDate(classroom.timezone || "Asia/Ho_Chi_Minh");
}

export function voiceOf(classroom: Row) {
  return {
    tutorSelf: classroom.tutor_self ?? "",
    studentSelf: classroom.student_self ?? "",
    tutorCallsStudent: classroom.tutor_calls_student ?? "",
    studentCallsTutor: classroom.student_calls_tutor ?? "",
  };
}

export function draftOf(row: Row): WordDraft {
  return {
    id: row.item_id || row.id,
    senseId: row.sense_id || row.id,
    lemma: row.lemma,
    pos: row.pos || "",
    meaningVi: row.meaning_vi || "",
    exampleEn: row.example_en || "",
    exampleVi: row.example_vi || "",
    collocation: row.collocation || "",
    note: row.note || "",
    pronunciation: row.pronunciation || "",
    variants: JSON.parse(row.variants_json || "[]"),
    pastForm: row.past_form || "",
  };
}

export function readSteps(raw: string | null | undefined): Step[] {
  if (!raw) return [];
  return JSON.parse(raw) as Step[];
}

export function notify(input: {
  userId: string;
  classroomId: string;
  type: string;
  title: string;
  body?: string;
  href?: string;
  threadId?: string | null;
  lessonId?: string | null;
  dedupe?: string | null;
}) {
  if (input.dedupe) {
    const existing = one(
      "SELECT id FROM notifications WHERE user_id = ? AND dedupe_key = ?",
      input.userId,
      input.dedupe,
    );
    if (existing) return existing.id as string;
  }
  const id = randomUUID();
  run(
    `INSERT INTO notifications
      (id, user_id, classroom_id, type, title, body, href, thread_id, lesson_id, dedupe_key, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    input.userId,
    input.classroomId,
    input.type,
    input.title,
    input.body ?? "",
    input.href ?? "",
    input.threadId ?? null,
    input.lessonId ?? null,
    input.dedupe ?? null,
    isoNow(),
  );
  return id;
}

export function releaseDueLessons(classroomId: string, today: string) {
  const due = q(
    "SELECT id, title FROM lessons WHERE classroom_id = ? AND status = 'scheduled' AND available_on <= ?",
    classroomId,
    today,
  );
  if (!due.length) return;
  const student = one("SELECT user_id FROM memberships WHERE classroom_id = ? AND role = 'student'", classroomId);
  for (const lesson of due) {
    run("UPDATE lessons SET status = 'assigned', updated_at = ? WHERE id = ?", isoNow(), lesson.id);
    if (student) {
      notify({
        userId: student.user_id,
        classroomId,
        type: "lesson_new",
        title: "Bài mới",
        body: lesson.title,
        href: "/hoc",
        lessonId: lesson.id,
        dedupe: `lesson:${lesson.id}`,
      });
    }
  }
}

function reviewRow(studentId: string, senseId: string, skill: string): ReviewState | null {
  const row = one(
    "SELECT * FROM review_state WHERE student_id = ? AND sense_id = ? AND skill = ?",
    studentId,
    senseId,
    skill,
  );
  if (!row) return null;
  return {
    step: row.step,
    dueOn: row.due_on,
    lastPromotedOn: row.last_promoted_on,
    lastContactOn: row.last_contact_on,
    independentAttempts: row.independent_attempts,
  };
}

export function saveReview(studentId: string, senseId: string, skill: string, state: ReviewState) {
  run(
    `INSERT INTO review_state
      (student_id, sense_id, skill, step, due_on, last_promoted_on, last_contact_on, independent_attempts)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(student_id, sense_id, skill) DO UPDATE SET
      step = excluded.step,
      due_on = excluded.due_on,
      last_promoted_on = excluded.last_promoted_on,
      last_contact_on = excluded.last_contact_on,
      independent_attempts = excluded.independent_attempts`,
    studentId,
    senseId,
    skill,
    state.step,
    state.dueOn,
    state.lastPromotedOn,
    state.lastContactOn,
    state.independentAttempts,
  );
}

export function touchSkill(
  studentId: string,
  senseId: string,
  skill: string,
  date: string,
  kind: ReviewKind,
  intervals: number[],
) {
  if (!senseId) return null;
  const next = applyReview(reviewRow(studentId, senseId, skill), { date, kind }, intervals);
  saveReview(studentId, senseId, skill, next);
  return next;
}

const skillRank: Record<string, number> = { recall: 0, use: 1, listen: 2, recognize: 3 };

export function dueSenses(studentId: string, today: string) {
  const rows = q(
    `SELECT r.*, s.lemma, s.pos, s.meaning_vi, s.example_en, s.example_vi, s.collocation, s.note,
            s.pronunciation, s.variants_json, s.past_form, s.id AS sense_row
     FROM review_state r
     JOIN senses s ON s.id = r.sense_id
     WHERE r.student_id = ? AND r.due_on <= ?`,
    studentId,
    today,
  );
  const wrongs = q(
    `SELECT sense_id, count(*) AS n FROM attempts
     WHERE student_id = ? AND outcome IN ('again', 'unknown') AND excluded = 0
     GROUP BY sense_id`,
    studentId,
  );
  const wrongCount = new Map(wrongs.map((row) => [row.sense_id, row.n as number]));
  const bySense = new Map<string, Row[]>();
  for (const row of rows) {
    const list = bySense.get(row.sense_id) ?? [];
    list.push(row);
    bySense.set(row.sense_id, list);
  }
  return [...bySense.entries()]
    .map(([senseId, skills]) => {
      const ranked = [...skills].sort((a, b) => {
        if (a.step !== b.step) return a.step - b.step;
        return (skillRank[a.skill] ?? 9) - (skillRank[b.skill] ?? 9);
      });
      const chosen = ranked[0];
      return {
        senseId,
        skill: chosen.skill as string,
        dueOn: chosen.due_on as string,
        step: chosen.step as number,
        wrongs: wrongCount.get(senseId) ?? 0,
        draft: draftOf({ ...chosen, id: senseId, sense_id: senseId }),
      };
    })
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn) || b.wrongs - a.wrongs || a.draft.lemma.localeCompare(b.draft.lemma));
}

export function reviewStepsFor(studentId: string, today: string, timezone: string, skip: Set<string>, cap: number): Step[] {
  const attemptedToday = new Set(
    q("SELECT sense_id, created_at FROM attempts WHERE student_id = ? AND excluded = 0", studentId)
      .filter((row) => row.sense_id && zonedDate(timezone, new Date(row.created_at)) === today)
      .map((row) => row.sense_id as string),
  );
  return dueSenses(studentId, today)
    .filter((item) => item.senseId && !skip.has(item.senseId) && !attemptedToday.has(item.senseId))
    .slice(0, cap)
    .map((item) => {
      const step = buildReviewStep(item.draft, item.skill as Step["activity"]["skill"]);
      step.senseId = item.senseId;
      step.activity.required = false;
      step.activity.bucket = "review";
      return step;
    });
}

function hideSolutions(activity: Activity, hidden: boolean): Activity {
  if (!hidden) return activity;
  return {
    ...activity,
    answers: undefined,
    solution: undefined,
    confusable: undefined,
    mustInclude: undefined,
    forbid: undefined,
  };
}

export function presentAttempt(attempt: Row | null, activity: Activity, hidden: boolean) {
  if (!attempt) return null;
  if (hidden) return { id: attempt.id, answer: attempt.answer, saved: true };
  const spelling =
    attempt.error_type === "spelling" && activity.answers?.[0]
      ? spellingDiff(normalizeAnswer(activity.answers[0]), normalizeAnswer(attempt.answer || ""))
      : null;
  return {
    id: attempt.id,
    answer: attempt.answer,
    outcome: attempt.outcome,
    errorType: attempt.error_type || null,
    wordUse: attempt.word_use || null,
    feedback: attempt.feedback,
    reveal: attempt.revealed ? activity.solution || activity.answers?.[0] || null : null,
    spelling,
    usedHint: Boolean(attempt.used_hint),
    createdAt: attempt.created_at,
  };
}

export function presentSession(session: Row, lesson: Row) {
  const steps = readSteps(session.activities_json);
  const hidden = lesson.mode === "trial" && lesson.status !== "submitted" && lesson.status !== "reviewed";
  const attempts = q(
    "SELECT * FROM attempts WHERE session_id = ? AND excluded = 0 ORDER BY created_at ASC",
    session.id,
  );
  const latest = new Map<string, Row>();
  for (const attempt of attempts) latest.set(attempt.activity_id, attempt);
  const requiredLeft = steps
    .filter((step) => step.activity.required && !latest.has(step.activity.id))
    .map((step) => ({ id: step.activity.id, label: step.activity.lemma || step.activity.prompt }));
  const cursor = Math.min(session.cursor_index, steps.length);
  return {
    session: { id: session.id, lessonId: session.lesson_id, cursor, status: session.status },
    lesson: {
      id: lesson.id,
      title: lesson.title,
      message: lesson.message,
      kind: lesson.kind,
      mode: lesson.mode,
      status: lesson.status,
      passage: lesson.passage,
      contentSource: lesson.content_source,
      goal: lesson.goal,
      unitName: lesson.unit_name,
    },
    steps: steps.map((step, index) => ({
      index,
      lessonItemId: step.lessonItemId,
      senseId: step.senseId,
      activity: hideSolutions(step.activity, hidden),
      attempt: presentAttempt(latest.get(step.activity.id) ?? null, step.activity, hidden),
    })),
    total: steps.length,
    wordLabel: cursor >= steps.length ? "Hết phần câu hỏi" : progressLabel(steps, cursor),
    requiredLeft,
    hidden,
  };
}

export function gradeFor(activity: Activity, input: {
  answer: string;
  usedHint: boolean;
  unknown: boolean;
  speechUnavailable: boolean;
  previouslyRevealed: boolean;
}): Grade {
  const base = gradeActivity(input.unknown ? "" : input.answer, activity);
  if (!base.reveal && activity.solution) base.reveal = activity.solution;
  return finalizeGrade(base, {
    usedHint: input.usedHint,
    unknown: input.unknown,
    previouslyRevealed: input.previouslyRevealed,
    speechUnavailable: input.speechUnavailable,
  });
}

export function submitAttempt(input: {
  studentId: string;
  sessionId: string;
  activityId: string;
  answer: string;
  usedHint: boolean;
  unknown: boolean;
  speechUnavailable: boolean;
  idempotencyKey: string;
  intervals: number[];
  today: string;
  countsDefault: boolean;
}) {
  if (!input.idempotencyKey) throw new HttpError(400, "Thiếu mã lần gửi.");
  return tx(() => {
    const existing = one(
      "SELECT * FROM attempts WHERE student_id = ? AND idempotency_key = ?",
      input.studentId,
      input.idempotencyKey,
    );
    const session = one("SELECT * FROM sessions WHERE id = ? AND student_id = ?", input.sessionId, input.studentId);
    if (!session || session.status !== "active") throw new HttpError(404, "Không thấy phiên học đang mở.");
    const lesson = one("SELECT * FROM lessons WHERE id = ?", session.lesson_id);
    if (!lesson) throw new HttpError(404, "Không thấy bài học.");
    const steps = readSteps(session.activities_json);
    const index = steps.findIndex((step) => step.activity.id === input.activityId);
    const step = steps[index];
    if (!step) throw new HttpError(400, "Không thấy câu này trong phiên.");
    const blank = !input.unknown && !input.speechUnavailable && step.activity.type !== "meet" && !input.answer.trim();
    if (blank && !existing) throw new HttpError(400, "Em nhập câu trả lời rồi bấm Kiểm tra.");
    if (existing) {
      return { duplicate: true, grade: storedGrade(existing), review: reviewRow(input.studentId, step.senseId, step.activity.skill), session, lesson, step };
    }

    const prior = q(
      "SELECT * FROM attempts WHERE session_id = ? AND activity_id = ? AND student_id = ?",
      session.id,
      step.activity.id,
      input.studentId,
    );
    const previouslyRevealed = prior.some((attempt) => attempt.revealed === 1);
    const trial = lesson.mode === "trial";
    const grade = gradeFor(step.activity, {
      answer: input.answer,
      usedHint: trial ? false : input.usedHint,
      unknown: input.unknown,
      speechUnavailable: input.speechUnavailable && step.activity.type === "listen_choose",
      previouslyRevealed,
    });
    const counts = input.countsDefault && lesson.kind !== "survey" && lesson.mode !== "trial";
    const source = lesson.kind === "survey" ? "survey" : lesson.kind === "exam" ? "exam" : lesson.kind === "quick" ? "quick" : "study";
    const attemptId = randomUUID();
    run(
      `INSERT INTO attempts (
        id, session_id, lesson_id, lesson_item_id, activity_id, student_id, sense_id, skill, response_type,
        prompt_snapshot, answer, used_hint, saw_solution, outcome, error_type, word_use, feedback, revealed,
        source, counts_toward_review, schedule_applied, idempotency_key, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      attemptId,
      session.id,
      lesson.id,
      step.lessonItemId,
      step.activity.id,
      input.studentId,
      step.senseId || null,
      step.activity.skill,
      responseType(step.activity),
      JSON.stringify(step.activity),
      input.answer,
      input.usedHint ? 1 : 0,
      previouslyRevealed || grade.revealed ? 1 : 0,
      grade.outcome,
      grade.errorType ?? "",
      grade.wordUse ?? "",
      grade.feedback,
      grade.revealed ? 1 : 0,
      source,
      counts ? 1 : 0,
      counts ? 1 : 0,
      input.idempotencyKey,
      isoNow(),
    );
    let review = null;
    if (counts && step.senseId) {
      if (step.activity.type === "meet") {
        touchSkill(input.studentId, step.senseId, "recall", input.today, "introduce", input.intervals);
        review = touchSkill(input.studentId, step.senseId, "recognize", input.today, "introduce", input.intervals);
      } else {
        review = touchSkill(
          input.studentId,
          step.senseId,
          step.activity.skill,
          input.today,
          outcomeKind(grade.outcome),
          input.intervals,
        );
      }
    }
    run(
      "UPDATE sessions SET cursor_index = ?, updated_at = ? WHERE id = ?",
      index,
      isoNow(),
      session.id,
    );
    return { duplicate: false, grade, review, session, lesson, step, attemptId };
  });
}

function storedGrade(row: Row): Grade {
  return {
    outcome: row.outcome,
    errorType: row.error_type || undefined,
    feedback: row.feedback,
    revealed: Boolean(row.revealed),
    wordUse: row.word_use || undefined,
  };
}

function outcomeKind(outcome: string): ReviewKind {
  if (outcome === "correct") return "correct";
  if (outcome === "hinted") return "hinted";
  if (outcome === "unknown") return "unknown";
  if (outcome === "practice") return "practice";
  if (outcome === "pending") return "pending";
  if (outcome === "unchecked") return "unchecked";
  if (outcome === "seen") return "introduce";
  return "again";
}

export function applyPendingSchedule(lessonId: string, studentId: string, today: string, intervals: number[]) {
  const pending = q(
    "SELECT * FROM attempts WHERE lesson_id = ? AND student_id = ? AND schedule_applied = 0 AND excluded = 0",
    lessonId,
    studentId,
  );
  for (const attempt of pending) {
    if (!attempt.sense_id) continue;
    touchSkill(studentId, attempt.sense_id, attempt.skill, today, outcomeKind(attempt.outcome), intervals);
    run("UPDATE attempts SET schedule_applied = 1, counts_toward_review = 1 WHERE id = ?", attempt.id);
  }
}

export function classroomIntervals(classroom: Row) {
  return parseIntervals(classroom.review_intervals);
}

export function studentOf(classroomId: string) {
  return one("SELECT u.* FROM users u JOIN memberships m ON m.user_id = u.id WHERE m.classroom_id = ? AND m.role = 'student'", classroomId);
}

export function tutorOf(classroomId: string) {
  return one("SELECT u.* FROM users u JOIN memberships m ON m.user_id = u.id WHERE m.classroom_id = ? AND m.role = 'tutor'", classroomId);
}
