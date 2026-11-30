import { randomUUID } from "node:crypto";
import { buildLessonSteps } from "../shared/activities";
import { estimateMinutes } from "../shared/time";
import type { WordDraft } from "../shared/types";
import { HttpError, one, q, run, tx, type Row } from "./db";
import { isoNow, notify, todayFor } from "./learning";

export function lessonItems(lessonId: string) {
  return q("SELECT * FROM lesson_items WHERE lesson_id = ? ORDER BY position, rowid", lessonId);
}

function warnings(item: Row, items: Row[], senses: Row[]) {
  const notes: string[] = [];
  const lemma = String(item.lemma || "").trim();
  const meaning = String(item.meaning_vi || "").trim();
  if (!lemma) notes.push("Chưa gõ từ");
  if (!meaning) notes.push("Chưa có nghĩa tiếng Việt");
  const duplicate = items.some(
    (other) =>
      other.id !== item.id &&
      String(other.lemma || "").trim().toLowerCase() === lemma.toLowerCase() &&
      String(other.meaning_vi || "").trim().toLowerCase() === meaning.toLowerCase() &&
      lemma,
  );
  if (duplicate) notes.push("Từ này bị dán hai lần");
  const existing = senses.find(
    (sense) =>
      sense.lemma.toLowerCase() === lemma.toLowerCase() &&
      sense.meaning_vi.toLowerCase() === meaning.toLowerCase() &&
      meaning,
  );
  if (existing) notes.push("Từ này Thỏ đã học. Lịch ôn vẫn giữ.");
  const otherMeaning = senses.find(
    (sense) => sense.lemma.toLowerCase() === lemma.toLowerCase() && meaning && sense.meaning_vi.toLowerCase() !== meaning.toLowerCase(),
  );
  if (otherMeaning && !existing) notes.push("Cùng một từ nhưng nghĩa khác. Tách thành từ riêng.");
  if (String(item.example_en || "").length > 140) notes.push("Ví dụ hơi dài, vẫn giữ nguyên.");
  return notes;
}

export function editorPayload(lesson: Row) {
  const items = lessonItems(lesson.id);
  const senses = q("SELECT id, lemma, meaning_vi FROM senses WHERE classroom_id = ?", lesson.classroom_id);
  const decorated = items.map((item) => ({
    id: item.id,
    senseId: item.sense_id,
    lemma: item.lemma,
    pos: item.pos,
    meaningVi: item.meaning_vi,
    exampleEn: item.example_en,
    exampleVi: item.example_vi,
    collocation: item.collocation,
    note: item.note,
    pronunciation: item.pronunciation,
    warnings: warnings(item, items, senses),
  }));
  const ready = decorated.filter((item) => item.lemma.trim() && item.meaningVi.trim());
  const drafts: WordDraft[] = ready.map((item) => ({
    id: item.id,
    senseId: item.senseId || undefined,
    lemma: item.lemma,
    pos: item.pos,
    meaningVi: item.meaningVi,
    exampleEn: item.exampleEn,
    exampleVi: item.exampleVi,
    collocation: item.collocation,
    note: item.note,
    pronunciation: item.pronunciation,
  }));
  const bank = q("SELECT * FROM senses WHERE classroom_id = ?", lesson.classroom_id).map((sense) => ({
    id: sense.id,
    senseId: sense.id,
    lemma: sense.lemma,
    meaningVi: sense.meaning_vi,
    pos: sense.pos,
    exampleEn: sense.example_en,
    exampleVi: sense.example_vi,
    collocation: sense.collocation,
    note: sense.note,
    pronunciation: sense.pronunciation,
  }));
  const steps = buildLessonSteps(drafts, bank);
  return {
    lesson: {
      id: lesson.id,
      title: lesson.title,
      message: lesson.message,
      unitName: lesson.unit_name,
      goal: lesson.goal,
      availableOn: lesson.available_on,
      status: lesson.status,
      version: lesson.version,
      updatedAt: lesson.updated_at,
      contentSource: lesson.content_source,
    },
    items: decorated,
    preview: {
      title: lesson.title || "Bài chưa đặt tên",
      message: lesson.message,
      newCount: ready.length,
      applyCount: steps.filter((step) => step.activity.bucket === "apply").length,
      minutes: estimateMinutes(ready.length, 0, steps.filter((step) => step.activity.bucket === "apply").length),
      words: decorated.map((item) => ({
        lemma: item.lemma || "…",
        meaningVi: item.meaningVi,
        exampleEn: item.exampleEn,
        warning: item.warnings[0] || "",
      })),
      note: "Thỏ sẽ thấy thế này. Xem thử, không tính điểm.",
    },
  };
}

export function saveLesson(lesson: Row, body: any) {
  if (Number(body.version) !== Number(lesson.version)) {
    throw new HttpError(409, "Có bản nháp mới hơn trên máy khác.", { server: editorPayload(lesson) });
  }
  const started = one("SELECT count(*) AS n FROM attempts WHERE lesson_id = ?", lesson.id);
  if (lesson.status !== "draft" && (started?.n ?? 0) > 0) {
    throw new HttpError(409, "Thỏ đã làm bài này. Sửa câu sai hoặc giao thêm, đừng xoá bài cũ.");
  }
  const items = Array.isArray(body.items) ? body.items : null;
  tx(() => {
    run(
      `UPDATE lessons SET title = ?, message = ?, unit_name = ?, goal = ?, available_on = ?, version = version + 1, updated_at = ? WHERE id = ?`,
      String(body.title ?? lesson.title),
      String(body.message ?? lesson.message),
      String(body.unitName ?? lesson.unit_name),
      String(body.goal ?? lesson.goal),
      String(body.availableOn ?? lesson.available_on),
      isoNow(),
      lesson.id,
    );
    if (items) {
      run("DELETE FROM lesson_items WHERE lesson_id = ?", lesson.id);
      items.forEach((item: any, position: number) => {
        run(
          `INSERT INTO lesson_items (
            id, lesson_id, sense_id, position, lemma, pos, meaning_vi, example_en, example_vi, collocation, note, pronunciation
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          item.id || randomUUID(),
          lesson.id,
          item.senseId || null,
          position,
          String(item.lemma || "").trim(),
          String(item.pos || ""),
          String(item.meaningVi || "").trim(),
          String(item.exampleEn || ""),
          String(item.exampleVi || ""),
          String(item.collocation || ""),
          String(item.note || ""),
          String(item.pronunciation || ""),
        );
      });
    }
  });
  return editorPayload(one("SELECT * FROM lessons WHERE id = ?", lesson.id)!);
}

export function publishLesson(lesson: Row, classroom: Row) {
  const items = lessonItems(lesson.id);
  const today = todayFor(classroom);
  const result = tx(() => {
    const current = one("SELECT * FROM lessons WHERE id = ?", lesson.id);
    if (!current) throw new HttpError(404, "Không thấy bài.");
    if (current.status !== "draft") return { duplicate: true, lesson: current };
    if (!items.length) throw new HttpError(400, "Bài chưa có từ nào.");
    for (const item of items) {
      if (!String(item.lemma).trim() || !String(item.meaning_vi).trim()) {
        throw new HttpError(400, `“${item.lemma || "Một dòng"}” còn thiếu từ hoặc nghĩa đã duyệt.`);
      }
    }
    const status = current.available_on > today ? "scheduled" : "assigned";
    for (const item of items) {
      let sense = one(
        "SELECT * FROM senses WHERE classroom_id = ? AND lower(lemma) = lower(?) AND lower(meaning_vi) = lower(?)",
        classroom.id,
        String(item.lemma).trim(),
        String(item.meaning_vi).trim(),
      );
      if (!sense) {
        const id = randomUUID();
        run(
          `INSERT INTO senses (
            id, classroom_id, lemma, pos, meaning_vi, example_en, example_vi, collocation, note, pronunciation, source, status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual', 'approved', ?)`,
          id,
          classroom.id,
          String(item.lemma).trim(),
          item.pos,
          String(item.meaning_vi).trim(),
          item.example_en,
          item.example_vi,
          item.collocation,
          item.note,
          item.pronunciation,
          isoNow(),
        );
        sense = one("SELECT * FROM senses WHERE id = ?", id);
      } else {
        run(
          `UPDATE senses SET example_en = ?, example_vi = ?, collocation = ?, note = ?, pos = ?, pronunciation = ? WHERE id = ?`,
          item.example_en || sense.example_en,
          item.example_vi || sense.example_vi,
          item.collocation || sense.collocation,
          item.note || sense.note,
          item.pos || sense.pos,
          item.pronunciation || sense.pronunciation,
          sense.id,
        );
        sense = one("SELECT * FROM senses WHERE id = ?", sense.id);
      }
      run("UPDATE lesson_items SET sense_id = ? WHERE id = ?", sense!.id, item.id);
    }
    const fresh = lessonItems(lesson.id);
    const drafts: WordDraft[] = fresh.map((item) => ({
      id: item.id,
      senseId: item.sense_id,
      lemma: item.lemma,
      pos: item.pos,
      meaningVi: item.meaning_vi,
      exampleEn: item.example_en,
      exampleVi: item.example_vi,
      collocation: item.collocation,
      note: item.note,
      pronunciation: item.pronunciation,
      pastForm: item.past_form,
      variants: JSON.parse(item.variants_json || "[]"),
    }));
    const bank = q("SELECT * FROM senses WHERE classroom_id = ?", classroom.id).map((sense) => ({
      id: sense.id,
      senseId: sense.id,
      lemma: sense.lemma,
      meaningVi: sense.meaning_vi,
      pos: sense.pos,
      exampleEn: sense.example_en,
      collocation: sense.collocation,
    }));
    const steps = buildLessonSteps(drafts, bank);
    if (!steps.some((step) => step.activity.type !== "meet")) {
      throw new HttpError(400, "Mỗi từ cần ít nhất một hoạt động làm được.");
    }
    fresh.forEach((item) => {
      const own = steps.filter((step) => step.senseId === item.sense_id);
      for (const step of own) step.lessonItemId = item.id;
      run("UPDATE lesson_items SET activities_json = ? WHERE id = ?", JSON.stringify(own.map((step) => step.activity)), item.id);
    });
    run(
      `UPDATE lessons SET status = ?, snapshot_json = ?, version = version + 1, updated_at = ? WHERE id = ? AND status = 'draft'`,
      status,
      JSON.stringify(steps),
      isoNow(),
      lesson.id,
    );
    return { duplicate: false, lesson: one("SELECT * FROM lessons WHERE id = ?", lesson.id)! };
  });
  if (!result.duplicate && result.lesson.status === "assigned") {
    const student = one("SELECT user_id FROM memberships WHERE classroom_id = ? AND role = 'student'", classroom.id);
    if (student) {
      notify({
        userId: student.user_id,
        classroomId: classroom.id,
        type: "lesson_new",
        title: "Bài mới",
        body: result.lesson.title,
        href: "/hoc",
        lessonId: result.lesson.id,
        dedupe: `lesson:${result.lesson.id}`,
      });
    }
  }
  return { duplicate: result.duplicate, lesson: result.lesson, payload: editorPayload(result.lesson) };
}
