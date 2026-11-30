import type { Activity, Grade, Outcome } from "./types";

export function normalizeAnswer(input: string): string {
  return input
    .normalize("NFC")
    .replace(/[’‘]/g, "'")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/^[\s.,!?;:"“”]+|[\s.,!?;:"“”]+$/g, "")
    .toLowerCase();
}

export function spellingDiff(
  target: string,
  given: string,
): { target: string; index: number; letter: string } | null {
  if (!target || !given || target === given) return null;
  if (Math.abs(target.length - given.length) > 1) return null;
  if (target.length === given.length + 1) {
    for (let index = 0; index < target.length; index += 1) {
      if (target.slice(0, index) + target.slice(index + 1) === given) {
        return { target, index, letter: target[index] };
      }
    }
  }
  if (target.length === given.length) {
    let index = -1;
    for (let i = 0; i < target.length; i += 1) {
      if (target[i] !== given[i]) {
        if (index >= 0) return null;
        index = i;
      }
    }
    if (index >= 0) return { target, index, letter: target[index] };
  }
  return null;
}

function acceptedAnswers(activity: Activity): string[] {
  return [...(activity.answers ?? [])].map(normalizeAnswer).filter(Boolean);
}

function matchesAccepted(norm: string, activity: Activity): boolean {
  return acceptedAnswers(activity).includes(norm);
}

function phraseGap(raw: string, lemma: string): string | null {
  const escaped = lemma.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const shorter = lemma.split(" ").slice(0, -1).join(" ");
  if (!shorter) return null;
  if (normalizeAnswer(raw) === normalizeAnswer(shorter)) {
    return `Cụm đủ là ${lemma}.`;
  }
  const pattern = new RegExp(`\\b${escaped}\\b`, "i");
  if (!pattern.test(raw) && new RegExp(shorter, "i").test(raw)) return `Cụm đủ là ${lemma}.`;
  return null;
}

function tenseFeedback(raw: string, activity: Activity): Grade | null {
  const norm = normalizeAnswer(raw);
  if (!activity.pastForm || !activity.lemma) return null;
  if (!/\b(yesterday|last night|last week|ago)\b/.test(norm)) return null;
  const base = normalizeAnswer(activity.lemma);
  const past = normalizeAnswer(activity.pastForm);
  const hasBase = new RegExp(`\\b${base}\\b`).test(norm);
  const hasPast = new RegExp(`\\b${past}\\b`).test(norm);
  if (!hasBase || hasPast) return null;
  const match = raw.match(new RegExp(`\\b${base}\\b(?:\\s+\\S+){0,5}\\s+from\\s+\\S+`, "i"));
  const phrase = (match?.[0] ?? `${activity.lemma} ... from`).replace(/[.,!?]+$/, "");
  return {
    outcome: "again",
    errorType: "tense",
    wordUse: "correct",
    revealed: true,
    reveal: activity.pastForm,
    feedback: `Em dùng đúng cụm ${phrase}. Vì việc xảy ra hôm qua, đổi ${activity.lemma} thành ${activity.pastForm} nhé.`,
  };
}

function gradeWrite(raw: string, activity: Activity): Grade {
  const norm = normalizeAnswer(raw);
  if (!norm) {
    return { outcome: "again", feedback: "Em viết một câu rồi bấm Kiểm tra.", revealed: false };
  }
  const tense = tenseFeedback(raw, activity);
  if (tense) return tense;
  const forbidden = (activity.forbid ?? []).find((item) => norm.includes(normalizeAnswer(item.pattern)));
  if (forbidden) {
    return {
      outcome: "again",
      errorType: "collocation",
      feedback: forbidden.feedback,
      reveal: activity.solution,
      revealed: true,
      wordUse: "wrong",
    };
  }
  const includes = (activity.mustInclude ?? []).every((item) => norm.includes(normalizeAnswer(item)));
  if ((activity.mustInclude ?? []).length > 0 && includes) {
    return {
      outcome: "correct",
      feedback: activity.solution ? `Em dùng đúng ${activity.solution}.` : "Câu dùng đúng cụm cần học.",
      revealed: false,
      wordUse: "correct",
    };
  }
  return {
    outcome: "pending",
    feedback: "Câu đã gửi. Bin sẽ xem.",
    revealed: false,
  };
}

export function gradeActivity(raw: string, activity: Activity): Grade {
  const answer = raw ?? "";
  const norm = normalizeAnswer(answer);

  if (activity.type === "meet") {
    return { outcome: "seen", feedback: "Mình gặp từ này trước, rồi làm một câu ngắn.", revealed: false };
  }

  if (activity.type === "write") return gradeWrite(answer, activity);

  if (!norm) {
    return { outcome: "again", feedback: "Em nhập câu trả lời rồi bấm Kiểm tra.", revealed: false };
  }

  if (matchesAccepted(norm, activity)) {
    return {
      outcome: "correct",
      feedback: activity.type === "fill" ? `Đúng giới từ ${activity.solution}.` : "Đúng rồi.",
      revealed: false,
      wordUse: activity.type === "fill" ? "correct" : undefined,
    };
  }

  const confused = (activity.confusable ?? []).find((item) => normalizeAnswer(item.wrong) === norm);
  if (confused) {
    return {
      outcome: "again",
      errorType: activity.focus === "preposition" ? "preposition" : "direction",
      feedback: confused.explanation,
      reveal: activity.solution,
      revealed: true,
    };
  }

  if (activity.type === "fill" || activity.focus === "preposition") {
    return {
      outcome: "again",
      errorType: "preposition",
      feedback: activity.solution
        ? `${activity.lemma} đi với ${activity.solution}.`
        : "Giới từ này chưa đúng.",
      reveal: activity.solution,
      revealed: Boolean(activity.solution),
    };
  }

  const target = acceptedAnswers(activity)[0];
  if (target && (activity.type === "recall" || activity.type === "choose_word")) {
    const gap = phraseGap(answer, activity.answers?.[0] ?? activity.lemma);
    if (gap) {
      return {
        outcome: "again",
        errorType: "collocation",
        feedback: gap,
        reveal: activity.solution,
        revealed: true,
      };
    }
    const diff = spellingDiff(target, norm);
    if (diff && target.length === norm.length + 1) {
      return {
        outcome: "again",
        errorType: "spelling",
        feedback: `Chỉ thiếu chữ “${diff.letter}”. Em gõ lại ${activity.answers?.[0] ?? target} nhé.`,
        spelling: diff,
        reveal: activity.answers?.[0] ?? target,
        revealed: true,
      };
    }
    if (diff) {
      return {
        outcome: "again",
        errorType: "spelling",
        feedback: `Gần đúng chính tả. Em đối chiếu với ${activity.answers?.[0] ?? target}.`,
        spelling: diff,
        reveal: activity.answers?.[0] ?? target,
        revealed: true,
      };
    }
  }

  return {
    outcome: "again",
    errorType: activity.type === "listen_choose" ? "listening" : "meaning",
    feedback: "Chưa đúng. Em có thể bấm Gợi ý hoặc Em chưa biết.",
    revealed: false,
  };
}

export function finalizeGrade(
  grade: Grade,
  options: { usedHint: boolean; previouslyRevealed: boolean; unknown: boolean; speechUnavailable: boolean },
): Grade {
  if (options.speechUnavailable) {
    return {
      outcome: "unchecked",
      errorType: "listening",
      feedback: "Máy chưa có giọng tiếng Anh phù hợp. Kỹ năng nghe để ở trạng thái Chưa kiểm tra.",
      revealed: false,
    };
  }
  if (options.unknown) {
    const answer = grade.reveal;
    return {
      outcome: "unknown",
      feedback: answer ? `Đáp án là ${answer}. Mình học tiếp nhé.` : "Mình xem đáp án rồi học tiếp.",
      reveal: answer,
      revealed: true,
    };
  }
  let outcome: Outcome = grade.outcome;
  if (options.previouslyRevealed && (outcome === "correct" || outcome === "hinted")) {
    outcome = "practice";
  } else if (options.usedHint && outcome === "correct") {
    outcome = "hinted";
  }
  const feedback =
    outcome === "practice" ? `Đây là lượt luyện lại. ${grade.feedback}` : grade.feedback;
  return { ...grade, outcome, feedback };
}
