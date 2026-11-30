import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { buildReviewStep } from "../shared/activities";
import { normalizeAnswer, spellingDiff } from "../shared/grade";
import { messageFromLabel, repliedLine, studentGreeting } from "../shared/phrases";
import { buildSamplePassage } from "../shared/reading";
import { parseWordList } from "../shared/parseWords";
import { estimateMinutes, formatClock, formatStudyDate } from "../shared/time";
import type { Activity, Grade, Step, WordDraft } from "../shared/types";
import { aiConfigured, aiJson } from "./ai";
import { HttpError, one, q, run, tx, type Row } from "./db";
import { editorPayload, publishLesson, saveLesson } from "./editor";
import {
  applyPendingSchedule,
  classroomIntervals,
  dueSenses,
  isoNow,
  notify,
  presentSession,
  readSteps,
  releaseDueLessons,
  reviewStepsFor,
  studentOf,
  submitAttempt,
  todayFor,
  touchSkill,
  voiceOf,
} from "./learning";
import { hashPassword, token, verifyPassword } from "./passwords";
import { buildProgress } from "./progress";
import { searchVocab } from "./vocabBank";

type Vars = { user: Row | null; classroom: Row | null };
const COOKIE = "goc_tu";

function dataDir() {
  return process.env.DATA_DIR || join(process.cwd(), "data");
}

async function readJson(c: { req: { json: () => Promise<any> } }) {
  try {
    return await c.req.json();
  } catch {
    return {};
  }
}

function foldLogin(value: string) {
  return value.normalize("NFC").trim().toLocaleLowerCase("vi-VN");
}

function foldAscii(value: string) {
  return foldLogin(value).normalize("NFD").replace(/\p{M}/gu, "");
}

function findUserByLogin(raw: string) {
  const folded = foldLogin(raw);
  const ascii = foldAscii(raw);
  if (!folded) return undefined;
  return q("SELECT * FROM users").find((user) => {
    const name = foldLogin(String(user.display_name));
    return String(user.email).toLocaleLowerCase("vi-VN") === folded || name === folded || foldAscii(name) === ascii;
  });
}

function requireUser(c: { get: (key: "user") => Row | null }) {
  const user = c.get("user");
  if (!user) throw new HttpError(401, "Bạn cần đăng nhập.");
  return user;
}

function requireRole(c: { get: (key: "user" | "classroom") => Row | null }, role: "tutor" | "student") {
  const user = requireUser(c as { get: (key: "user") => Row | null });
  const classroom = c.get("classroom");
  if (!classroom || user.role !== role) throw new HttpError(403, "Bạn không vào được phần này.");
  return { user, classroom };
}

function publicUser(user: Row, classroom: Row | null) {
  const voice = classroom ? voiceOf(classroom) : null;
  return {
    id: user.id,
    email: user.email,
    displayName: user.display_name,
    role: user.role,
    classroom: classroom
      ? {
          id: classroom.id,
          name: classroom.name,
          timezone: classroom.timezone,
          schoolName: classroom.school_name,
          bookName: classroom.book_name,
          wordsPerSession: classroom.words_per_session,
          sessionMinutes: classroom.session_minutes,
          intervals: classroom.review_intervals,
          surveyEnabled: Boolean(classroom.survey_enabled),
          voice,
          repliedLine: voice ? repliedLine(voice) : "Đã có trả lời",
        }
      : null,
    aiAvailable: aiConfigured(),
  };
}

function login(c: any, userId: string) {
  const value = token();
  const expires = new Date(Date.now() + 30 * 86400000).toISOString();
  run("INSERT INTO auth_sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)", value, userId, isoNow(), expires);
  setCookie(c, COOKIE, value, {
    httpOnly: true,
    sameSite: "Lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
    secure: process.env.VERCEL === "1",
  });
}

function createLesson(input: {
  classroomId: string;
  userId: string;
  title: string;
  message?: string;
  availableOn: string;
  status: string;
  kind: string;
  mode?: string;
  passage?: string;
  source?: string;
  steps?: Step[];
  goal?: string;
  testDate?: string;
  parentId?: string | null;
}) {
  const id = randomUUID();
  const now = isoNow();
  run(
    `INSERT INTO lessons (
      id, classroom_id, title, message, goal, available_on, status, kind, mode, passage, content_source,
      snapshot_json, test_date, parent_lesson_id, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    input.classroomId,
    input.title,
    input.message ?? "",
    input.goal ?? "",
    input.availableOn,
    input.status,
    input.kind,
    input.mode ?? "study",
    input.passage ?? "",
    input.source ?? "manual",
    JSON.stringify(input.steps ?? []),
    input.testDate ?? "",
    input.parentId ?? null,
    input.userId,
    now,
    now,
  );
  return one("SELECT * FROM lessons WHERE id = ?", id)!;
}

function createSession(lessonId: string, studentId: string, steps: Step[]) {
  const id = randomUUID();
  run(
    "INSERT INTO sessions (id, lesson_id, student_id, cursor_index, status, activities_json, updated_at) VALUES (?, ?, ?, 0, 'active', ?, ?)",
    id,
    lessonId,
    studentId,
    JSON.stringify(steps),
    isoNow(),
  );
  return one("SELECT * FROM sessions WHERE id = ?", id)!;
}

function visibleStudentLesson(classroom: Row, lessonId: string) {
  const today = todayFor(classroom);
  const lesson = one("SELECT * FROM lessons WHERE id = ? AND classroom_id = ?", lessonId, classroom.id);
  if (!lesson || lesson.status === "draft" || lesson.available_on > today) {
    throw new HttpError(404, "Không thấy bài này.");
  }
  return lesson;
}

function toneOf(outcome: string) {
  if (outcome === "correct" || outcome === "hinted" || outcome === "practice" || outcome === "seen") return "ok";
  if (outcome === "pending" || outcome === "unchecked" || outcome === "saved") return "wait";
  return "fix";
}

function feedbackView(grade: Grade, activity: Activity, answer: string, hidden: boolean) {
  if (hidden) return { outcome: "saved", feedback: null as null };
  const spelling =
    grade.spelling ||
    (grade.errorType === "spelling" && activity.answers?.[0]
      ? spellingDiff(normalizeAnswer(activity.answers[0]), normalizeAnswer(answer)) ?? undefined
      : undefined);
  return {
    outcome: grade.outcome,
    feedback: {
      tone: toneOf(grade.outcome),
      body: grade.feedback,
      reveal: grade.revealed ? grade.reveal || activity.solution || null : null,
      spelling: spelling ?? null,
      wordUse: grade.wordUse || null,
      errorType: grade.errorType || null,
    },
  };
}

function lessonCounts(lesson: Row) {
  const steps = readSteps(lesson.snapshot_json);
  const newIds = new Set(steps.filter((step) => step.activity.bucket === "new").map((step) => step.senseId || step.activity.lemma));
  return {
    newCount: newIds.size,
    applyCount: steps.filter((step) => step.activity.bucket === "apply").length,
    steps,
  };
}

export function createApp() {
  const app = new Hono<{ Variables: Vars }>();
  app.onError((error, c) => {
    if (error instanceof HttpError) {
      const extra = error.detail && typeof error.detail === "object" ? error.detail : {};
      return c.json({ message: error.message, ...(extra as object) }, error.status as 400);
    }
    console.error(error);
    return c.json({ message: "Có lỗi ở máy chủ. Thử lại." }, 500);
  });

  app.use("/api/*", async (c, next) => {
    c.set("user", null);
    c.set("classroom", null);
    const value = getCookie(c, COOKIE);
    if (value) {
      const session = one("SELECT * FROM auth_sessions WHERE token = ? AND expires_at > ?", value, isoNow());
      const user = session ? one("SELECT * FROM users WHERE id = ?", session.user_id) : undefined;
      if (user) {
        c.set("user", user);
        const membership = one("SELECT * FROM memberships WHERE user_id = ?", user.id);
        const classroom = membership ? one("SELECT * FROM classrooms WHERE id = ?", membership.classroom_id) : undefined;
        if (classroom) {
          c.set("classroom", classroom);
          releaseDueLessons(classroom.id, todayFor(classroom));
        }
      }
    }
    await next();
  });

  app.get("/api/health", (c) => c.json({ ok: true, ai: aiConfigured() }));
  app.get("/api/ai/status", (c) =>
    c.json({
      available: aiConfigured(),
      message: aiConfigured()
        ? "Đã có khóa AI."
        : "Chưa cấu hình khóa AI. Soạn tay, giao bài, học và hỏi đáp vẫn chạy.",
    }),
  );

  app.post("/api/auth/login", async (c) => {
    const body = await readJson(c);
    const user = findUserByLogin(String(body.name || body.email || ""));
    if (!user || !verifyPassword(String(body.password || ""), user.password_hash)) {
      return c.json({ message: "Tên hoặc mật khẩu chưa đúng." }, 401);
    }
    login(c, user.id);
    const membership = one("SELECT * FROM memberships WHERE user_id = ?", user.id);
    const classroom = membership ? one("SELECT * FROM classrooms WHERE id = ?", membership.classroom_id) : null;
    return c.json({ user: publicUser(user, classroom ?? null) });
  });

  app.post("/api/auth/logout", (c) => {
    const value = getCookie(c, COOKIE);
    if (value) run("DELETE FROM auth_sessions WHERE token = ?", value);
    deleteCookie(c, COOKIE, { path: "/" });
    return c.json({ ok: true });
  });

  app.get("/api/auth/me", (c) => {
    const user = c.get("user");
    if (!user) return c.json({ user: null });
    const unread = one("SELECT count(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL", user.id);
    return c.json({ user: publicUser(user, c.get("classroom")), unread: unread?.n ?? 0 });
  });

  app.post("/api/auth/forgot", async (c) => {
    const body = await readJson(c);
    const email = String(body.email || "").trim().toLowerCase();
    const user = one("SELECT * FROM users WHERE lower(email) = ?", email);
    let resetPath: string | undefined;
    if (user) {
      const value = token();
      run(
        "INSERT INTO password_resets (token, user_id, expires_at) VALUES (?, ?, ?)",
        value,
        user.id,
        new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      );
      if (process.env.NODE_ENV !== "production") resetPath = `/dat-lai/${value}`;
    }
    return c.json({
      message: "Nếu email này có trong lớp, bạn sẽ thấy đường đặt lại ở môi trường thử.",
      resetPath,
    });
  });

  app.post("/api/auth/reset", async (c) => {
    const body = await readJson(c);
    const row = one("SELECT * FROM password_resets WHERE token = ?", String(body.token || ""));
    if (!row || row.used_at || row.expires_at < isoNow()) {
      return c.json({ message: "Liên kết đặt lại đã hết hạn hoặc đã dùng." }, 410);
    }
    const password = String(body.password || "");
    if (password.length < 8) return c.json({ message: "Mật khẩu cần ít nhất 8 ký tự." }, 400);
    run("UPDATE users SET password_hash = ? WHERE id = ?", hashPassword(password), row.user_id);
    run("UPDATE password_resets SET used_at = ? WHERE token = ?", isoNow(), row.token);
    login(c, row.user_id);
    const user = one("SELECT * FROM users WHERE id = ?", row.user_id)!;
    const membership = one("SELECT * FROM memberships WHERE user_id = ?", user.id);
    const classroom = membership ? one("SELECT * FROM classrooms WHERE id = ?", membership.classroom_id)! : null;
    return c.json({ user: publicUser(user, classroom) });
  });

  app.get("/api/invites/:token", (c) => {
    const invite = one("SELECT * FROM invites WHERE token = ?", c.req.param("token"));
    if (!invite) return c.json({ message: "Không thấy lời mời." }, 404);
    if (invite.used_at) return c.json({ status: "used", message: "Liên kết này đã được dùng." }, 410);
    if (invite.expires_at < isoNow()) return c.json({ status: "expired", message: "Liên kết đã hết hạn. Nhờ người kèm tạo liên kết mới." }, 410);
    const classroom = one("SELECT name FROM classrooms WHERE id = ?", invite.classroom_id);
    return c.json({ status: "open", classroomName: classroom?.name || "Lớp", message: "Đặt tên và mật khẩu để vào lớp." });
  });

  app.post("/api/invites/:token/accept", async (c) => {
    const invite = one("SELECT * FROM invites WHERE token = ?", c.req.param("token"));
    if (!invite) return c.json({ message: "Không thấy lời mời." }, 404);
    if (invite.used_at) return c.json({ message: "Liên kết này đã được dùng." }, 410);
    if (invite.expires_at < isoNow()) return c.json({ message: "Liên kết đã hết hạn. Nhờ người kèm tạo liên kết mới." }, 410);
    const existingStudent = one("SELECT user_id FROM memberships WHERE classroom_id = ? AND role = 'student'", invite.classroom_id);
    if (existingStudent) return c.json({ message: "Lớp này đã có học sinh." }, 409);
    const body = await readJson(c);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const displayName = String(body.displayName || "Em").trim() || "Em";
    if (!email.includes("@")) return c.json({ message: "Cần một email để đăng nhập lại." }, 400);
    if (password.length < 8) return c.json({ message: "Mật khẩu cần ít nhất 8 ký tự." }, 400);
    if (one("SELECT id FROM users WHERE lower(email) = ?", email)) return c.json({ message: "Email này đã có tài khoản." }, 409);
    const userId = randomUUID();
    tx(() => {
      run(
        "INSERT INTO users (id, email, password_hash, display_name, role, created_at) VALUES (?, ?, ?, ?, 'student', ?)",
        userId,
        email,
        hashPassword(password),
        displayName,
        isoNow(),
      );
      run("INSERT INTO memberships (classroom_id, user_id, role) VALUES (?, ?, 'student')", invite.classroom_id, userId);
      run("UPDATE invites SET used_at = ?, used_by = ? WHERE token = ?", isoNow(), userId, invite.token);
    });
    login(c, userId);
    const user = one("SELECT * FROM users WHERE id = ?", userId)!;
    const classroom = one("SELECT * FROM classrooms WHERE id = ?", invite.classroom_id)!;
    return c.json({ user: publicUser(user, classroom) });
  });

  app.patch("/api/me", async (c) => {
    const user = requireUser(c);
    const body = await readJson(c);
    const displayName = String(body.displayName || user.display_name).trim();
    if (!displayName) throw new HttpError(400, "Tên hiển thị không được để trống.");
    run("UPDATE users SET display_name = ? WHERE id = ?", displayName, user.id);
    return c.json({ user: publicUser(one("SELECT * FROM users WHERE id = ?", user.id)!, c.get("classroom")) });
  });

  app.patch("/api/classroom", async (c) => {
    const { classroom } = requireRole(c, "tutor");
    const body = await readJson(c);
    run(
      `UPDATE classrooms SET
        name = ?, school_name = ?, book_name = ?, words_per_session = ?, session_minutes = ?, review_intervals = ?,
        tutor_self = ?, student_self = ?, tutor_calls_student = ?, student_calls_tutor = ?, survey_enabled = ?
       WHERE id = ?`,
      String(body.name ?? classroom.name),
      String(body.schoolName ?? classroom.school_name),
      String(body.bookName ?? classroom.book_name),
      Math.max(1, Math.min(12, Number(body.wordsPerSession ?? classroom.words_per_session) || 4)),
      Math.max(5, Math.min(30, Number(body.sessionMinutes ?? classroom.session_minutes) || 12)),
      String(body.intervals ?? classroom.review_intervals),
      String(body.tutorSelf ?? classroom.tutor_self),
      String(body.studentSelf ?? classroom.student_self),
      String(body.tutorCallsStudent ?? classroom.tutor_calls_student),
      String(body.studentCallsTutor ?? classroom.student_calls_tutor),
      body.surveyEnabled === undefined ? classroom.survey_enabled : body.surveyEnabled ? 1 : 0,
      classroom.id,
    );
    return c.json({ classroom: one("SELECT * FROM classrooms WHERE id = ?", classroom.id) });
  });

  app.get("/api/notifications", (c) => {
    const user = requireUser(c);
    const rows = q(
      "SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 40",
      user.id,
    );
    return c.json({
      notifications: rows.map((row) => ({
        id: row.id,
        type: row.type,
        title: row.title,
        body: row.body,
        href: row.href,
        threadId: row.thread_id,
        lessonId: row.lesson_id,
        read: Boolean(row.read_at),
        createdAt: row.created_at,
      })),
    });
  });

  app.post("/api/notifications/:id/read", (c) => {
    const user = requireUser(c);
    run("UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ? AND read_at IS NULL", isoNow(), c.req.param("id"), user.id);
    return c.json({ ok: true });
  });

  app.get("/api/threads", (c) => {
    const user = requireUser(c);
    const classroom = c.get("classroom");
    if (!classroom) throw new HttpError(403, "Bạn không vào được phần này.");
    const rows =
      user.role === "tutor"
        ? q("SELECT * FROM threads WHERE classroom_id = ? ORDER BY updated_at DESC", classroom.id)
        : q("SELECT * FROM threads WHERE classroom_id = ? AND student_id = ? ORDER BY updated_at DESC", classroom.id, user.id);
    return c.json({
      threads: rows.map((thread) => ({
        ...threadSummary(thread),
        lastMessage: one("SELECT body, created_at, sender_id FROM messages WHERE thread_id = ? ORDER BY created_at DESC LIMIT 1", thread.id) || null,
      })),
    });
  });

  app.get("/api/threads/:id", (c) => {
    const user = requireUser(c);
    const thread = loadThread(c.get("classroom"), user, c.req.param("id"));
    run("UPDATE notifications SET read_at = ? WHERE user_id = ? AND thread_id = ? AND read_at IS NULL", isoNow(), user.id, thread.id);
    const messages = q(
      `SELECT m.*, u.display_name, u.role FROM messages m JOIN users u ON u.id = m.sender_id
       WHERE m.thread_id = ? ORDER BY m.created_at`,
      thread.id,
    );
    return c.json({ thread: threadSummary(thread), messages, voice: voiceOf(c.get("classroom")!) });
  });

  app.post("/api/threads", async (c) => {
    const { user, classroom } = requireRole(c, "student");
    const body = await readJson(c);
    const key = String(body.idempotencyKey || "");
    if (!key) throw new HttpError(400, "Thiếu mã lần gửi.");
    const existing = one(
      `SELECT t.* FROM threads t JOIN messages m ON m.thread_id = t.id
       WHERE m.sender_id = ? AND m.idempotency_key = ?`,
      user.id,
      key,
    );
    if (existing) return c.json({ thread: threadSummary(existing), duplicate: true });
    const lesson = body.lessonId ? visibleStudentLesson(classroom, String(body.lessonId)) : null;
    const context = {
      lemma: String(body.lemma || ""),
      meaningVi: String(body.meaningVi || ""),
      prompt: String(body.prompt || ""),
      answer: String(body.answer || ""),
      lessonTitle: lesson?.title || "",
    };
    const threadId = randomUUID();
    const tutor = one("SELECT user_id FROM memberships WHERE classroom_id = ? AND role = 'tutor'", classroom.id);
    tx(() => {
      run(
        `INSERT INTO threads (
          id, classroom_id, lesson_id, sense_id, student_id, status, reason, context_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'open', ?, ?, ?, ?)`,
        threadId,
        classroom.id,
        lesson?.id ?? null,
        body.senseId || null,
        user.id,
        String(body.reason || "free"),
        JSON.stringify(context),
        isoNow(),
        isoNow(),
      );
      run(
        "INSERT INTO messages (id, thread_id, sender_id, body, kind, idempotency_key, created_at) VALUES (?, ?, ?, ?, 'text', ?, ?)",
        randomUUID(),
        threadId,
        user.id,
        String(body.body || "Em muốn hỏi về câu này."),
        key,
        isoNow(),
      );
    });
    if (tutor) {
      notify({
        userId: tutor.user_id,
        classroomId: classroom.id,
        type: "question_new",
        title: "Câu hỏi mới",
        body: context.lemma ? `Em hỏi về ${context.lemma}.` : "Em đang cần giúp.",
        href: `/kem/cau-hoi/${threadId}`,
        threadId,
        lessonId: lesson?.id ?? null,
        dedupe: `thread:${threadId}`,
      });
    }
    return c.json({ thread: threadSummary(one("SELECT * FROM threads WHERE id = ?", threadId)!), duplicate: false });
  });

  app.post("/api/threads/:id/messages", async (c) => {
    const user = requireUser(c);
    const classroom = c.get("classroom");
    if (!classroom) throw new HttpError(403, "Bạn không vào được phần này.");
    const thread = loadThread(classroom, user, c.req.param("id"));
    const body = await readJson(c);
    const key = String(body.idempotencyKey || "");
    if (!key) throw new HttpError(400, "Thiếu mã lần gửi.");
    const duplicate = one("SELECT * FROM messages WHERE sender_id = ? AND idempotency_key = ?", user.id, key);
    if (duplicate) return c.json({ duplicate: true, message: duplicate });
    const kind = String(body.kind || "text");
    const text = String(body.body || "").trim();
    if (!text && kind !== "understood" && kind !== "mark_ok") throw new HttpError(400, "Nội dung đang trống.");
    const tutor = one("SELECT user_id FROM memberships WHERE classroom_id = ? AND role = 'tutor'", classroom.id);
    const studentId = thread.student_id as string;
    tx(() => {
      run(
        "INSERT INTO messages (id, thread_id, sender_id, body, kind, idempotency_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        randomUUID(),
        thread.id,
        user.id,
        text || (kind === "understood" ? "Em đã hiểu." : "Đã dùng đúng sau góp ý."),
        kind,
        key,
        isoNow(),
      );
      let status = thread.status as string;
      if (kind === "understood" || kind === "mark_ok") status = "resolved";
      else if (kind === "retry") status = "retry";
      else if (kind === "correct") status = "corrected";
      else if (user.role === "tutor") status = "answered";
      else status = "open";
      run("UPDATE threads SET status = ?, updated_at = ? WHERE id = ?", status, isoNow(), thread.id);
      if (kind === "mark_ok") {
        const context = JSON.parse(thread.context_json || "{}");
        const attemptId = randomUUID();
        run(
          `INSERT INTO attempts (
            id, lesson_id, activity_id, student_id, sense_id, skill, response_type, prompt_snapshot, answer,
            used_hint, outcome, feedback, source, counts_toward_review, schedule_applied, idempotency_key, created_at
          ) VALUES (?, ?, ?, ?, ?, 'use', 'sentence', ?, ?, 1, 'hinted', ?, 'tutor', 1, 1, ?, ?)`,
          attemptId,
          thread.lesson_id,
          `tutor-${thread.id}`,
          studentId,
          thread.sense_id,
          thread.context_json,
          String(context.revision || context.answer || text),
          "Đã dùng đúng sau góp ý.",
          `oral-or-tutor-${key}`,
          isoNow(),
        );
        if (thread.sense_id) {
          touchSkill(studentId, thread.sense_id, "use", todayFor(classroom), "hinted", classroomIntervals(classroom));
        }
      }
      if (kind === "correct" && body.activityId) {
        run("UPDATE attempts SET excluded = 1 WHERE lesson_id = ? AND activity_id = ?", thread.lesson_id, String(body.activityId));
        const lesson = one("SELECT * FROM lessons WHERE id = ?", thread.lesson_id);
        if (lesson) {
          const steps = readSteps(lesson.snapshot_json).map((step) =>
            step.activity.id === body.activityId ? { ...step, activity: { ...step.activity, excluded: true, required: false } } : step,
          );
          run("UPDATE lessons SET snapshot_json = ?, review_note = ? WHERE id = ?", JSON.stringify(steps), text, lesson.id);
        }
      }
    });
    const voice = voiceOf(classroom);
    if (user.role === "tutor") {
      const type = kind === "retry" ? "retry" : kind === "correct" ? "corrected" : "answered";
      const title = kind === "retry" ? "Cần thử lại" : kind === "correct" ? "Đính chính câu hỏi" : "Đã trả lời";
      notify({
        userId: studentId,
        classroomId: classroom.id,
        type,
        title,
        body: kind === "retry" ? text : repliedLine(voice),
        href: `/hoc/trao-doi/${thread.id}`,
        threadId: thread.id,
        lessonId: thread.lesson_id,
        dedupe: `message:${key}`,
      });
    } else if (tutor) {
      notify({
        userId: tutor.user_id,
        classroomId: classroom.id,
        type: kind === "revised" ? "revision" : "question_new",
        title: kind === "revised" ? "Bản sửa mới" : kind === "understood" ? "Em đã hiểu" : "Câu hỏi mới",
        body: text,
        href: `/kem/cau-hoi/${thread.id}`,
        threadId: thread.id,
        lessonId: thread.lesson_id,
        dedupe: `message:${key}`,
      });
    }
    return c.json({ ok: true, thread: threadSummary(one("SELECT * FROM threads WHERE id = ?", thread.id)!) });
  });

  registerStudent(app);
  registerTutor(app);
  return app;
}

function threadSummary(thread: Row) {
  const context = JSON.parse(thread.context_json || "{}");
  return {
    id: thread.id,
    lessonId: thread.lesson_id,
    senseId: thread.sense_id,
    status: thread.status,
    reason: thread.reason,
    context,
    createdAt: thread.created_at,
    updatedAt: thread.updated_at,
  };
}

function loadThread(classroom: Row | null, user: Row, id: string) {
  if (!classroom) throw new HttpError(403, "Bạn không vào được phần này.");
  const thread = one("SELECT * FROM threads WHERE id = ? AND classroom_id = ?", id, classroom.id);
  if (!thread) throw new HttpError(404, "Không thấy cuộc trao đổi.");
  if (user.role === "student" && thread.student_id !== user.id) throw new HttpError(404, "Không thấy cuộc trao đổi.");
  return thread;
}

function registerStudent(app: Hono<{ Variables: Vars }>) {
  app.get("/api/student/today", (c) => {
    const { user, classroom } = requireRole(c, "student");
    const today = todayFor(classroom);
    const due = dueSenses(user.id, today);
    const lesson = one(
      `SELECT * FROM lessons
       WHERE classroom_id = ? AND kind = 'lesson' AND status IN ('assigned', 'in_progress') AND available_on <= ?
       ORDER BY CASE status WHEN 'in_progress' THEN 0 ELSE 1 END, available_on DESC LIMIT 1`,
      classroom.id,
      today,
    );
    const session = lesson
      ? one("SELECT * FROM sessions WHERE lesson_id = ? AND student_id = ? AND status = 'active'", lesson.id, user.id)
      : undefined;
    const counts = lesson ? lessonCounts(lesson) : { newCount: 0, applyCount: 0, steps: [] };
    const minutes = estimateMinutes(counts.newCount, due.length, counts.applyCount);
    let primaryLabel = due.length ? `Ôn ${due.length} từ` : "Xem từ đã học";
    if (lesson && session) primaryLabel = session.cursor_index > 0 ? `Học tiếp từ câu ${session.cursor_index + 1}` : "Học tiếp";
    else if (lesson) primaryLabel = "Bắt đầu học";
    const unread = q("SELECT * FROM notifications WHERE user_id = ? AND read_at IS NULL ORDER BY created_at DESC", user.id);
    const progress = buildProgress(user.id, classroom);
    const surveyDone = one("SELECT id FROM lessons WHERE classroom_id = ? AND kind = 'survey' AND status = 'submitted'", classroom.id);
    return c.json({
      date: today,
      dateLabel: formatStudyDate(today),
      greeting: studentGreeting(voiceOf(classroom)),
      messageFrom: messageFromLabel(voiceOf(classroom)),
      lesson: lesson
        ? {
            id: lesson.id,
            title: lesson.title,
            message: lesson.message,
            status: lesson.status,
            newCount: counts.newCount,
            reviewCount: due.length,
            applyCount: counts.applyCount,
            minutes,
            sessionId: session?.id || null,
            primaryLabel,
          }
        : null,
      dueCount: due.length,
      duePreview: due.slice(0, 6).map((item) => ({ senseId: item.senseId, lemma: item.draft.lemma, meaningVi: item.draft.meaningVi })),
      primaryLabel,
      quickLabel: due.length ? "Ôn nhanh" : null,
      emptyCopy: lesson ? null : due.length ? `Hôm nay chưa có bài mới. Còn ${due.length} từ cần ôn lại.` : "Hôm nay chưa có bài mới.",
      unread: unread.map((row) => ({ id: row.id, type: row.type, title: row.title, body: row.body, href: row.href })),
      week: { studyDays: progress.weekDays, correct: progress.weekCorrect, due: due.length },
      surveyAvailable: Boolean(classroom.survey_enabled) && !surveyDone,
    });
  });

  app.get("/api/student/lessons/:id", (c) => {
    const { user, classroom } = requireRole(c, "student");
    const lesson = visibleStudentLesson(classroom, c.req.param("id"));
    const attempts = q(
      "SELECT * FROM attempts WHERE lesson_id = ? AND student_id = ? ORDER BY created_at",
      lesson.id,
      user.id,
    );
    return c.json({
      lesson: {
        id: lesson.id,
        title: lesson.title,
        message: lesson.message,
        status: lesson.status,
        kind: lesson.kind,
        availableOn: lesson.available_on,
        reviewNote: lesson.review_note,
        passage: lesson.status === "submitted" || lesson.kind === "reading" ? lesson.passage : lesson.passage,
      },
      counts: lessonCounts(lesson),
      attempts: attempts.map((attempt) => ({
        id: attempt.id,
        answer: attempt.answer,
        outcome: attempt.outcome,
        feedback: attempt.feedback,
        lemma: one("SELECT lemma FROM senses WHERE id = ?", attempt.sense_id)?.lemma || "",
        createdAt: attempt.created_at,
      })),
    });
  });

  app.post("/api/student/lessons/:id/start", (c) => {
    const { user, classroom } = requireRole(c, "student");
    const lesson = visibleStudentLesson(classroom, c.req.param("id"));
    if (!["assigned", "in_progress"].includes(lesson.status)) throw new HttpError(400, "Bài này không còn mở để học.");
    const existing = one("SELECT * FROM sessions WHERE lesson_id = ? AND student_id = ? AND status = 'active'", lesson.id, user.id);
    if (existing) return c.json(presentSession(existing, lesson));
    const snapshot = readSteps(lesson.snapshot_json).filter((step) => !step.activity.excluded);
    const reviews =
      lesson.kind === "lesson"
        ? reviewStepsFor(user.id, todayFor(classroom), classroom.timezone, new Set(snapshot.map((step) => step.senseId)), 6)
        : [];
    const session = createSession(lesson.id, user.id, [...reviews, ...snapshot]);
    if (lesson.status === "assigned") run("UPDATE lessons SET status = 'in_progress', updated_at = ? WHERE id = ?", isoNow(), lesson.id);
    return c.json(presentSession(session, one("SELECT * FROM lessons WHERE id = ?", lesson.id)!));
  });

  app.get("/api/student/sessions/:id", (c) => {
    const { user, classroom } = requireRole(c, "student");
    const session = one("SELECT * FROM sessions WHERE id = ? AND student_id = ?", c.req.param("id"), user.id);
    if (!session) throw new HttpError(404, "Không thấy phiên học.");
    const lesson = visibleStudentLesson(classroom, session.lesson_id);
    return c.json(presentSession(session, lesson));
  });

  app.post("/api/student/sessions/:id/attempts", async (c) => {
    const { user, classroom } = requireRole(c, "student");
    const body = await readJson(c);
    const result = submitAttempt({
      studentId: user.id,
      sessionId: c.req.param("id"),
      activityId: String(body.activityId || ""),
      answer: String(body.answer || ""),
      usedHint: Boolean(body.usedHint),
      unknown: Boolean(body.unknown),
      speechUnavailable: Boolean(body.speechUnavailable),
      idempotencyKey: String(body.idempotencyKey || ""),
      intervals: classroomIntervals(classroom),
      today: todayFor(classroom),
      countsDefault: true,
    });
    const hidden = result.lesson.mode === "trial" && !["submitted", "reviewed"].includes(result.lesson.status);
    const view = feedbackView(result.grade, result.step.activity, String(body.answer || ""), hidden);
    return c.json({
      duplicate: result.duplicate,
      ...view,
      review: result.review ? { step: result.review.step, dueOn: result.review.dueOn, skill: result.step.activity.skill } : null,
    });
  });

  app.post("/api/student/sessions/:id/cursor", async (c) => {
    const { user } = requireRole(c, "student");
    const session = one("SELECT * FROM sessions WHERE id = ? AND student_id = ? AND status = 'active'", c.req.param("id"), user.id);
    if (!session) throw new HttpError(404, "Không thấy phiên học.");
    const body = await readJson(c);
    const steps = readSteps(session.activities_json);
    const cursor = Math.max(0, Math.min(steps.length, Number(body.cursor) || 0));
    run("UPDATE sessions SET cursor_index = ?, updated_at = ? WHERE id = ?", cursor, isoNow(), session.id);
    return c.json({ cursor });
  });

  app.post("/api/student/lessons/:id/submit", async (c) => {
    const { user, classroom } = requireRole(c, "student");
    const body = await readJson(c);
    const key = String(body.idempotencyKey || "");
    if (!key) throw new HttpError(400, "Thiếu mã lần gửi.");
    const lesson = visibleStudentLesson(classroom, c.req.param("id"));
    if (["submitted", "reviewed"].includes(lesson.status)) {
      return c.json({ duplicate: true, lessonId: lesson.id, message: "Bài đã nộp." });
    }
    const session = one("SELECT * FROM sessions WHERE lesson_id = ? AND student_id = ? AND status = 'active'", lesson.id, user.id);
    if (!session) throw new HttpError(400, "Em chưa bắt đầu bài này.");
    const steps = readSteps(session.activities_json);
    const attempts = q("SELECT * FROM attempts WHERE session_id = ? AND excluded = 0", session.id);
    const handled = new Set(attempts.map((attempt) => attempt.activity_id));
    const missing = steps.filter((step) => step.activity.required && !step.activity.excluded && !handled.has(step.activity.id));
    if (missing.length) {
      throw new HttpError(400, "Còn mục bắt buộc chưa làm.", {
        missing: missing.map((step) => step.activity.lemma || step.activity.prompt),
      });
    }
    const existing = one("SELECT id FROM attempts WHERE student_id = ? AND idempotency_key = ?", user.id, key);
    if (existing || lesson.status === "submitted") return c.json({ duplicate: true, lessonId: lesson.id });
    tx(() => {
      run(
        "INSERT INTO attempts (id, lesson_id, activity_id, student_id, sense_id, skill, response_type, prompt_snapshot, outcome, source, counts_toward_review, schedule_applied, idempotency_key, created_at) VALUES (?, ?, 'submit', ?, '', 'use', 'seen', '{}', 'seen', 'study', 0, 1, ?, ?)",
        randomUUID(),
        lesson.id,
        user.id,
        key,
        isoNow(),
      );
      if (lesson.mode === "trial") applyPendingSchedule(lesson.id, user.id, todayFor(classroom), classroomIntervals(classroom));
      run("UPDATE sessions SET status = 'submitted', updated_at = ? WHERE id = ?", isoNow(), session.id);
      run("UPDATE lessons SET status = 'submitted', submitted_at = ?, updated_at = ? WHERE id = ?", isoNow(), isoNow(), lesson.id);
    });
    const tutor = one("SELECT user_id FROM memberships WHERE classroom_id = ? AND role = 'tutor'", classroom.id);
    if (tutor) {
      notify({
        userId: tutor.user_id,
        classroomId: classroom.id,
        type: "submitted",
        title: "Bài đã nộp",
        body: lesson.title,
        href: `/kem/bai/${lesson.id}`,
        lessonId: lesson.id,
        dedupe: `submitted:${lesson.id}`,
      });
    }
    const graded = attempts.filter((attempt) => attempt.outcome !== "seen");
    const correct = graded.filter((attempt) => attempt.outcome === "correct" && !attempt.used_hint);
    const again = [...new Set(graded.filter((attempt) => attempt.outcome === "again" || attempt.outcome === "unknown").map((attempt) => attempt.sense_id))];
    const use = correct.find((attempt) => attempt.skill === "use");
    const sense = use ? one("SELECT lemma, collocation FROM senses WHERE id = ?", use.sense_id) : null;
    const openThreads = one("SELECT count(*) AS n FROM threads WHERE lesson_id = ? AND status NOT IN ('resolved')", lesson.id);
    let summary = `Em đã gặp ${new Set(attempts.map((attempt) => attempt.sense_id).filter(Boolean)).size} từ, tự trả lời đúng ${correct.length} lượt.`;
    if (lesson.kind === "survey") {
      const choices = graded.filter((attempt) => attempt.response_type === "choice");
      const typed = graded.filter((attempt) => attempt.response_type === "typed");
      const choiceOk = choices.filter((attempt) => attempt.outcome === "correct").length;
      const typedOk = typed.filter((attempt) => attempt.outcome === "correct" && !attempt.used_hint).length;
      summary = `Em nhận ra nghĩa ${choiceOk}/${choices.length || 0} từ và tự viết được ${typedOk}/${typed.length || 0} từ đã thử.`;
    }
    return c.json({
      duplicate: false,
      lessonId: lesson.id,
      summary,
      praise: sense ? `Hôm nay em đã tự dùng đúng ${sense.collocation || sense.lemma}.` : null,
      againCount: again.length,
      pendingThreads: openThreads?.n ?? 0,
      correct: correct.length,
    });
  });

  app.post("/api/student/quick-review", (c) => {
    const { user, classroom } = requireRole(c, "student");
    const today = todayFor(classroom);
    const existing = one(
      "SELECT * FROM lessons WHERE classroom_id = ? AND kind = 'quick' AND status = 'in_progress' AND available_on = ?",
      classroom.id,
      today,
    );
    if (existing) {
      const session = one("SELECT * FROM sessions WHERE lesson_id = ? AND student_id = ? AND status = 'active'", existing.id, user.id);
      if (session) return c.json({ ...presentSession(session, existing), duplicate: true });
    }
    const steps = reviewStepsFor(user.id, today, classroom.timezone, new Set(), 3);
    if (!steps.length) throw new HttpError(400, "Chưa có từ cần ôn.");
    const lesson = createLesson({
      classroomId: classroom.id,
      userId: user.id,
      title: "Ôn nhanh",
      availableOn: today,
      status: "in_progress",
      kind: "quick",
      steps,
      source: "manual",
    });
    const session = createSession(lesson.id, user.id, steps);
    return c.json(presentSession(session, lesson));
  });

  app.get("/api/student/words", (c) => {
    const { user, classroom } = requireRole(c, "student");
    const qtext = String(c.req.query("q") || "").trim().toLowerCase();
    const filter = String(c.req.query("filter") || "");
    const rows = q(
      `SELECT DISTINCT s.* FROM senses s
       WHERE s.classroom_id = ? AND (
         EXISTS (SELECT 1 FROM review_state r WHERE r.sense_id = s.id AND r.student_id = ?)
         OR EXISTS (SELECT 1 FROM attempts a WHERE a.sense_id = s.id AND a.student_id = ?)
       ) ORDER BY s.lemma`,
      classroom.id,
      user.id,
      user.id,
    );
    const due = new Set(dueSenses(user.id, todayFor(classroom)).map((item) => item.senseId));
    const marks = new Set(q("SELECT sense_id FROM marks WHERE student_id = ?", user.id).map((row) => row.sense_id));
    const words = rows
      .filter((sense) => {
        if (!qtext) return true;
        return sense.lemma.toLowerCase().includes(qtext) || sense.meaning_vi.toLowerCase().includes(qtext);
      })
      .filter((sense) => {
        if (filter === "due") return due.has(sense.id);
        if (filter === "marked") return marks.has(sense.id);
        if (filter === "sample") return sense.source === "sample";
        return true;
      })
      .map((sense) => ({
        id: sense.id,
        lemma: sense.lemma,
        meaningVi: sense.meaning_vi,
        pos: sense.pos,
        source: sense.source,
        due: due.has(sense.id),
        marked: marks.has(sense.id),
      }));
    return c.json({ words });
  });

  app.get("/api/student/words/:id", (c) => {
    const { user, classroom } = requireRole(c, "student");
    const sense = one("SELECT * FROM senses WHERE id = ? AND classroom_id = ?", c.req.param("id"), classroom.id);
    if (!sense) throw new HttpError(404, "Không thấy từ này.");
    const attempts = q(
      "SELECT * FROM attempts WHERE student_id = ? AND sense_id = ? AND excluded = 0 ORDER BY created_at DESC LIMIT 30",
      user.id,
      sense.id,
    );
    const states = q("SELECT * FROM review_state WHERE student_id = ? AND sense_id = ?", user.id, sense.id);
    const threads = q("SELECT id, status, reason, updated_at FROM threads WHERE student_id = ? AND sense_id = ? ORDER BY updated_at DESC", user.id, sense.id);
    return c.json({
      sense: {
        id: sense.id,
        lemma: sense.lemma,
        pos: sense.pos,
        meaningVi: sense.meaning_vi,
        pronunciation: sense.pronunciation,
        exampleEn: sense.example_en,
        exampleVi: sense.example_vi,
        collocation: sense.collocation,
        note: sense.note,
        source: sense.source,
      },
      review: states.map((state) => ({ skill: state.skill, step: state.step, dueOn: state.due_on })),
      attempts: attempts.map((attempt) => ({
        id: attempt.id,
        answer: attempt.answer,
        outcome: attempt.outcome,
        feedback: attempt.feedback,
        errorType: attempt.error_type,
        source: attempt.source,
        createdAt: attempt.created_at,
      })),
      threads,
      marked: Boolean(one("SELECT 1 AS ok FROM marks WHERE student_id = ? AND sense_id = ?", user.id, sense.id)),
    });
  });

  app.post("/api/student/words/:id/mark", (c) => {
    const { user, classroom } = requireRole(c, "student");
    const sense = one("SELECT id FROM senses WHERE id = ? AND classroom_id = ?", c.req.param("id"), classroom.id);
    if (!sense) throw new HttpError(404, "Không thấy từ này.");
    const existing = one("SELECT 1 AS ok FROM marks WHERE student_id = ? AND sense_id = ?", user.id, sense.id);
    if (existing) run("DELETE FROM marks WHERE student_id = ? AND sense_id = ?", user.id, sense.id);
    else run("INSERT INTO marks (student_id, sense_id, created_at) VALUES (?, ?, ?)", user.id, sense.id, isoNow());
    return c.json({ marked: !existing });
  });

  app.post("/api/student/suggestions", async (c) => {
    const { user, classroom } = requireRole(c, "student");
    const body = await readJson(c);
    const lemma = String(body.lemma || "").trim();
    if (!lemma) throw new HttpError(400, "Em ghi từ muốn học.");
    const id = randomUUID();
    run(
      "INSERT INTO suggestions (id, classroom_id, student_id, lemma, sentence, status, created_at) VALUES (?, ?, ?, ?, ?, 'pending', ?)",
      id,
      classroom.id,
      user.id,
      lemma,
      String(body.sentence || ""),
      isoNow(),
    );
    if (body.sentence) {
      run(
        "INSERT INTO encounters (id, classroom_id, lemma, sentence, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        randomUUID(),
        classroom.id,
        lemma,
        String(body.sentence),
        user.id,
        isoNow(),
      );
    }
    return c.json({ id, message: "Đã gửi cho Bin. Bin giao thì từ này mới vào bài." });
  });

  app.get("/api/student/suggestions", (c) => {
    const { user, classroom } = requireRole(c, "student");
    return c.json({ suggestions: q("SELECT * FROM suggestions WHERE classroom_id = ? AND student_id = ? ORDER BY created_at DESC", classroom.id, user.id) });
  });

  app.get("/api/student/mistakes", (c) => {
    const { user } = requireRole(c, "student");
    const rows = q(
      `SELECT a.*, s.lemma, s.meaning_vi FROM attempts a LEFT JOIN senses s ON s.id = a.sense_id
       WHERE a.student_id = ? AND a.outcome IN ('again', 'unknown') AND a.excluded = 0
       ORDER BY a.created_at DESC LIMIT 40`,
      user.id,
    );
    return c.json({
      mistakes: rows.map((row) => ({
        id: row.id,
        senseId: row.sense_id,
        lemma: row.lemma,
        meaningVi: row.meaning_vi,
        answer: row.answer,
        feedback: row.feedback,
        errorType: row.error_type,
        prompt: safePrompt(row.prompt_snapshot),
        createdAt: row.created_at,
      })),
    });
  });

  app.post("/api/student/practice", async (c) => {
    const { user, classroom } = requireRole(c, "student");
    const body = await readJson(c);
    const sense = one("SELECT * FROM senses WHERE id = ? AND classroom_id = ?", String(body.senseId || ""), classroom.id);
    if (!sense) throw new HttpError(404, "Không thấy từ này.");
    const draft: WordDraft = {
      senseId: sense.id,
      lemma: sense.lemma,
      meaningVi: sense.meaning_vi,
      pos: sense.pos,
      exampleEn: sense.example_en,
      collocation: sense.collocation,
      pastForm: sense.past_form,
    };
    const step = buildReviewStep(draft, "recall");
    step.senseId = sense.id;
    step.activity.required = true;
    step.activity.bucket = "review";
    const lesson = createLesson({
      classroomId: classroom.id,
      userId: user.id,
      title: `Luyện ${sense.lemma}`,
      availableOn: todayFor(classroom),
      status: "in_progress",
      kind: "quick",
      steps: [step],
    });
    const session = createSession(lesson.id, user.id, [step]);
    return c.json(presentSession(session, lesson));
  });

  app.get("/api/student/progress", (c) => {
    const { user, classroom } = requireRole(c, "student");
    return c.json(buildProgress(user.id, classroom));
  });

  app.get("/api/student/collections", (c) => {
    const { classroom } = requireRole(c, "student");
    const collections = q("SELECT * FROM collections WHERE classroom_id = ? ORDER BY title", classroom.id);
    return c.json({
      collections: collections
        .map((collection) => ({
          id: collection.id,
          title: collection.title,
          kind: collection.kind,
          senses: q(
            `SELECT s.id, s.lemma, s.meaning_vi FROM senses s
             WHERE s.collection_id = ? AND EXISTS (
               SELECT 1 FROM lesson_items li JOIN lessons l ON l.id = li.lesson_id
               WHERE li.sense_id = s.id AND l.status NOT IN ('draft', 'scheduled')
             )`,
            collection.id,
          ),
        }))
        .filter((collection) => collection.senses.length),
    });
  });

  app.post("/api/student/exams", async (c) => {
    const { user, classroom } = requireRole(c, "student");
    const body = await readJson(c);
    const senses = q(
      `SELECT s.* FROM senses s
       WHERE s.collection_id = ? AND s.classroom_id = ? AND EXISTS (
         SELECT 1 FROM lesson_items li JOIN lessons l ON l.id = li.lesson_id
         WHERE li.sense_id = s.id AND l.status NOT IN ('draft', 'scheduled')
       )`,
      String(body.collectionId || ""),
      classroom.id,
    );
    if (!senses.length) throw new HttpError(400, "Bộ này chưa có từ đã giao để làm thử.");
    const steps = senses.map((sense) => {
      const step = buildReviewStep(
        { senseId: sense.id, lemma: sense.lemma, meaningVi: sense.meaning_vi, pos: sense.pos, exampleEn: sense.example_en },
        "recall",
      );
      step.senseId = sense.id;
      step.activity.bucket = "exam";
      step.activity.required = true;
      return step;
    });
    const mode = body.mode === "trial" ? "trial" : "practice";
    const lesson = createLesson({
      classroomId: classroom.id,
      userId: user.id,
      title: mode === "trial" ? "Làm thử" : "Luyện trước giờ kiểm tra",
      availableOn: todayFor(classroom),
      status: "in_progress",
      kind: "exam",
      mode,
      steps,
      testDate: String(body.testDate || ""),
    });
    const session = createSession(lesson.id, user.id, steps);
    return c.json(presentSession(session, lesson));
  });

  app.post("/api/student/survey", (c) => {
    const { user, classroom } = requireRole(c, "student");
    const done = one("SELECT * FROM lessons WHERE classroom_id = ? AND kind = 'survey' AND created_by = ? ORDER BY created_at DESC LIMIT 1", classroom.id, user.id);
    if (done) {
      const session = one("SELECT * FROM sessions WHERE lesson_id = ? AND student_id = ?", done.id, user.id);
      if (session && done.status !== "submitted") return c.json(presentSession(session, done));
      if (done.status === "submitted") return c.json({ done: true, lessonId: done.id });
    }
    const senses = q(
      "SELECT * FROM senses WHERE classroom_id = ? AND source = 'sample' AND collection_id IN (SELECT id FROM collections WHERE classroom_id = ? AND title LIKE '%hiểu đề%') LIMIT 5",
      classroom.id,
      classroom.id,
    );
    const steps: Step[] = [];
    senses.forEach((sense, index) => {
      const draft = { senseId: sense.id, lemma: sense.lemma, meaningVi: sense.meaning_vi, pos: sense.pos };
      const choose = buildReviewStep(draft, "recognize");
      const recall = buildReviewStep(draft, "recall");
      choose.senseId = sense.id;
      recall.senseId = sense.id;
      choose.activity.id = `survey-${index}-choose`;
      recall.activity.id = `survey-${index}-recall`;
      choose.activity.bucket = "survey";
      recall.activity.bucket = "survey";
      choose.activity.required = true;
      recall.activity.required = true;
      steps.push(choose, recall);
    });
    if (!steps.length) throw new HttpError(400, "Chưa có bộ khởi động.");
    const lesson = createLesson({
      classroomId: classroom.id,
      userId: user.id,
      title: "Thử sức 5 phút",
      message: "Em chọn Em chưa biết nếu từ còn lạ. Kết quả này không tính vào bài học hằng ngày.",
      availableOn: todayFor(classroom),
      status: "in_progress",
      kind: "survey",
      steps,
      source: "sample",
    });
    const session = createSession(lesson.id, user.id, steps);
    return c.json(presentSession(session, lesson));
  });

  app.post("/api/student/reading", async (c) => {
    const { user, classroom } = requireRole(c, "student");
    const body = await readJson(c);
    const topic = String(body.topic || body.customTopic || "một chủ đề em thích").trim();
    const senses = q(
      `SELECT DISTINCT s.* FROM senses s
       JOIN lesson_items li ON li.sense_id = s.id
       JOIN lessons l ON l.id = li.lesson_id
       WHERE s.classroom_id = ? AND l.status NOT IN ('draft', 'scheduled') AND s.example_en != ''
       LIMIT 4`,
      classroom.id,
    );
    if (senses.length < 1) throw new HttpError(400, "Em cần có từ đã được giao trước khi đọc thêm.");
    const sample = buildSamplePassage(
      topic,
      senses.map((sense) => ({ lemma: sense.lemma, meaningVi: sense.meaning_vi, exampleEn: sense.example_en })),
    );
    let text = sample.text;
    let source: "sample" | "ai" = "sample";
    if (aiConfigured()) {
      const ai = await aiJson(
        "Viết đoạn đọc tiếng Anh 50-90 từ cho học sinh lớp 10. Chỉ dùng các từ mục tiêu đúng nghĩa đã cho. Trả JSON {\"text\": string}.",
        JSON.stringify({ topic, words: senses.map((sense) => ({ lemma: sense.lemma, meaning: sense.meaning_vi })) }),
      );
      const next = ai.ok && typeof (ai.data as any)?.text === "string" ? String((ai.data as any).text) : "";
      const usesTargets = senses.slice(0, 3).every((sense) => next.toLowerCase().includes(String(sense.lemma).split(" ")[0].toLowerCase()));
      const length = next.split(/\s+/).length;
      if (usesTargets && length >= 50 && length <= 90) {
        text = next;
        source = "ai";
      }
    }
    const steps: Step[] = sample.questions.map((question, index) => {
      const sense = senses.find((item) => item.lemma === question.lemma) || senses[0];
      const last = index === sample.questions.length - 1;
      const activity: Activity = last
        ? {
            id: `read-${index}`,
            type: "write",
            skill: "use",
            required: true,
            bucket: "reading",
            prompt: question.prompt,
            lemma: sense.lemma,
            mustInclude: [sense.lemma],
            solution: sense.lemma,
          }
        : {
            id: `read-${index}`,
            type: "choose_meaning",
            skill: "recognize",
            required: true,
            bucket: "reading",
            prompt: question.prompt,
            lemma: sense.lemma,
            choices: [...new Set([sense.meaning_vi, ...senses.map((item) => item.meaning_vi)])].slice(0, 4),
            answers: [sense.meaning_vi],
            solution: sense.meaning_vi,
          };
      return { lessonItemId: null, senseId: sense.id, activity };
    });
    const lesson = createLesson({
      classroomId: classroom.id,
      userId: user.id,
      title: sample.title,
      message: source === "ai" ? "Đoạn đọc vừa được tạo." : "Ví dụ soạn sẵn",
      availableOn: todayFor(classroom),
      status: "in_progress",
      kind: "reading",
      passage: text,
      source,
      steps,
    });
    const session = createSession(lesson.id, user.id, steps);
    return c.json({
      ...presentSession(session, lesson),
      glossary: senses.map((sense) => ({ lemma: sense.lemma, meaningVi: sense.meaning_vi })),
      sourceLabel: source === "ai" ? "AI đã tạo" : "Ví dụ soạn sẵn",
    });
  });
}

function safePrompt(raw: string) {
  try {
    const activity = JSON.parse(raw || "{}") as Activity;
    return activity.prompt || "";
  } catch {
    return "";
  }
}

function registerTutor(app: Hono<{ Variables: Vars }>) {
  app.get("/api/tutor/today", (c) => {
    const { user, classroom } = requireRole(c, "tutor");
    const student = studentOf(classroom.id);
    const today = todayFor(classroom);
    const questions = q("SELECT * FROM threads WHERE classroom_id = ? AND status IN ('open', 'retry') ORDER BY updated_at DESC", classroom.id);
    const lessons = q("SELECT * FROM lessons WHERE classroom_id = ? ORDER BY available_on DESC, created_at DESC", classroom.id);
    const due = student ? dueSenses(student.id, today) : [];
    return c.json({
      dateLabel: formatStudyDate(today),
      greeting: `Chào ${user.display_name}`,
      studentName: student?.display_name || "",
      openQuestions: questions.length,
      questions: questions.slice(0, 5).map(threadSummary),
      needsReview: lessons.filter((lesson) => lesson.status === "submitted").map((lesson) => ({ id: lesson.id, title: lesson.title, availableOn: lesson.available_on })),
      lessons: lessons.map(lessonCard),
      dueCount: due.length,
      hasStudent: Boolean(student),
    });
  });

  app.get("/api/tutor/lessons", (c) => {
    const { classroom } = requireRole(c, "tutor");
    return c.json({ lessons: q("SELECT * FROM lessons WHERE classroom_id = ? ORDER BY available_on DESC", classroom.id).map(lessonCard) });
  });

  app.post("/api/tutor/lessons", async (c) => {
    const { user, classroom } = requireRole(c, "tutor");
    const body = await readJson(c);
    const lesson = createLesson({
      classroomId: classroom.id,
      userId: user.id,
      title: String(body.title || ""),
      message: String(body.message || ""),
      availableOn: String(body.availableOn || todayFor(classroom)),
      status: "draft",
      kind: "lesson",
      goal: String(body.goal || "Đặt câu"),
    });
    return c.json(editorPayload(lesson));
  });

  app.get("/api/tutor/lessons/:id", (c) => {
    const { classroom } = requireRole(c, "tutor");
    const lesson = ownLesson(classroom.id, c.req.param("id"));
    const attempts = q(
      `SELECT a.*, s.lemma FROM attempts a LEFT JOIN senses s ON s.id = a.sense_id
       WHERE a.lesson_id = ? ORDER BY a.created_at`,
      lesson.id,
    );
    return c.json({
      ...editorPayload(lesson),
      attempts: attempts.map((attempt) => ({
        id: attempt.id,
        lemma: attempt.lemma,
        answer: attempt.answer,
        outcome: attempt.outcome,
        feedback: attempt.feedback,
        errorType: attempt.error_type,
        source: attempt.source,
        createdAt: attempt.created_at,
        time: formatClock(attempt.created_at, classroom.timezone),
      })),
    });
  });

  app.patch("/api/tutor/lessons/:id", async (c) => {
    const { classroom } = requireRole(c, "tutor");
    const lesson = ownLesson(classroom.id, c.req.param("id"));
    return c.json(saveLesson(lesson, await readJson(c)));
  });

  app.post("/api/tutor/lessons/:id/publish", (c) => {
    const { classroom } = requireRole(c, "tutor");
    const lesson = ownLesson(classroom.id, c.req.param("id"));
    const result = publishLesson(lesson, classroom);
    return c.json({
      duplicate: result.duplicate,
      message: result.duplicate ? "Bài này đã giao rồi." : result.lesson.status === "scheduled" ? "Đã hẹn ngày học." : "Đã giao cho Thỏ.",
      lessonId: result.lesson.id,
      status: result.lesson.status,
      payload: result.payload,
    });
  });

  app.post("/api/tutor/lessons/:id/review", async (c) => {
    const { classroom } = requireRole(c, "tutor");
    const lesson = ownLesson(classroom.id, c.req.param("id"));
    const body = await readJson(c);
    const note = String(body.body || "").trim();
    if (!note) throw new HttpError(400, "Viết nhận xét trước khi gửi.");
    run("UPDATE lessons SET status = 'reviewed', review_note = ?, reviewed_at = ?, updated_at = ? WHERE id = ?", note, isoNow(), isoNow(), lesson.id);
    const student = studentOf(classroom.id);
    if (student) {
      notify({
        userId: student.id,
        classroomId: classroom.id,
        type: "reviewed",
        title: "Đã nhận xét",
        body: note,
        href: `/hoc/bai/${lesson.id}`,
        lessonId: lesson.id,
        dedupe: `review:${lesson.id}:${note.slice(0, 24)}`,
      });
    }
    return c.json({ ok: true });
  });

  app.post("/api/tutor/parse", async (c) => {
    const { classroom } = requireRole(c, "tutor");
    const body = await readJson(c);
    const parsed = parseWordList(String(body.text || ""));
    const senses = q("SELECT lemma, meaning_vi FROM senses WHERE classroom_id = ?", classroom.id);
    for (const row of parsed.rows) {
      const same = senses.find((sense) => sense.lemma.toLowerCase() === row.lemma.toLowerCase() && sense.meaning_vi.toLowerCase() === row.meaningVi.toLowerCase() && row.meaningVi);
      const other = senses.find((sense) => sense.lemma.toLowerCase() === row.lemma.toLowerCase() && row.meaningVi && sense.meaning_vi.toLowerCase() !== row.meaningVi.toLowerCase());
      if (same) row.warnings.push("Từ này Thỏ đã học. Lịch ôn vẫn giữ.");
      else if (other) row.warnings.push("Cùng một từ nhưng nghĩa khác. Tách thành từ riêng.");
    }
    return c.json(parsed);
  });

  app.get("/api/tutor/vocab", (c) => {
    requireRole(c, "tutor");
    const result = searchVocab({
      level: c.req.query("level"),
      topic: c.req.query("topic"),
      q: c.req.query("q"),
      offset: Number(c.req.query("offset") || 0),
      limit: Number(c.req.query("limit") || 30),
    });
    if (!result) throw new HttpError(500, "Chưa có kho từ.");
    return c.json(result);
  });

  app.get("/api/tutor/bank", (c) => {
    const { classroom } = requireRole(c, "tutor");
    const collections = q("SELECT * FROM collections WHERE classroom_id = ? ORDER BY title", classroom.id);
    return c.json({
      collections: collections.map((collection) => ({
        id: collection.id,
        title: collection.title,
        kind: collection.kind,
        bookName: collection.book_name,
        unitName: collection.unit_name,
        senses: q(
          `SELECT s.*, EXISTS (
             SELECT 1 FROM lesson_items li JOIN lessons l ON l.id = li.lesson_id
             WHERE li.sense_id = s.id AND l.status NOT IN ('draft')
           ) AS assigned
           FROM senses s WHERE s.collection_id = ? ORDER BY s.lemma`,
          collection.id,
        ).map(senseCard),
      })),
      loose: q("SELECT * FROM senses WHERE classroom_id = ? AND collection_id IS NULL ORDER BY lemma", classroom.id).map(senseCard),
      suggestions: q("SELECT * FROM suggestions WHERE classroom_id = ? AND status = 'pending' ORDER BY created_at DESC", classroom.id),
      encounters: q("SELECT * FROM encounters WHERE classroom_id = ? ORDER BY created_at DESC LIMIT 20", classroom.id),
    });
  });

  app.post("/api/tutor/collections", async (c) => {
    const { classroom } = requireRole(c, "tutor");
    const body = await readJson(c);
    const title = String(body.title || body.unitName || "").trim();
    if (!title) throw new HttpError(400, "Đặt tên bộ sách hoặc Unit.");
    const id = randomUUID();
    run(
      "INSERT INTO collections (id, classroom_id, kind, title, book_name, unit_name, created_at) VALUES (?, ?, 'book', ?, ?, ?, ?)",
      id,
      classroom.id,
      title,
      String(body.bookName || ""),
      String(body.unitName || ""),
      isoNow(),
    );
    return c.json({ id });
  });

  app.post("/api/tutor/senses", async (c) => {
    const { classroom } = requireRole(c, "tutor");
    const body = await readJson(c);
    const lemma = String(body.lemma || "").trim();
    const meaning = String(body.meaningVi || "").trim();
    if (!lemma || !meaning) throw new HttpError(400, "Cần từ và nghĩa.");
    const id = randomUUID();
    run(
      `INSERT INTO senses (id, classroom_id, collection_id, lemma, pos, meaning_vi, example_en, example_vi, collocation, note, source, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual', 'approved', ?)`,
      id,
      classroom.id,
      body.collectionId || null,
      lemma,
      String(body.pos || ""),
      meaning,
      String(body.exampleEn || ""),
      String(body.exampleVi || ""),
      String(body.collocation || ""),
      String(body.note || ""),
      isoNow(),
    );
    return c.json({ id });
  });

  app.post("/api/tutor/suggestions/:id/dismiss", (c) => {
    const { classroom } = requireRole(c, "tutor");
    run("UPDATE suggestions SET status = 'dismissed' WHERE id = ? AND classroom_id = ?", c.req.param("id"), classroom.id);
    return c.json({ ok: true });
  });

  app.post("/api/tutor/review-pack", async (c) => {
    const { user, classroom } = requireRole(c, "tutor");
    const body = await readJson(c);
    const key = String(body.idempotencyKey || "");
    if (key) {
      const existing = one("SELECT * FROM lessons WHERE classroom_id = ? AND idempotency_key = ?", classroom.id, key);
      if (existing) return c.json({ duplicate: true, lessonId: existing.id });
    }
    const ids: string[] = Array.isArray(body.senseIds) ? (body.senseIds as unknown[]).map((item) => String(item)) : [];
    const senses = ids
      .map((id) => one("SELECT * FROM senses WHERE id = ? AND classroom_id = ?", id, classroom.id))
      .filter(Boolean) as Row[];
    if (!senses.length) throw new HttpError(400, "Chọn ít nhất một từ để giao ôn.");
    const steps = senses.map((sense) => {
      const step = buildReviewStep({ senseId: sense.id, lemma: sense.lemma, meaningVi: sense.meaning_vi }, "recall");
      step.senseId = sense.id;
      step.activity.required = true;
      step.activity.bucket = "review";
      return step;
    });
    const today = todayFor(classroom);
    const available = String(body.availableOn || today);
    const lesson = createLesson({
      classroomId: classroom.id,
      userId: user.id,
      title: String(body.title || `Ôn ${senses.length} từ`),
      message: String(body.message || ""),
      availableOn: available,
      status: available > today ? "scheduled" : "assigned",
      kind: "review",
      steps,
    });
    if (key) run("UPDATE lessons SET idempotency_key = ? WHERE id = ?", key, lesson.id);
    senses.forEach((sense, position) => {
      run(
        "INSERT INTO lesson_items (id, lesson_id, sense_id, position, lemma, meaning_vi) VALUES (?, ?, ?, ?, ?, ?)",
        randomUUID(),
        lesson.id,
        sense.id,
        position,
        sense.lemma,
        sense.meaning_vi,
      );
    });
    if (lesson.status === "assigned") {
      const student = studentOf(classroom.id);
      if (student) {
        notify({
          userId: student.id,
          classroomId: classroom.id,
          type: "lesson_new",
          title: "Bài mới",
          body: lesson.title,
          href: "/hoc",
          lessonId: lesson.id,
          dedupe: `lesson:${lesson.id}`,
        });
      }
    }
    return c.json({ duplicate: false, lessonId: lesson.id, count: senses.length });
  });

  app.post("/api/tutor/exclude", async (c) => {
    const { classroom } = requireRole(c, "tutor");
    const body = await readJson(c);
    const lesson = ownLesson(classroom.id, String(body.lessonId || ""));
    const activityId = String(body.activityId || "");
    const steps = readSteps(lesson.snapshot_json).map((step) =>
      step.activity.id === activityId ? { ...step, activity: { ...step.activity, excluded: true, required: false } } : step,
    );
    run("UPDATE attempts SET excluded = 1 WHERE lesson_id = ? AND activity_id = ?", lesson.id, activityId);
    run(
      "UPDATE lessons SET snapshot_json = ?, review_note = ?, updated_at = ? WHERE id = ?",
      JSON.stringify(steps),
      String(body.note || "Câu này được đính chính và không tính vào điểm."),
      isoNow(),
      lesson.id,
    );
    return c.json({ ok: true, message: "Đã loại câu này khỏi điểm tổng." });
  });

  app.get("/api/tutor/oral", (c) => {
    const { classroom } = requireRole(c, "tutor");
    const student = studentOf(classroom.id);
    if (!student) return c.json({ items: [], message: "Lớp chưa có học sinh." });
    const due = dueSenses(student.id, todayFor(classroom)).slice(0, 5);
    return c.json({
      items: due.map((item) => ({
        senseId: item.senseId,
        skill: item.skill,
        lemma: item.draft.lemma,
        meaningVi: item.draft.meaningVi,
        exampleEn: item.draft.exampleEn,
        prompt: item.draft.meaningVi,
      })),
      message: due.length ? "" : "Chưa có từ để hỏi. Thỏ học thêm vài từ rồi quay lại.",
    });
  });

  app.post("/api/tutor/oral", async (c) => {
    const { classroom } = requireRole(c, "tutor");
    const student = studentOf(classroom.id);
    if (!student) throw new HttpError(400, "Lớp chưa có học sinh.");
    const body = await readJson(c);
    const key = String(body.idempotencyKey || "");
    if (!key) throw new HttpError(400, "Thiếu mã lần gửi.");
    const existing = one("SELECT * FROM attempts WHERE student_id = ? AND idempotency_key = ?", student.id, key);
    if (existing) return c.json({ duplicate: true, outcome: existing.outcome });
    const sense = one("SELECT * FROM senses WHERE id = ? AND classroom_id = ?", String(body.senseId || ""), classroom.id);
    if (!sense) throw new HttpError(404, "Không thấy từ này.");
    const result = String(body.result || "again");
    const outcome = result === "correct" ? "correct" : result === "hinted" ? "hinted" : "again";
    const kind = outcome === "correct" ? "correct" : outcome === "hinted" ? "hinted" : "again";
    tx(() => {
      run(
        `INSERT INTO attempts (
          id, activity_id, student_id, sense_id, skill, response_type, prompt_snapshot, answer, used_hint, outcome,
          feedback, source, counts_toward_review, schedule_applied, idempotency_key, created_at
        ) VALUES (?, ?, ?, ?, 'recall', 'oral', ?, ?, ?, ?, ?, 'oral', 1, 1, ?, ?)`,
        randomUUID(),
        `oral-${sense.id}`,
        student.id,
        sense.id,
        JSON.stringify({ lemma: sense.lemma, meaningVi: sense.meaning_vi }),
        outcome,
        outcome === "hinted" ? 1 : 0,
        outcome,
        "Lượt hỏi miệng do người kèm ghi.",
        key,
        isoNow(),
      );
      touchSkill(student.id, sense.id, "recall", todayFor(classroom), kind, classroomIntervals(classroom));
    });
    return c.json({ duplicate: false, outcome, source: "oral" });
  });

  app.get("/api/tutor/progress", (c) => {
    const { classroom } = requireRole(c, "tutor");
    const student = studentOf(classroom.id);
    if (!student) return c.json({ empty: true });
    const openThreads = one("SELECT count(*) AS n FROM threads WHERE classroom_id = ? AND status IN ('open', 'retry')", classroom.id);
    const waitingLessons = q("SELECT id, title FROM lessons WHERE classroom_id = ? AND status = 'submitted'", classroom.id);
    return c.json({
      studentName: student.display_name,
      openQuestions: openThreads?.n ?? 0,
      waitingLessons,
      ...buildProgress(student.id, classroom),
    });
  });

  app.post("/api/tutor/invites", (c) => {
    const { classroom } = requireRole(c, "tutor");
    const student = studentOf(classroom.id);
    if (student) throw new HttpError(400, "Lớp đã có học sinh. Không cần lời mời mới.");
    const value = token();
    run(
      "INSERT INTO invites (token, classroom_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
      value,
      classroom.id,
      new Date(Date.now() + 7 * 86400000).toISOString(),
      isoNow(),
    );
    return c.json({ path: `/moi/${value}`, message: "Liên kết dùng một lần, hết hạn sau 7 ngày." });
  });

  app.post("/api/tutor/images", async (c) => {
    const { classroom } = requireRole(c, "tutor");
    const body = await c.req.parseBody();
    const file = body.file;
    if (!(file instanceof File)) throw new HttpError(400, "Chưa chọn ảnh.");
    if (file.size > 5_000_000) throw new HttpError(400, "Ảnh cần nhỏ hơn 5 MB.");
    const mime = file.type || "image/jpeg";
    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(mime)) {
      throw new HttpError(400, "Chỉ nhận ảnh JPG, PNG hoặc WebP.");
    }
    const id = randomUUID();
    const extension = mime === "image/png" ? ".png" : mime === "image/webp" ? ".webp" : mime === "image/gif" ? ".gif" : ".jpg";
    const folder = join(dataDir(), "uploads");
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, `${id}${extension}`), Buffer.from(await file.arrayBuffer()));
    run("INSERT INTO images (id, classroom_id, filename, mime, created_at) VALUES (?, ?, ?, ?, ?)", id, classroom.id, `${id}${extension}`, mime, isoNow());
    return c.json({
      id,
      url: `/api/tutor/images/${id}`,
      message: aiConfigured() ? "Ảnh đã lưu. Có thể đọc chữ hoặc tự gõ." : "Ảnh đã lưu. Chưa có khóa AI, em gõ lại chữ đọc được.",
    });
  });

  app.get("/api/tutor/images/:id", (c) => {
    const { classroom } = requireRole(c, "tutor");
    const image = one("SELECT * FROM images WHERE id = ? AND classroom_id = ?", c.req.param("id"), classroom.id);
    if (!image) throw new HttpError(404, "Không thấy ảnh.");
    const bytes = readFileSync(join(dataDir(), "uploads", image.filename));
    return c.body(bytes, 200, { "Content-Type": image.mime });
  });

  app.post("/api/ai/ocr", async (c) => {
    requireRole(c, "tutor");
    if (!aiConfigured()) {
      return c.json({ available: false, message: "Chưa cấu hình khóa AI. Hãy gõ hoặc dán chữ đọc được." }, 503);
    }
    const body = await readJson(c);
    const image = one("SELECT * FROM images WHERE id = ?", String(body.imageId || ""));
    if (!image) throw new HttpError(404, "Không thấy ảnh.");
    const bytes = readFileSync(join(dataDir(), "uploads", image.filename));
    const result = await aiJson(
      "Đọc từ vựng tiếng Anh trong ảnh vở. Trả JSON {\"lines\": string[]}. Nếu mờ, thêm dấu hỏi ở dòng không chắc.",
      `Ảnh base64 ${image.mime}: ${bytes.toString("base64").slice(0, 80)}… Hãy trả lines rỗng nếu không đọc được từ phần mô tả này và bảo người dùng tự gõ.`,
    );
    if (!result.ok) return c.json({ available: true, message: result.message, lines: [] }, 502);
    const lines = Array.isArray((result.data as any)?.lines) ? (result.data as any).lines.map(String) : [];
    return c.json({ available: true, lines, message: lines.length ? "Đã đọc. Em đối chiếu với ảnh trước khi dùng." : "Chưa đọc được. Em gõ chữ bên cạnh ảnh." });
  });

  app.post("/api/ai/comment", async (c) => {
    requireUser(c);
    const body = await readJson(c);
    const sentence = String(body.sentence || "");
    if (!aiConfigured()) {
      return c.json({ available: false, message: "Chưa có khóa AI. Em gửi câu này cho người kèm được.", sentence }, 503);
    }
    const result = await aiJson(
      "Góp ý câu tiếng Anh của học sinh lớp 10, tối đa 2 ý. Trả JSON {\"ok\": string, \"fix\": string, \"note\": string}.",
      JSON.stringify({ target: body.lemma, prompt: body.prompt, sentence }),
    );
    if (!result.ok) return c.json({ available: true, message: result.message, sentence }, 502);
    return c.json({ available: true, label: "Gợi ý của AI", comment: result.data, sentence });
  });
}

function ownLesson(classroomId: string, id: string) {
  const lesson = one("SELECT * FROM lessons WHERE id = ? AND classroom_id = ?", id, classroomId);
  if (!lesson) throw new HttpError(404, "Không thấy bài này.");
  return lesson;
}

function lessonCard(lesson: Row) {
  const counts = lessonCounts(lesson);
  return {
    id: lesson.id,
    title: lesson.title || "Bài chưa đặt tên",
    message: lesson.message,
    status: lesson.status,
    kind: lesson.kind,
    availableOn: lesson.available_on,
    updatedAt: lesson.updated_at,
    newCount: counts.newCount || one("SELECT count(*) AS n FROM lesson_items WHERE lesson_id = ?", lesson.id)?.n || 0,
    goal: lesson.goal,
  };
}

function senseCard(sense: Row) {
  return {
    id: sense.id,
    lemma: sense.lemma,
    pos: sense.pos,
    meaningVi: sense.meaning_vi,
    exampleEn: sense.example_en,
    exampleVi: sense.example_vi,
    collocation: sense.collocation,
    note: sense.note,
    source: sense.source,
    assigned: Boolean(sense.assigned),
  };
}
