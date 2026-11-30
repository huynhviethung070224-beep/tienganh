import type { Activity, Step, WordDraft } from "./types";

export type BankSense = WordDraft & { id: string };

function hash(value: string): number {
  let h = 0;
  for (const char of value) h = Math.imul(31, h) + char.charCodeAt(0) | 0;
  return h;
}

function shuffle<T>(items: T[], seed: string): T[] {
  const copy = [...items];
  let state = hash(seed) || 1;
  for (let index = copy.length - 1; index > 0; index -= 1) {
    state = Math.imul(state, 1664525) + 1013904223 | 0;
    const swap = Math.abs(state) % (index + 1);
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

function slug(lemma: string, index: number): string {
  const base = lemma.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "tu";
  return `${base}-${index}`;
}

function choicesFor(meaning: string, bank: BankSense[], seed: string): string[] {
  const pool = bank
    .map((sense) => sense.meaningVi?.trim() ?? "")
    .filter((item) => item && item.toLowerCase() !== meaning.toLowerCase());
  const unique = [...new Set(pool)];
  const picked = shuffle(unique, seed).slice(0, 3);
  while (picked.length < 3) picked.push(["một việc khác", "một nơi chốn", "một người bạn"][picked.length]);
  return shuffle([meaning, ...picked.slice(0, 3)], seed);
}

function meet(item: WordDraft, id: string, bucket: Activity["bucket"]): Activity {
  return {
    id,
    type: "meet",
    skill: "recognize",
    required: bucket === "new",
    bucket,
    prompt: item.lemma,
    lemma: item.lemma,
    pos: item.pos,
    meaningVi: item.meaningVi,
    exampleEn: item.exampleEn,
    exampleVi: item.exampleVi,
    collocation: item.collocation,
    note: item.note,
    pronunciation: item.pronunciation,
    solution: item.meaningVi,
  };
}

function choose(item: WordDraft, bank: BankSense[], id: string, bucket: Activity["bucket"], required: boolean): Activity {
  const meaning = item.meaningVi?.trim() || "";
  return {
    id,
    type: "choose_meaning",
    skill: "recognize",
    required,
    bucket,
    prompt: item.lemma,
    detail: "Chọn nghĩa đúng.",
    lemma: item.lemma,
    meaningVi: meaning,
    choices: choicesFor(meaning, bank, id),
    answers: [meaning],
    hint: meaning ? `Nghĩa này là một ${item.pos || "từ"} em vừa gặp.` : undefined,
    solution: meaning,
    confusable: confusableMeanings(item),
  };
}

function recall(item: WordDraft, id: string, bucket: Activity["bucket"], required: boolean, prompt?: string): Activity {
  const answers = [item.lemma, ...(item.variants ?? [])];
  return {
    id,
    type: "recall",
    skill: "recall",
    required,
    bucket,
    prompt: prompt || item.meaningVi || item.lemma,
    detail: "Gõ tiếng Anh. Bấm Gợi ý nếu cần.",
    lemma: item.lemma,
    meaningVi: item.meaningVi,
    answers,
    hint: `Bắt đầu bằng “${item.lemma.slice(0, 1)}”.`,
    solution: item.lemma,
    confusable: confusableLemmas(item),
  };
}

function confusableLemmas(item: WordDraft): Activity["confusable"] {
  const lemma = item.lemma.toLowerCase();
  if (lemma === "borrow") {
    return [{
      wrong: "lend",
      explanation:
        "Người nhận được đồ là người borrow. Người đưa đồ cho người khác là người lend. Câu này em là người mượn, nên dùng borrow.",
    }];
  }
  if (lemma === "lend") {
    return [{
      wrong: "borrow",
      explanation:
        "Mai là người đưa xe. Người đưa cho người khác mượn dùng lend. borrow là khi chính mình xin được mượn.",
    }];
  }
  return [];
}

function confusableMeanings(item: WordDraft): Activity["confusable"] {
  const lemma = item.lemma.toLowerCase();
  if (lemma === "borrow") {
    return [{
      wrong: "cho mượn",
      explanation: "borrow là mượn, tức là mình nhận được đồ. cho mượn là lend, khi mình đưa đồ cho người khác.",
    }];
  }
  if (lemma === "lend") {
    return [{
      wrong: "mượn",
      explanation: "lend là cho mượn. mượn là borrow, khi mình là người nhận đồ.",
    }];
  }
  return [];
}

function specials(items: WordDraft[]): Step[] {
  const steps: Step[] = [];
  const borrow = items.find((item) => item.lemma.toLowerCase() === "borrow");
  const lend = items.find((item) => item.lemma.toLowerCase() === "lend");
  if (borrow) {
    steps.push({
      lessonItemId: null,
      senseId: borrow.senseId || "",
      activity: {
        id: "apply-borrow-from",
        type: "fill",
        skill: "use",
        required: true,
        bucket: "apply",
        prompt: "I borrowed the book ___ Lan.",
        detail: "Điền từ còn thiếu.",
        lemma: "borrow",
        focus: "preposition",
        answers: ["from"],
        hint: "borrow something from someone.",
        solution: "from",
        collocation: "borrow something from someone",
        retryPrompt: "Nam wants to borrow a ruler ___ his friend.",
        confusable: [{
          wrong: "to",
          explanation: "borrow đi với from. Em mượn từ ai thì dùng from.",
        }],
      },
    });
  }
  if (lend) {
    steps.push({
      lessonItemId: null,
      senseId: lend.senseId || "",
      activity: {
        id: "apply-lend-bike",
        type: "choose_word",
        skill: "use",
        required: true,
        bucket: "apply",
        prompt: "Mai agreed to ___ me her bike.",
        detail: "Chọn từ đúng.",
        lemma: "lend",
        choices: ["borrow", "lend"],
        answers: ["lend"],
        hint: "Ai là người đưa xe cho người kia?",
        solution: "lend",
        confusable: confusableLemmas(lend),
      },
    });
  }
  const interested = items.find((item) => item.lemma.toLowerCase() === "be interested in");
  if (interested) {
    steps.push({
      lessonItemId: null,
      senseId: interested.senseId || "",
      activity: {
        id: "apply-interested",
        type: "write",
        skill: "use",
        required: true,
        bucket: "apply",
        prompt: "Viết một câu với be interested in về một sở thích.",
        lemma: "be interested in",
        mustInclude: ["interested in"],
        forbid: [{
          pattern: "interested on",
          feedback: "Mình dùng interested in nhé. Em thử đổi sang một sở thích khác xem.",
        }],
        hint: "interested in + sở thích.",
        solution: "interested in",
        pastForm: undefined,
      },
    });
  }
  return steps;
}

export function buildLessonSteps(items: WordDraft[], bank: BankSense[]): Step[] {
  const steps: Step[] = [];
  items.forEach((item, index) => {
    const key = slug(item.lemma, index);
    const senseId = item.senseId || "";
    const phrase = item.lemma.trim().includes(" ");
    steps.push({ lessonItemId: item.id ?? null, senseId, activity: meet(item, `${key}-meet`, "new") });
    steps.push({
      lessonItemId: item.id ?? null,
      senseId,
      activity: phrase
        ? recall(item, `${key}-recall`, "new", true)
        : choose(item, bank, `${key}-choose`, "new", true),
    });
  });
  for (const step of specials(items)) {
    if (!step.senseId) {
      const match = items.find((item) => item.lemma.toLowerCase() === step.activity.lemma.toLowerCase());
      step.senseId = match?.senseId || "";
    }
    steps.push(step);
  }
  return steps.filter((step) => {
    if (step.activity.type === "write" || step.activity.type === "listen_choose") return true;
    if (step.activity.type === "meet") return Boolean(step.activity.meaningVi);
    return Boolean(step.activity.answers?.length);
  });
}

export function progressLabel(steps: Step[], cursor: number): string {
  if (cursor >= steps.length) return "Hết câu hỏi";
  const step = steps[cursor];
  const same = steps.filter((item) => item.activity.bucket === step.activity.bucket);
  const senses = [...new Set(same.map((item) => item.senseId || item.activity.lemma))];
  const position = Math.max(1, senses.indexOf(step.senseId || step.activity.lemma) + 1);
  if (step.activity.bucket === "review") return `Ôn từ ${position}/${senses.length}`;
  if (step.activity.bucket === "apply") return `Đặt câu ${position}/${senses.length}`;
  if (step.activity.bucket === "new") return `Từ mới ${position}/${senses.length}`;
  return `Câu ${cursor + 1}/${steps.length}`;
}

export function buildReviewStep(item: WordDraft, skill: Activity["skill"]): Step {
  const id = `review-${slug(item.lemma, 0)}-${skill}`;
  if (skill === "use" && item.collocation?.includes("from")) {
    return specials([item])[0];
  }
  if (skill === "recognize") {
    return { lessonItemId: null, senseId: item.senseId || "", activity: choose(item, [item as BankSense], id, "review", false) };
  }
  if (skill === "listen") {
    return {
      lessonItemId: null,
      senseId: item.senseId || "",
      activity: {
        id,
        type: "listen_choose",
        skill: "listen",
        required: false,
        bucket: "review",
        prompt: "Nghe rồi chọn nghĩa.",
        lemma: item.lemma,
        listenText: item.exampleEn || item.lemma,
        choices: choicesFor(item.meaningVi || "", [item as BankSense], id),
        answers: [item.meaningVi || ""],
        solution: item.meaningVi,
      },
    };
  }
  return { lessonItemId: null, senseId: item.senseId || "", activity: recall(item, id, "review", false) };
}

export function responseType(activity: Activity): string {
  if (activity.type === "meet") return "seen";
  if (activity.type === "write") return "sentence";
  if (activity.type === "recall" || activity.type === "fill") return "typed";
  if (activity.type === "listen_choose") return "listen";
  return "choice";
}

export function countsFor(newCountItems: number, steps: Step[]) {
  return {
    newCount: newCountItems,
    applyCount: steps.filter((step) => step.activity.bucket === "apply").length,
    reviewCount: steps.filter((step) => step.activity.bucket === "review").length,
  };
}
