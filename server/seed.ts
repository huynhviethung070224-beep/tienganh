import { randomUUID } from "node:crypto";
import { buildLessonSteps, buildReviewStep } from "../shared/activities";
import { finalizeGrade, gradeActivity } from "../shared/grade";
import { parseIntervals } from "../shared/review";
import { addDays, zonedDate } from "../shared/time";
import type { ReviewKind, WordDraft } from "../shared/types";
import {
  DEMO_STUDENT,
  DEMO_TUTOR,
  demoWords,
  foundationWords,
  schoolWords,
  type CatalogWord,
} from "./catalog";
import { one, run } from "./db";
import { touchSkill } from "./learning";
import { hashPassword } from "./passwords";

const intervals = parseIntervals("1,3,7,14,30");

function stamp(date: string) {
  return `${date}T03:00:00.000Z`;
}

function senseKey(key: string) {
  return `sense_${key.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
}

function insertSense(classroomId: string, collectionId: string, word: CatalogWord, source: string) {
  const id = senseKey(word.key);
  run(
    `INSERT INTO senses (
      id, classroom_id, collection_id, lemma, pos, meaning_vi, pronunciation, example_en, example_vi,
      collocation, note, variants_json, past_form, source, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', ?)`,
    id,
    classroomId,
    collectionId,
    word.lemma,
    word.pos,
    word.meaningVi,
    word.pronunciation ?? "",
    word.exampleEn,
    word.exampleVi,
    word.collocation ?? "",
    word.note ?? "",
    JSON.stringify(word.variants ?? []),
    word.pastForm ?? "",
    source,
    new Date().toISOString(),
  );
  return id;
}

function insertCollection(classroomId: string, kind: string, title: string) {
  const id = randomUUID();
  run(
    "INSERT INTO collections (id, classroom_id, kind, title, created_at) VALUES (?, ?, ?, ?, ?)",
    id,
    classroomId,
    kind,
    title,
    new Date().toISOString(),
  );
  return id;
}

function draft(word: CatalogWord, id: string): WordDraft {
  return {
    id,
    senseId: senseKey(word.key),
    lemma: word.lemma,
    pos: word.pos,
    meaningVi: word.meaningVi,
    exampleEn: word.exampleEn,
    exampleVi: word.exampleVi,
    collocation: word.collocation,
    note: word.note,
    pronunciation: word.pronunciation,
    pastForm: word.pastForm,
    variants: word.variants,
  };
}

function insertLesson(input: {
  classroomId: string;
  tutorId: string;
  title: string;
  message: string;
  availableOn: string;
  status: string;
  words: CatalogWord[];
  goal?: string;
  contentSource?: string;
}) {
  const lessonId = randomUUID();
  const now = new Date().toISOString();
  const bank = input.words.map((word) => ({ ...draft(word, randomUUID()), id: senseKey(word.key) }));
  const steps = buildLessonSteps(
    input.words.map((word) => draft(word, randomUUID())),
    bank,
  );
  run(
    `INSERT INTO lessons (
      id, classroom_id, title, message, goal, available_on, status, kind, mode, content_source,
      snapshot_json, created_by, created_at, updated_at, submitted_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'lesson', 'study', ?, ?, ?, ?, ?, ?)`,
    lessonId,
    input.classroomId,
    input.title,
    input.message,
    input.goal ?? "Dùng từ trong câu",
    input.availableOn,
    input.status,
    input.contentSource ?? "manual",
    JSON.stringify(steps),
    input.tutorId,
    now,
    now,
    input.status === "submitted" ? now : null,
  );
  input.words.forEach((word, position) => {
    const itemId = randomUUID();
    const own = steps.filter((step) => step.senseId === senseKey(word.key));
    run(
      `INSERT INTO lesson_items (
        id, lesson_id, sense_id, position, lemma, pos, meaning_vi, example_en, example_vi, collocation,
        note, pronunciation, variants_json, past_form, activities_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      itemId,
      lessonId,
      senseKey(word.key),
      position,
      word.lemma,
      word.pos,
      word.meaningVi,
      word.exampleEn,
      word.exampleVi,
      word.collocation ?? "",
      word.note ?? "",
      word.pronunciation ?? "",
      "[]",
      word.pastForm ?? "",
      JSON.stringify(own.map((step) => step.activity)),
    );
    for (const step of own) step.lessonItemId = itemId;
  });
  run("UPDATE lessons SET snapshot_json = ? WHERE id = ?", JSON.stringify(steps), lessonId);
  return { lessonId, steps };
}

function record(input: {
  studentId: string;
  senseId: string;
  skill: string;
  date: string;
  kind: ReviewKind;
  lessonId?: string | null;
  activityId?: string;
  answer?: string;
  feedback?: string;
  errorType?: string;
  usedHint?: boolean;
  revealed?: boolean;
  responseType?: string;
}) {
  touchSkill(input.studentId, input.senseId, input.skill, input.date, input.kind, intervals);
  const outcome =
    input.kind === "introduce" ? "seen" : input.kind === "again" ? "again" : input.kind === "hinted" ? "hinted" : "correct";
  run(
    `INSERT INTO attempts (
      id, lesson_id, activity_id, student_id, sense_id, skill, response_type, prompt_snapshot, answer,
      used_hint, saw_solution, outcome, error_type, feedback, revealed, source, counts_toward_review,
      schedule_applied, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'study', 1, 1, ?)`,
    randomUUID(),
    input.lessonId ?? null,
    input.activityId ?? `history-${input.senseId}-${input.date}`,
    input.studentId,
    input.senseId,
    input.skill,
    input.responseType ?? (input.kind === "introduce" ? "seen" : "typed"),
    "{}",
    input.answer ?? "",
    input.usedHint ? 1 : 0,
    input.revealed ? 1 : 0,
    outcome,
    input.errorType ?? "",
    input.feedback ?? "",
    input.revealed ? 1 : 0,
    stamp(input.date),
  );
}

function insertSampleSets(classroomId: string) {
  const foundation = insertCollection(classroomId, "foundation", "Bộ mẫu · Từ để hiểu đề");
  const school = insertCollection(classroomId, "foundation", "Bộ mẫu · Ở trường");
  const sample = insertCollection(classroomId, "sample", "Bộ mẫu");
  for (const word of foundationWords) insertSense(classroomId, foundation, word, "sample");
  for (const word of schoolWords) insertSense(classroomId, school, word, "sample");
  for (const word of demoWords) insertSense(classroomId, sample, word, "sample");
}

export function seedDemo() {
  const now = new Date().toISOString();
  const today = zonedDate("Asia/Ho_Chi_Minh");
  const day = (offset: number) => addDays(today, offset);
  const tutorId = "user_tutor";
  const studentId = "user_student";
  const classroomId = "class_demo";
  run(
    "INSERT INTO users (id, email, password_hash, display_name, role, created_at) VALUES (?, ?, ?, ?, 'tutor', ?)",
    tutorId,
    DEMO_TUTOR.email,
    hashPassword(DEMO_TUTOR.password),
    DEMO_TUTOR.name,
    now,
  );
  run(
    "INSERT INTO users (id, email, password_hash, display_name, role, created_at) VALUES (?, ?, ?, ?, 'student', ?)",
    studentId,
    DEMO_STUDENT.email,
    hashPassword(DEMO_STUDENT.password),
    DEMO_STUDENT.name,
    now,
  );
  run(
    `INSERT INTO classrooms (
      id, name, timezone, words_per_session, session_minutes, review_intervals, survey_enabled, created_at
    ) VALUES (?, 'Lớp của em', 'Asia/Ho_Chi_Minh', 4, 12, '1,3,7,14,30', 0, ?)`,
    classroomId,
    now,
  );
  run("INSERT INTO memberships (classroom_id, user_id, role) VALUES (?, ?, 'tutor')", classroomId, tutorId);
  run("INSERT INTO memberships (classroom_id, user_id, role) VALUES (?, ?, 'student')", classroomId, studentId);
  insertSampleSets(classroomId);

  const learned = ["return", "improve", "environment", "interested", "bring", "join"].map(
    (key) => demoWords.find((word) => word.key === key)!,
  );
  const past = insertLesson({
    classroomId,
    tutorId,
    title: "Sở thích và môi trường",
    message: "Em thử đặt một câu về sở thích của mình.",
    availableOn: day(-8),
    status: "submitted",
    words: learned,
  });
  run("UPDATE lessons SET submitted_at = ? WHERE id = ?", stamp(day(-6)), past.lessonId);

  for (const key of ["return", "improve", "bring"]) {
    const senseId = senseKey(key);
    const word = demoWords.find((item) => item.key === key)!;
    record({ studentId, senseId, skill: "recall", date: day(-20), kind: "introduce", lessonId: past.lessonId });
    record({
      studentId,
      senseId,
      skill: "recall",
      date: day(-12),
      kind: "correct",
      lessonId: past.lessonId,
      answer: word.lemma,
      feedback: "Đúng rồi.",
    });
    record({
      studentId,
      senseId,
      skill: "recall",
      date: day(-11),
      kind: "correct",
      lessonId: past.lessonId,
      answer: word.lemma,
      feedback: "Đúng rồi.",
    });
    record({
      studentId,
      senseId,
      skill: "recall",
      date: day(-8),
      kind: "correct",
      lessonId: past.lessonId,
      answer: word.lemma,
      feedback: "Đúng rồi.",
    });
  }

  const environmentWord = demoWords.find((word) => word.key === "environment")!;
  const environmentRecall = buildReviewStep(draft(environmentWord, "environment"), "recall");
  record({ studentId, senseId: senseKey("environment"), skill: "recall", date: day(-18), kind: "introduce", lessonId: past.lessonId });
  const spelled = gradeActivity("enviroment", environmentRecall.activity);
  record({
    studentId,
    senseId: senseKey("environment"),
    skill: "recall",
    date: day(-10),
    kind: "again",
    lessonId: past.lessonId,
    activityId: environmentRecall.activity.id,
    answer: "enviroment",
    feedback: spelled.feedback,
    errorType: "spelling",
    revealed: true,
  });

  record({ studentId, senseId: senseKey("join"), skill: "recall", date: day(-18), kind: "introduce", lessonId: past.lessonId });
  record({
    studentId,
    senseId: senseKey("join"),
    skill: "recall",
    date: day(-10),
    kind: "hinted",
    lessonId: past.lessonId,
    answer: "join",
    feedback: "Đúng sau gợi ý.",
    usedHint: true,
  });

  record({ studentId, senseId: senseKey("interested"), skill: "recall", date: day(-18), kind: "introduce", lessonId: past.lessonId });
  const writeStep = past.steps.find((step) => step.activity.id === "apply-interested");
  const written = finalizeGrade(gradeActivity("I'm interested on music.", writeStep!.activity), {
    usedHint: false,
    unknown: false,
    previouslyRevealed: false,
    speechUnavailable: false,
  });
  const attemptId = randomUUID();
  touchSkill(studentId, senseKey("interested"), "use", day(-6), "again", intervals);
  run(
    `INSERT INTO attempts (
      id, lesson_id, lesson_item_id, activity_id, student_id, sense_id, skill, response_type, prompt_snapshot,
      answer, outcome, error_type, word_use, feedback, revealed, source, counts_toward_review, schedule_applied, created_at
    ) VALUES (?, ?, ?, 'apply-interested', ?, ?, 'use', 'sentence', ?, ?, ?, ?, ?, ?, 1, 'study', 1, 1, ?)`,
    attemptId,
    past.lessonId,
    writeStep?.lessonItemId ?? null,
    studentId,
    senseKey("interested"),
    JSON.stringify(writeStep?.activity ?? {}),
    "I'm interested on music.",
    written.outcome,
    written.errorType ?? "",
    written.wordUse ?? "",
    written.feedback,
    stamp(day(-6)),
  );

  const threadId = randomUUID();
  run(
    `INSERT INTO threads (
      id, classroom_id, lesson_id, sense_id, attempt_id, student_id, status, reason, context_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'open', 'why_wrong', ?, ?, ?)`,
    threadId,
    classroomId,
    past.lessonId,
    senseKey("interested"),
    attemptId,
    studentId,
    JSON.stringify({
      lemma: "be interested in",
      meaningVi: "thích, có hứng thú với",
      prompt: "Viết một câu với be interested in về một sở thích.",
      answer: "I'm interested on music.",
      feedback: written.feedback,
    }),
    stamp(day(-6)),
    stamp(day(-6)),
  );
  run(
    "INSERT INTO messages (id, thread_id, sender_id, body, kind, created_at) VALUES (?, ?, ?, ?, 'text', ?)",
    randomUUID(),
    threadId,
    studentId,
    "Vì sao câu này sai? Em viết I'm interested on music.",
    stamp(day(-6)),
  );
  run(
    `INSERT INTO notifications (
      id, user_id, classroom_id, type, title, body, href, thread_id, lesson_id, dedupe_key, created_at
    ) VALUES (?, ?, ?, 'question_new', 'Câu hỏi mới', ?, ?, ?, ?, ?, ?)`,
    randomUUID(),
    tutorId,
    classroomId,
    "Em hỏi về be interested in.",
    `/kem/cau-hoi/${threadId}`,
    threadId,
    past.lessonId,
    `thread:${threadId}`,
    stamp(day(-6)),
  );

  const todayWords = ["borrow", "lend", "prepare", "take-part"].map((key) => demoWords.find((word) => word.key === key)!);
  const todayLesson = insertLesson({
    classroomId,
    tutorId,
    title: "Ai mượn, ai cho mượn",
    message: "Hôm nay em để ý ai mượn và ai cho mượn nhé.",
    availableOn: today,
    status: "assigned",
    words: todayWords,
  });
  run(
    `INSERT INTO notifications (
      id, user_id, classroom_id, type, title, body, href, lesson_id, dedupe_key, created_at
    ) VALUES (?, ?, ?, 'lesson_new', 'Bài mới', ?, '/hoc', ?, ?, ?)`,
    randomUUID(),
    studentId,
    classroomId,
    "Ai mượn, ai cho mượn",
    todayLesson.lessonId,
    `lesson:${todayLesson.lessonId}`,
    now,
  );

  insertLesson({
    classroomId,
    tutorId,
    title: "Mang vở và câu lạc bộ",
    message: "Ngày mai em ôn hai từ này trước giờ kiểm tra.",
    availableOn: day(1),
    status: "scheduled",
    words: ["bring", "join"].map((key) => demoWords.find((word) => word.key === key)!),
  });

  const draftId = randomUUID();
  run(
    `INSERT INTO lessons (
      id, classroom_id, title, message, unit_name, goal, available_on, status, kind, created_by, created_at, updated_at
    ) VALUES (?, ?, 'Nháp Unit mới', 'Bản nháp chưa giao.', 'Unit mới', 'Đọc hiểu', ?, 'draft', 'lesson', ?, ?, ?)`,
    draftId,
    classroomId,
    today,
    tutorId,
    now,
    now,
  );
  const draftRows = [
    ["describe", "", "Describe your best friend.", ""],
    [
      "compare",
      "so sánh",
      "The essay asks us to compare life in the city with life in the countryside, then explain which place helps students study better.",
      "Ví dụ dài để kiểm tra cách xuống dòng.",
    ],
    ["borrow", "mượn", "Can I borrow your pen?", ""],
  ];
  draftRows.forEach((row, position) => {
    run(
      `INSERT INTO lesson_items (id, lesson_id, position, lemma, meaning_vi, example_en, note)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      randomUUID(),
      draftId,
      position,
      row[0],
      row[1],
      row[2],
      row[3],
    );
  });

  run(
    "INSERT INTO suggestions (id, classroom_id, student_id, lemma, sentence, status, created_at) VALUES (?, ?, ?, 'recommend', ?, 'pending', ?)",
    randomUUID(),
    classroomId,
    studentId,
    "The teacher asked us to recommend a book.",
    now,
  );
  run(
    "INSERT INTO encounters (id, classroom_id, sense_id, lemma, sentence, created_by, created_at) VALUES (?, ?, ?, 'be interested in', ?, ?, ?)",
    randomUUID(),
    classroomId,
    senseKey("interested"),
    "I'm interested on music.",
    studentId,
    stamp(day(-6)),
  );

  const users = one("SELECT count(*) AS n FROM users")?.n;
  console.log(`Đã tạo lớp mẫu với ${users} tài khoản.`);
  console.log(`Người kèm: ${DEMO_TUTOR.email} / ${DEMO_TUTOR.password}`);
  console.log(`Học sinh: ${DEMO_STUDENT.email} / ${DEMO_STUDENT.password}`);
}

export function seedEmpty() {
  const now = new Date().toISOString();
  const tutorId = randomUUID();
  const studentId = randomUUID();
  const classroomId = randomUUID();
  run(
    "INSERT INTO users (id, email, password_hash, display_name, role, created_at) VALUES (?, 'bin@goctu.local', ?, 'Bin', 'tutor', ?)",
    tutorId,
    hashPassword("Bin123456"),
    now,
  );
  run(
    "INSERT INTO users (id, email, password_hash, display_name, role, created_at) VALUES (?, 'tho@goctu.local', ?, 'Thỏ', 'student', ?)",
    studentId,
    hashPassword("Tho123456"),
    now,
  );
  run(
    `INSERT INTO classrooms (
      id, name, timezone, words_per_session, review_intervals, tutor_self, student_self,
      tutor_calls_student, student_calls_tutor, survey_enabled, created_at
    ) VALUES (?, 'Lớp của Thỏ', 'Asia/Ho_Chi_Minh', 4, '1,3,7,14,30', 'Bin', 'Thỏ', 'Thỏ', 'Bin', 0, ?)`,
    classroomId,
    now,
  );
  run("INSERT INTO memberships (classroom_id, user_id, role) VALUES (?, ?, 'tutor')", classroomId, tutorId);
  run("INSERT INTO memberships (classroom_id, user_id, role) VALUES (?, ?, 'student')", classroomId, studentId);
  const bookId = insertCollection(classroomId, "book", "Ở trường");
  const words: CatalogWord[] = [
    {
      key: "arrive",
      lemma: "arrive",
      pos: "động từ",
      meaningVi: "đến nơi",
      exampleEn: "I arrive at school at 7.",
      exampleVi: "Mình đến trường lúc 7 giờ.",
      collocation: "arrive at school",
    },
    {
      key: "forget",
      lemma: "forget",
      pos: "động từ",
      meaningVi: "quên",
      exampleEn: "Don't forget your notebook.",
      exampleVi: "Đừng quên vở nhé.",
      collocation: "forget something",
    },
    {
      key: "remember",
      lemma: "remember",
      pos: "động từ",
      meaningVi: "nhớ",
      exampleEn: "Please remember the new words.",
      exampleVi: "Hãy nhớ các từ mới.",
      collocation: "remember something",
    },
    {
      key: "repeat",
      lemma: "repeat",
      pos: "động từ",
      meaningVi: "nhắc lại",
      exampleEn: "Can you repeat the question?",
      exampleVi: "Bạn nhắc lại câu hỏi được không?",
      collocation: "repeat the question",
    },
  ];
  for (const word of words) insertSense(classroomId, bookId, word, "manual");
  insertLesson({
    classroomId,
    tutorId,
    title: "Đi học",
    message: "Hôm nay học 4 từ hay gặp khi đi học. Đọc câu ví dụ, rồi thử gõ lại từ.",
    availableOn: zonedDate("Asia/Ho_Chi_Minh"),
    status: "assigned",
    words,
    goal: "Đặt câu",
  });
  console.log("Lớp trống đã sẵn sàng.");
  console.log("Bin / Bin123456");
  console.log("Thỏ / Tho123456");
}

export function seedIfEmpty() {
  const count = one("SELECT count(*) AS n FROM users");
  if ((count?.n ?? 0) > 0) return;
  seedEmpty();
}
