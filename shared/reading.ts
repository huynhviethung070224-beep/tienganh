import type { WordDraft } from "./types";

const bridges = [
  "After school I often think about this.",
  "It is a small part of my day, but it matters.",
  "I want to use the new words in a real situation.",
  "My notes from class help me remember the meaning.",
];

export function buildSamplePassage(topic: string, senses: WordDraft[]): {
  title: string;
  text: string;
  source: "sample";
  questions: { prompt: string; answers: string[]; lemma: string }[];
} {
  const picked = senses.filter((sense) => sense.exampleEn && sense.meaningVi).slice(0, 4);
  const sentences = picked.map((sense, index) => {
    const example = sense.exampleEn!.replace(/\s+/g, " ").trim();
    return `${bridges[index % bridges.length]} ${example}`;
  });
  const topicLine = `Today I am reading about ${topic}.`;
  let text = [topicLine, ...sentences].join(" ");
  const words = text.split(/\s+/);
  if (words.length < 50) {
    text += " I write one short sentence for each new word and say it again the next morning. This keeps the meaning close to the situation in class.";
  }
  if (text.split(/\s+/).length > 90) text = text.split(/\s+/).slice(0, 90).join(" ");
  const questions = picked.slice(0, 2).map((sense) => ({
    prompt: `Trong đoạn, từ “${sense.lemma}” đang được dùng với nghĩa nào?`,
    answers: [sense.meaningVi || ""],
    lemma: sense.lemma,
  }));
  const reuse = picked[0];
  if (reuse) {
    questions.push({
      prompt: `Viết một câu mới với “${reuse.lemma}”.`,
      answers: [reuse.lemma],
      lemma: reuse.lemma,
    });
  }
  return {
    title: `Đọc về ${topic}`,
    text,
    source: "sample",
    questions,
  };
}
