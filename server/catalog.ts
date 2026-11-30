export type CatalogWord = {
  key: string;
  lemma: string;
  pos: string;
  meaningVi: string;
  exampleEn: string;
  exampleVi: string;
  collocation?: string;
  note?: string;
  pronunciation?: string;
  pastForm?: string;
  variants?: string[];
};

export const DEMO_TUTOR = {
  email: "anh@goctu.local",
  password: "GocTu2026!",
  name: "Hưng",
};

export const DEMO_STUDENT = {
  email: "em@goctu.local",
  password: "GocTu2026!",
  name: "Em",
};

export const foundationWords: CatalogWord[] = [
  ["choose", "động từ", "chọn", "Please choose the correct answer.", "Hãy chọn đáp án đúng.", "choose the correct answer"],
  ["complete", "động từ", "hoàn thành", "Complete the sentence with one word.", "Hoàn thành câu bằng một từ.", "complete the sentence"],
  ["describe", "động từ", "miêu tả", "Describe your best friend.", "Hãy miêu tả bạn thân của em.", "describe someone"],
  ["compare", "động từ", "so sánh", "Compare the two pictures.", "Hãy so sánh hai bức tranh.", "compare A with B"],
  ["explain", "động từ", "giải thích", "Explain your answer in one sentence.", "Hãy giải thích câu trả lời bằng một câu.", "explain something"],
].map(([lemma, pos, meaningVi, exampleEn, exampleVi, collocation]) => ({
  key: lemma,
  lemma,
  pos,
  meaningVi,
  exampleEn,
  exampleVi,
  collocation,
}));

export const schoolWords: CatalogWord[] = [
  ["hand in", "động từ", "nộp bài", "Please hand in your homework.", "Em nộp bài tập nhé.", "hand in something"],
  ["look up", "động từ", "tra cứu", "I look up new words in a dictionary.", "Mình tra từ mới trong từ điển.", "look up a word"],
  ["pay attention", "động từ", "chú ý", "Please pay attention to the question.", "Em chú ý vào câu hỏi nhé.", "pay attention to something"],
].map(([lemma, pos, meaningVi, exampleEn, exampleVi, collocation]) => ({
  key: lemma,
  lemma,
  pos,
  meaningVi,
  exampleEn,
  exampleVi,
  collocation,
}));

export const demoWords: CatalogWord[] = [
  {
    key: "borrow",
    lemma: "borrow",
    pos: "động từ",
    meaningVi: "mượn",
    exampleEn: "Can I borrow your pen?",
    exampleVi: "Mình mượn bút của bạn được không?",
    collocation: "borrow something from someone",
    note: "Người mượn dùng borrow. Không nhầm với lend.",
    pronunciation: "/ˈbɒr.əʊ/",
    pastForm: "borrowed",
  },
  {
    key: "lend",
    lemma: "lend",
    pos: "động từ",
    meaningVi: "cho mượn",
    exampleEn: "Can you lend me your pen?",
    exampleVi: "Bạn cho mình mượn bút được không?",
    collocation: "lend someone something",
    note: "Người đưa đồ dùng lend.",
    pronunciation: "/lend/",
    pastForm: "lent",
  },
  {
    key: "prepare",
    lemma: "prepare for",
    pos: "động từ",
    meaningVi: "chuẩn bị cho",
    exampleEn: "We need to prepare for the English test.",
    exampleVi: "Chúng mình cần chuẩn bị cho bài kiểm tra tiếng Anh.",
    collocation: "prepare for something",
  },
  {
    key: "take-part",
    lemma: "take part in",
    pos: "động từ",
    meaningVi: "tham gia",
    exampleEn: "I want to take part in the school play.",
    exampleVi: "Mình muốn tham gia vở kịch của trường.",
    collocation: "take part in something",
  },
  {
    key: "return",
    lemma: "return",
    pos: "động từ",
    meaningVi: "trả lại",
    exampleEn: "Please return the book to Lan.",
    exampleVi: "Bạn trả lại sách cho Lan nhé.",
    collocation: "return something to someone",
    pronunciation: "/rɪˈtɜːn/",
  },
  {
    key: "improve",
    lemma: "improve",
    pos: "động từ",
    meaningVi: "cải thiện",
    exampleEn: "I read short stories to improve my English.",
    exampleVi: "Mình đọc truyện ngắn để cải thiện tiếng Anh.",
    collocation: "improve something",
    pronunciation: "/ɪmˈpruːv/",
  },
  {
    key: "environment",
    lemma: "environment",
    pos: "danh từ",
    meaningVi: "môi trường",
    exampleEn: "We can help protect the environment.",
    exampleVi: "Chúng mình có thể giúp bảo vệ môi trường.",
    note: "Hay thiếu chữ n khi viết: enviroment.",
    pronunciation: "/ɪnˈvaɪ.rən.mənt/",
  },
  {
    key: "interested",
    lemma: "be interested in",
    pos: "tính từ",
    meaningVi: "thích, có hứng thú với",
    exampleEn: "I’m interested in photography.",
    exampleVi: "Mình thích chụp ảnh.",
    collocation: "be interested in something",
    note: "Dùng interested in, không dùng interested on.",
  },
  {
    key: "bring",
    lemma: "bring",
    pos: "động từ",
    meaningVi: "mang đến",
    exampleEn: "Please bring your notebook to class.",
    exampleVi: "Em mang vở đến lớp nhé.",
    collocation: "bring something to somewhere",
    pronunciation: "/brɪŋ/",
    pastForm: "brought",
  },
  {
    key: "join",
    lemma: "join",
    pos: "động từ",
    meaningVi: "tham gia, gia nhập",
    exampleEn: "My sister wants to join the music club.",
    exampleVi: "Chị mình muốn tham gia câu lạc bộ âm nhạc.",
    pronunciation: "/dʒɔɪn/",
  },
];
