import { afterAll, beforeAll, expect, test } from "vitest";
import { resetNow, setNowForTests } from "../shared/time";
import { createApp } from "../server/app";
import { initDb, one } from "../server/db";
import { seedDemo } from "../server/seed";

let app: ReturnType<typeof createApp>;

beforeAll(() => {
  initDb(":memory:");
  seedDemo();
  app = createApp();
});

afterAll(() => {
  resetNow();
});

async function login(email: string) {
  const response = await app.request("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: "GocTu2026!" }),
  });
  expect(response.status).toBe(200);
  const header = response.headers.get("set-cookie") || "";
  return header.split(";")[0];
}

function authed(cookie: string, path: string, init: RequestInit = {}) {
  return app.request(path, { ...init, headers: { ...(init.headers || {}), cookie } });
}

test("hai tài khoản vào đúng giao diện và không thấy bài của nhau", async () => {
  const tutor = await login("anh@goctu.local");
  const student = await login("em@goctu.local");
  const tutorToday = await authed(tutor, "/api/tutor/today");
  const studentToday = await authed(student, "/api/student/today");
  expect(tutorToday.status).toBe(200);
  expect(studentToday.status).toBe(200);
  expect((await authed(student, "/api/tutor/today")).status).toBe(403);
  const today = await studentToday.json() as any;
  const desk = await tutorToday.json() as any;
  expect(today.lesson.message).toContain("ai mượn");
  expect(today.lesson.newCount).toBe(4);
  expect(today.lesson.reviewCount).toBe(6);
  expect(today.lesson.minutes).toBe(12);
  expect(today.primaryLabel).toBe("Bắt đầu học");
  expect(JSON.stringify(today)).not.toContain("Ngày mai em ôn");
  expect(JSON.stringify(today)).not.toContain("Nháp Unit mới");
  const tomorrow = desk.lessons.find((lesson: { title: string }) => lesson.title.includes("Mang vở"));
  const draft = desk.lessons.find((lesson: { status: string }) => lesson.status === "draft");
  expect((await authed(student, `/api/student/lessons/${tomorrow.id}`)).status).toBe(404);
  expect((await authed(student, `/api/student/lessons/${draft.id}`)).status).toBe(404);
  expect(desk.openQuestions).toBeGreaterThan(0);
});

test("bài đã xếp lịch hiện ra sau ngày đó", async () => {
  const tutor = await login("anh@goctu.local");
  const desk = await (await authed(tutor, "/api/tutor/today")).json() as any;
  const tomorrow = desk.lessons.find((lesson: { status: string }) => lesson.status === "scheduled");
  setNowForTests(() => new Date(`${tomorrow.availableOn}T03:00:00.000Z`));
  const student = await login("em@goctu.local");
  const today = await (await authed(student, "/api/student/today")).json() as any;
  expect(JSON.stringify(today)).toContain(tomorrow.title);
  resetNow();
});

test("giao một bài hai lần chỉ tạo một bài và một thông báo", async () => {
  const tutor = await login("anh@goctu.local");
  const created = await (
    await authed(tutor, "/api/tutor/lessons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Bài thêm", availableOn: "2026-11-30" }),
    })
  ).json() as any;
  const saved = await (
    await authed(tutor, `/api/tutor/lessons/${created.lesson.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        version: created.lesson.version,
        title: "Bài thêm",
        message: "Chỉ một lần",
        availableOn: "2026-11-30",
        items: [{ lemma: "borrow", meaningVi: "mượn", exampleEn: "Can I borrow your pen?" }],
      }),
    })
  ).json() as any;
  const first = await authed(tutor, `/api/tutor/lessons/${created.lesson.id}/publish`, { method: "POST" });
  const second = await authed(tutor, `/api/tutor/lessons/${created.lesson.id}/publish`, { method: "POST" });
  expect(first.status).toBe(200);
  expect((await second.json() as any).duplicate).toBe(true);
  const notes = one(
    "SELECT count(*) AS n FROM notifications WHERE lesson_id = ? AND type = 'lesson_new'",
    created.lesson.id,
  );
  expect(notes?.n).toBe(1);
  expect(saved.lesson.title).toBe("Bài thêm");
});

test("em hỏi, anh trả lời, em đọc lại đúng câu", async () => {
  const student = await login("em@goctu.local");
  const started = await (await authed(student, `/api/student/lessons/${(await (await authed(student, "/api/student/today")).json() as any).lesson.id}/start`, { method: "POST" })).json() as any;
  const recall = started.steps.find((step: { activity: { lemma: string; type: string } }) => step.activity.lemma === "environment" && step.activity.type === "recall");
  expect(recall).toBeTruthy();
  const key = "attempt-environment-1";
  const wrong = await authed(student, `/api/student/sessions/${started.session.id}/attempts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ activityId: recall.activity.id, answer: "enviroment", idempotencyKey: key }),
  });
  const graded = await wrong.json() as any;
  expect(graded.feedback.body).toContain("environment");
  const again = await (
    await authed(student, `/api/student/sessions/${started.session.id}/attempts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ activityId: recall.activity.id, answer: "enviroment", idempotencyKey: key }),
    })
  ).json() as any;
  expect(again.duplicate).toBe(true);
  expect(again.review.step).toBe(graded.review.step);

  const asked = await (
    await authed(student, "/api/threads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lessonId: started.lesson.id,
        senseId: recall.senseId,
        reason: "why_wrong",
        body: "Vì sao enviroment chưa đúng?",
        answer: "enviroment",
        lemma: "environment",
        prompt: recall.activity.prompt,
        idempotencyKey: "ask-environment",
      }),
    })
  ).json() as any;
  const tutor = await login("anh@goctu.local");
  const inbox = await (await authed(tutor, "/api/threads")).json() as any;
  expect(inbox.threads.some((thread: { id: string }) => thread.id === asked.thread.id)).toBe(true);
  const reply = await authed(tutor, `/api/threads/${asked.thread.id}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind: "reply", body: "Thiếu một chữ n trong environment.", idempotencyKey: "reply-environment" }),
  });
  expect(reply.status).toBe(200);
  const studentView = await (await authed(student, `/api/threads/${asked.thread.id}`)).json() as any;
  expect(studentView.messages.map((message: { body: string }) => message.body).join(" ")).toContain("Thiếu một chữ n");
  expect(studentView.thread.context.answer).toBe("enviroment");
  const unread = await (await authed(student, "/api/notifications")).json() as any;
  expect(unread.notifications.find((item: { threadId: string }) => item.threadId === asked.thread.id).read).toBe(true);
});
