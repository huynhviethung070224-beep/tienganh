export type Role = "tutor" | "student";
export type Skill = "recognize" | "recall" | "listen" | "use";
export type ActivityType =
  | "meet"
  | "choose_meaning"
  | "recall"
  | "fill"
  | "choose_word"
  | "write"
  | "listen_choose";

export type Outcome =
  | "correct"
  | "hinted"
  | "again"
  | "unknown"
  | "practice"
  | "pending"
  | "unchecked"
  | "seen";

export type ErrorType =
  | "spelling"
  | "meaning"
  | "direction"
  | "collocation"
  | "preposition"
  | "tense"
  | "listening";

export type Activity = {
  id: string;
  type: ActivityType;
  skill: Skill;
  required: boolean;
  bucket: "review" | "new" | "apply" | "exam" | "survey" | "reading";
  prompt: string;
  detail?: string;
  lemma: string;
  pos?: string;
  meaningVi?: string;
  exampleEn?: string;
  exampleVi?: string;
  collocation?: string;
  note?: string;
  pronunciation?: string;
  choices?: string[];
  answers?: string[];
  hint?: string;
  solution?: string;
  listenText?: string;
  confusable?: { wrong: string; explanation: string }[];
  mustInclude?: string[];
  forbid?: { pattern: string; feedback: string }[];
  pastForm?: string;
  retryPrompt?: string;
  focus?: string;
  excluded?: boolean;
};

export type Step = {
  lessonItemId: string | null;
  senseId: string;
  activity: Activity;
};

export type WordDraft = {
  id?: string;
  senseId?: string | null;
  lemma: string;
  pos?: string;
  meaningVi?: string;
  exampleEn?: string;
  exampleVi?: string;
  collocation?: string;
  note?: string;
  pronunciation?: string;
  variants?: string[];
  pastForm?: string;
};

export type Voice = {
  tutorSelf: string;
  studentSelf: string;
  tutorCallsStudent: string;
  studentCallsTutor: string;
};

export type ReviewState = {
  step: number;
  dueOn: string;
  lastPromotedOn: string | null;
  lastContactOn: string | null;
  independentAttempts: number;
};

export type ReviewKind =
  | "introduce"
  | "correct"
  | "hinted"
  | "again"
  | "unknown"
  | "practice"
  | "pending"
  | "unchecked";

export type Grade = {
  outcome: Outcome;
  errorType?: ErrorType;
  feedback: string;
  reveal?: string;
  spelling?: { target: string; index: number; letter: string };
  wordUse?: "correct" | "wrong";
  revealed: boolean;
};

export type ParsedRow = {
  lemma: string;
  meaningVi: string;
  exampleEn: string;
  note: string;
  warnings: string[];
};
