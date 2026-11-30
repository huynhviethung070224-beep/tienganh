import { describe, expect, test } from "vitest";
import { buildLessonSteps } from "../shared/activities";
import { finalizeGrade, gradeActivity, normalizeAnswer } from "../shared/grade";
import { parseWordList } from "../shared/parseWords";
import { isFirm, retentionSeven, type RetentionAttempt } from "../shared/retention";
import { applyReview, DEFAULT_INTERVALS } from "../shared/review";
import { estimateMinutes } from "../shared/time";
import type { Activity, WordDraft } from "../shared/types";

const intervals = DEFAULT_INTERVALS;

function recall(answers: string[], extra: Partial<Activity> = {}): Activity {
  return {
    id: "recall",
    type: "recall",
    skill: "recall",
    required: true,
    bucket: "new",
    prompt: "môi trường",
    lemma: answers[0],
    answers,
    solution: answers[0],
    ...extra,
  };
}

describe("lịch ôn", () => {
  test("tự nhớ đúng lần đầu hẹn ngày hôm sau, lần sau cách 3 ngày", () => {
    let state = applyReview(null, { date: "2026-11-30", kind: "correct" }, intervals);
    expect(state.dueOn).toBe("2026-12-01");
    expect(state.step).toBe(1);
    state = applyReview(state, { date: "2026-12-01", kind: "correct" }, intervals);
    expect(state.dueOn).toBe("2026-12-04");
    expect(state.step).toBe(2);
  });

  test("sai, gợi ý và luyện lại cùng ngày không tăng bậc thêm", () => {
    let state = applyReview({ step: 2, dueOn: "2026-12-01", lastPromotedOn: null, lastContactOn: null, independentAttempts: 2 }, { date: "2026-12-01", kind: "correct" }, intervals);
    expect(state.step).toBe(3);
    state = applyReview(state, { date: "2026-12-01", kind: "correct" }, intervals);
    expect(state.step).toBe(3);
    state = applyReview(state, { date: "2026-12-01", kind: "practice" }, intervals);
    expect(state.step).toBe(3);
    state = applyReview(state, { date: "2026-12-02", kind: "again" }, intervals);
    expect(state.step).toBe(0);
    expect(state.dueOn).toBe("2026-12-03");
    state = applyReview(state, { date: "2026-12-03", kind: "hinted" }, intervals);
    expect(state.step).toBe(0);
    expect(state.dueOn).toBe("2026-12-04");
  });
});

describe("chấm đáp án", () => {
  test("enviroment chỉ ra chữ n bị thiếu", () => {
    const grade = gradeActivity("enviroment", recall(["environment"]));
    expect(grade.errorType).toBe("spelling");
    expect(grade.feedback).toContain("n");
    expect(grade.feedback).toContain("environment");
    expect(grade.spelling?.index).toBe("environment".indexOf("n", 4));
  });

  test("colour được tính đúng khi đã duyệt biến thể", () => {
    const grade = gradeActivity("colour", recall(["color", "colour"]));
    expect(grade.outcome).toBe("correct");
  });

  test("borrow và lend giải thích chiều của hành động", () => {
    const grade = gradeActivity("lend", recall(["borrow"], {
      lemma: "borrow",
      confusable: [{ wrong: "lend", explanation: "Người nhận được đồ là người borrow." }],
    }));
    expect(grade.errorType).toBe("direction");
    expect(grade.feedback).toContain("borrow");
  });

  test("câu quá khứ giữ cụm đúng và nhắc thì", () => {
    const grade = gradeActivity("Yesterday I borrow a book from Mai", {
      id: "write",
      type: "write",
      skill: "use",
      required: true,
      bucket: "apply",
      prompt: "Viết câu",
      lemma: "borrow",
      pastForm: "borrowed",
      mustInclude: ["borrow"],
    });
    expect(grade.errorType).toBe("tense");
    expect(grade.wordUse).toBe("correct");
    expect(grade.feedback).toContain("borrow a book from Mai");
    expect(grade.feedback).toContain("borrowed");
  });

  test("sửa sau khi đã xem đáp án là luyện lại", () => {
    const first = finalizeGrade(gradeActivity("enviroment", recall(["environment"])), {
      usedHint: false,
      previouslyRevealed: false,
      unknown: false,
      speechUnavailable: false,
    });
    expect(first.revealed).toBe(true);
    const second = finalizeGrade({ outcome: "correct", feedback: "Đúng rồi.", revealed: false }, {
      usedHint: false,
      previouslyRevealed: true,
      unknown: false,
      speechUnavailable: false,
    });
    expect(second.outcome).toBe("practice");
  });

  test("đúng sau gợi ý không thành tự trả lời đúng", () => {
    const grade = finalizeGrade({ outcome: "correct", feedback: "Đúng rồi.", revealed: false }, {
      usedHint: true,
      previouslyRevealed: false,
      unknown: false,
      speechUnavailable: false,
    });
    expect(grade.outcome).toBe("hinted");
  });
});

describe("tự nhớ sau 7 ngày", () => {
  test("12/16 và mẫu số 0", () => {
    const attempts: RetentionAttempt[] = [];
    for (let index = 0; index < 16; index += 1) {
      const senseId = `s${index}`;
      attempts.push({
        senseId,
        skill: "recall",
        responseType: "seen",
        date: "2026-11-01",
        outcome: "seen",
        usedHint: false,
        sawSolution: false,
        excluded: false,
        counts: true,
      });
      attempts.push({
        senseId,
        skill: "recall",
        responseType: "typed",
        date: "2026-11-10",
        outcome: index < 12 ? "correct" : "hinted",
        usedHint: index >= 12,
        sawSolution: false,
        excluded: false,
        counts: true,
      });
    }
    const report = retentionSeven(attempts, { from: "2026-11-01", to: "2026-11-30" });
    expect(report.text).toBe("12/16");
    expect(report.correct).toBe(12);
    expect(retentionSeven([], { from: "2026-11-01", to: "2026-11-30" }).text).toBe("Chưa đủ dữ liệu");
  });

  test("gợi ý nằm ở mẫu số nhưng không được tính tự nhớ đúng", () => {
    const report = retentionSeven([
      { senseId: "a", skill: "recall", responseType: "seen", date: "2026-11-01", outcome: "seen", usedHint: false, sawSolution: false, excluded: false, counts: true },
      { senseId: "a", skill: "recall", responseType: "typed", date: "2026-11-10", outcome: "hinted", usedHint: true, sawSolution: false, excluded: false, counts: true },
    ]);
    expect(report.text).toBe("0/1");
    expect(report.items[0].correct).toBe(false);
  });

  test("tự nhớ vững cần hai ngày và một khoảng 7 ngày", () => {
    const attempts: RetentionAttempt[] = [
      { senseId: "a", skill: "recall", responseType: "typed", date: "2026-11-01", outcome: "correct", usedHint: false, sawSolution: false, excluded: false, counts: true },
      { senseId: "a", skill: "recall", responseType: "typed", date: "2026-11-02", outcome: "correct", usedHint: false, sawSolution: false, excluded: false, counts: true },
    ];
    expect(isFirm(attempts, "recall")).toBe(false);
    attempts.push({ senseId: "a", skill: "recall", responseType: "typed", date: "2026-11-10", outcome: "correct", usedHint: false, sawSolution: false, excluded: false, counts: true });
    expect(isFirm(attempts, "recall")).toBe(true);
  });
});

describe("nhập danh sách từ", () => {
  test("giữ cụm nhiều từ và dấu phẩy trong ngoặc kép", () => {
    const lines = parseWordList("take part in");
    expect(lines.rows[0].lemma).toBe("take part in");
    const table = parseWordList('borrow | mượn | Can I borrow your pen?\n"take part in","tham gia","I want to take part in the school play.","cụm, có phẩy"');
    expect(table.rows[0].lemma).toBe("borrow");
    expect(table.rows[0].meaningVi).toBe("mượn");
    const csv = parseWordList('"take part in","tham gia","I want to take part in the school play.","cụm, có phẩy"');
    expect(csv.rows[0].lemma).toBe("take part in");
    expect(csv.rows[0].note).toContain("phẩy");
    expect(normalizeAnswer("  Nguyễn  ")).toBe("nguyễn");
  });

  test("bài mẫu có borrow, lend và cụm", () => {
    const items: WordDraft[] = [
      { lemma: "borrow", meaningVi: "mượn", senseId: "b" },
      { lemma: "lend", meaningVi: "cho mượn", senseId: "l" },
      { lemma: "prepare for", meaningVi: "chuẩn bị cho", senseId: "p" },
      { lemma: "take part in", meaningVi: "tham gia", senseId: "t" },
    ];
    const steps = buildLessonSteps(items, items.map((item) => ({ ...item, id: item.senseId || "" })));
    expect(steps.some((step) => step.activity.answers?.includes("take part in"))).toBe(true);
    expect(steps.some((step) => step.activity.prompt.includes("___"))).toBe(true);
    expect(steps.some((step) => step.activity.prompt.includes("bike"))).toBe(true);
    expect(estimateMinutes(4, 6, 2)).toBe(12);
  });
});
