import type { Voice } from "./types";

export const DEFAULT_VOICE: Voice = {
  tutorSelf: "Anh",
  studentSelf: "Em",
  tutorCallsStudent: "em",
  studentCallsTutor: "anh",
};

export function clean(value: string | null | undefined): string {
  return (value ?? "").trim();
}

export function repliedLine(voice: Voice): string {
  const self = clean(voice.tutorSelf);
  const student = clean(voice.tutorCallsStudent);
  if (!self || !student) return "Đã có trả lời";
  return `${self} đã trả lời ${student}`;
}

export function studentGreeting(voice: Voice): string {
  const self = clean(voice.studentSelf);
  if (!self) return "Chào bạn";
  return `Chào ${self.toLocaleLowerCase("vi-VN")}`;
}

export function messageFromLabel(voice: Voice): string {
  const tutor = clean(voice.studentCallsTutor);
  if (!tutor) return "Lời nhắn";
  return `Lời nhắn của ${tutor}`;
}

export function skillLabel(skill: string): string {
  if (skill === "recognize") return "Chọn nghĩa";
  if (skill === "recall") return "Gõ từ";
  if (skill === "listen") return "Nghe";
  if (skill === "use") return "Đặt câu";
  return skill;
}

export function firmLabel(skill: string): string {
  if (skill === "recognize") return "Nhận ra nghĩa";
  if (skill === "recall") return "Nhớ chắc";
  if (skill === "listen") return "Nghe được";
  return "Đặt câu được";
}

export function outcomeLabel(outcome: string): string {
  if (outcome === "correct") return "Đúng";
  if (outcome === "hinted") return "Đúng nhờ gợi ý";
  if (outcome === "practice") return "Làm lại cho nhớ";
  if (outcome === "pending") return "Chờ Bin xem";
  if (outcome === "unchecked") return "Máy chưa nghe được";
  if (outcome === "seen") return "Đã xem";
  return "Chưa đúng";
}

export function errorLabel(error: string): string {
  const labels: Record<string, string> = {
    spelling: "Chính tả",
    meaning: "Nghĩa",
    direction: "Chiều của hành động",
    collocation: "Cụm từ",
    preposition: "Giới từ",
    tense: "Thì",
    listening: "Chưa nghe ra",
  };
  return labels[error] ?? error;
}
