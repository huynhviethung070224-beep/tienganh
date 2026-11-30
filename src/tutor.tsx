import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, ApiError } from "./api";
import { Empty, Loading, NotebookArt, lessonStatus } from "./ui";
import { ThreadView } from "./student";

type DraftItem = {
  id: string;
  lemma: string;
  meaningVi: string;
  exampleEn: string;
  note: string;
  warnings?: string[];
};

type Editor = {
  lesson: { id: string; title: string; message: string; unitName: string; goal: string; availableOn: string; status: string; version: number; updatedAt: string };
  items: DraftItem[];
  preview: { title: string; message: string; newCount: number; applyCount: number; minutes: number; words: { lemma: string; meaningVi: string; exampleEn: string; warning: string }[]; note: string };
};

export function TutorToday() {
  const [data, setData] = useState<any>(null);
  const navigate = useNavigate();
  useEffect(() => { api("/api/tutor/today").then(setData); }, []);
  if (!data) return <Loading />;
  return (
    <div className="stack-lg">
      <div className="spread">
        <div>
          <p className="kicker">{data.dateLabel}</p>
          <h1>{data.greeting}</h1>
          <p className="muted">{data.studentName ? `Đang kèm ${data.studentName}` : "Lớp chưa có học sinh. Tạo lời mời trong Cài đặt."}</p>
        </div>
        <div className="row">
        <button className="btn btn-primary" onClick={async () => {
          const draft = await api<Editor>("/api/tutor/lessons", { method: "POST", body: "{}" });
          navigate(`/kem/giao/${draft.lesson.id}`);
        }}>Soạn bài hôm nay</button>
        <Link className="btn btn-secondary" to="/kem/hoi-mieng">Hỏi miệng Thỏ</Link>
        </div>
      </div>
      <section className="card stack">
        <h2>Thỏ cần Bin giúp</h2>
        {data.openQuestions ? <p>{data.openQuestions} câu đang chờ trả lời</p> : <p>Thỏ chưa hỏi gì.</p>}
        <div className="list">
          {data.questions.map((thread: any) => <Link key={thread.id} to={`/kem/cau-hoi/${thread.id}`}><strong>{thread.context.lemma || "Câu hỏi"}</strong><div>{thread.context.answer || thread.context.prompt}</div></Link>)}
        </div>
      </section>
      {data.needsReview.length ? (
        <section className="card stack">
          <h2>Bài chờ Bin góp ý</h2>
          {data.needsReview.map((lesson: any) => <Link key={lesson.id} to={`/kem/bai/${lesson.id}`}>{lesson.title}</Link>)}
        </section>
      ) : null}
      <section className="stack">
        <h2>Các bài đã soạn</h2>
        <div className="list">
          {data.lessons.map((lesson: any) => (
            <Link key={lesson.id} to={lesson.status === "draft" ? `/kem/giao/${lesson.id}` : `/kem/bai/${lesson.id}`}>
              <div className="spread"><strong>{lesson.title}</strong><span className="chip">{lessonStatus[lesson.status] || lesson.status}</span></div>
              <div className="muted">{lesson.availableOn} · {lesson.newCount} từ</div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

export function Compose() {
  const { id = "" } = useParams();
  const [editor, setEditor] = useState<Editor | null>(null);
  const [items, setItems] = useState<DraftItem[]>([]);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [unitName, setUnitName] = useState("");
  const [goal, setGoal] = useState("Đặt câu");
  const [date, setDate] = useState("");
  const [paste, setPaste] = useState("");
  const [status, setStatus] = useState("Đã lưu");
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState<Editor | null>(null);
  const [tab, setTab] = useState("edit");
  const [image, setImage] = useState("");
  const [ocr, setOcr] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    api<Editor>(`/api/tutor/lessons/${id}`).then((data) => {
      setEditor(data);
      setItems(data.items.map(blank));
      setTitle(data.lesson.title);
      setMessage(data.lesson.message);
      setUnitName(data.lesson.unitName);
      setGoal(data.lesson.goal || "Đặt câu");
      setDate(data.lesson.availableOn);
    });
  }, [id]);

  async function save(next = items) {
    if (!editor) return;
    setStatus("Đang lưu");
    try {
      const data = await api<Editor>(`/api/tutor/lessons/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ version: editor.lesson.version, title, message, unitName, goal, availableOn: date, items: next }),
      });
      setEditor(data);
      setItems(data.items.map(blank));
      setStatus(`Đã lưu bài nháp lúc ${new Date(data.lesson.updatedAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}`);
      setConflict(null);
      setError("");
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 0) setStatus("Chưa gửi");
      else if (reason instanceof ApiError && reason.status === 409) {
        setConflict((reason.data as { server?: Editor })?.server || null);
        setError(reason.message);
        setStatus("Chưa gửi");
      } else {
        setError(reason instanceof Error ? reason.message : "Chưa lưu được.");
        setStatus("Chưa gửi");
      }
    }
  }

  async function publish() {
    await save();
    try {
      const data = await api<{ message: string; lessonId: string; duplicate: boolean }>(`/api/tutor/lessons/${id}/publish`, { method: "POST" });
      setStatus(data.message);
      navigate(`/kem/bai/${data.lessonId}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Chưa giao được.");
    }
  }

  if (!editor) return <Loading />;
  const previewWords = items.map((item) => ({
    lemma: item.lemma || "…",
    meaningVi: item.meaningVi,
    exampleEn: item.exampleEn,
    warning: !item.lemma ? "Chưa gõ từ" : !item.meaningVi ? "Chưa có nghĩa tiếng Việt" : item.warnings?.[0] || "",
  }));

  return (
    <div className={tab === "preview" ? "compose show-preview" : "compose"}>
      <div className="edit-pane stack">
        <div className="tabs">
          <button className="btn" aria-selected={tab === "edit"} onClick={() => setTab("edit")}>Soạn bài</button>
          <button className="btn" aria-selected={tab === "preview"} onClick={() => setTab("preview")}>Xem như Thỏ</button>
        </div>
        <div className="spread"><h1>Soạn bài</h1><span role="status">{status}</span></div>
        <label className="field"><span className="label">Ngày Thỏ được học</span><input className="input" type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
        <label className="field"><span className="label">Tên bài</span><input className="input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ví dụ: Ai mượn, ai cho mượn" /></label>
        <label className="field"><span className="label">Bài trong sách</span><input className="input" value={unitName} onChange={(event) => setUnitName(event.target.value)} placeholder="Ví dụ: Unit 3, có thể để trống" /></label>
        <label className="field"><span className="label">Nhắn cho Thỏ</span><textarea className="textarea" value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Câu này hiện trên thẻ vàng của Thỏ" /></label>
        <label className="field">
          <span className="label">Thỏ luyện gì</span>
          <select className="select" value={goal} onChange={(event) => setGoal(event.target.value)}>
            <option>Đặt câu</option>
            <option>Hiểu bài đọc</option>
            <option>Nghe</option>
          </select>
        </label>
        <label className="field">
          <span className="label">Dán từ cô giao</span>
          <textarea className="textarea" value={paste} onChange={(event) => setPaste(event.target.value)} placeholder={"Mỗi dòng một từ. Hoặc: từ | nghĩa | câu ví dụ\nborrow | mượn | Can I borrow your pen?"} />
        </label>
        <button className="btn btn-secondary" onClick={async () => {
          const parsed = await api<{ rows: { lemma: string; meaningVi: string; exampleEn: string; note: string; warnings: string[] }[] }>("/api/tutor/parse", { method: "POST", body: JSON.stringify({ text: paste }) });
          const next = [...items, ...parsed.rows.map((row) => ({ ...row, id: crypto.randomUUID() }))];
          setItems(next);
          setPaste("");
          await save(next);
        }}>Tách ra từng từ</button>
        <label className="btn btn-ghost">
          Tải ảnh vở
          <input className="sr-only" type="file" accept="image/*" onChange={async (event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            const body = new FormData();
            body.set("file", file);
            try {
              const data = await api<{ url: string; message: string }>("/api/tutor/images", { method: "POST", body });
              setImage(data.url);
              setOcr(data.message);
            } catch (reason) {
              setError(reason instanceof Error ? reason.message : "Chưa tải được ảnh.");
            }
          }} />
        </label>
        {image ? <img src={image} alt="Ảnh vở vừa tải" /> : null}
        {image ? <textarea className="textarea" value={ocr} onChange={(event) => setOcr(event.target.value)} aria-label="Chữ đọc được" /> : null}
        {image ? <button className="btn btn-secondary" onClick={async () => {
          try {
            const data = await api<{ lines?: string[]; message: string }>("/api/ai/ocr", { method: "POST", body: JSON.stringify({ imageId: image.split("/").pop() }) });
            setOcr((data.lines || []).join("\n") || data.message);
          } catch (reason) {
            setOcr(reason instanceof Error ? reason.message : "Chưa đọc được ảnh.");
          }
        }}>Nhờ máy đọc chữ</button> : null}
        <div className="stack">
          {items.map((item, index) => (
            <article key={item.id} className="card item-edit">
              <div className="spread">
                <strong>Từ {index + 1}</strong>
                <div className="row">
                  <button className="btn btn-ghost" type="button" onClick={() => move(index, -1)}>Lên</button>
                  <button className="btn btn-ghost" type="button" onClick={() => move(index, 1)}>Xuống</button>
                  <button className="btn btn-ghost" type="button" onClick={() => setItems(items.filter((row) => row.id !== item.id))}>Bỏ</button>
                </div>
              </div>
              <input className="input" aria-label="Từ tiếng Anh" value={item.lemma} onChange={(event) => update(index, { lemma: event.target.value })} />
              <input className="input" aria-label="Nghĩa tiếng Việt" value={item.meaningVi} onChange={(event) => update(index, { meaningVi: event.target.value })} placeholder="Nghĩa tiếng Việt" />
              <textarea className="textarea" aria-label="Ví dụ" value={item.exampleEn} onChange={(event) => update(index, { exampleEn: event.target.value })} placeholder="Ví dụ tiếng Anh" />
              {(item.warnings || []).map((warning) => <p key={warning} className={warning.startsWith("Chưa") || warning.includes("hai lần") ? "warn" : "ok-note"}>{warning}</p>)}
              {!item.meaningVi ? <p className="warn">Chưa có nghĩa tiếng Việt</p> : null}
            </article>
          ))}
        </div>
        <button className="btn btn-secondary" onClick={() => setItems([...items, { id: crypto.randomUUID(), lemma: "", meaningVi: "", exampleEn: "", note: "" }])}>Thêm một từ</button>
        {error ? <p className="error-text" role="alert">{error}</p> : null}
        {conflict ? <div className="card"><h2>Máy kia vừa lưu bản mới</h2><p>{conflict.lesson.title}</p><p>{conflict.lesson.message}</p><p>Chữ Bin đang gõ ở máy này vẫn còn trong ô phía trên.</p></div> : null}
        <div className="row">
          <button className="btn btn-ghost" onClick={() => save()}>Lưu lại, chưa giao</button>
          <button className="btn btn-primary" onClick={publish}>Giao cho Thỏ</button>
        </div>
      </div>
      <aside className="preview-pane stack">
        <h2>Thỏ sẽ thấy thế này</h2>
        <p className="muted">Đây chỉ là xem thử, không tính điểm.</p>
        <div className="phone">
          <div className="phone-screen stack">
            <article className="today-card">
              <div className="copy">
                <p className="kicker">{date}</p>
                <h2>{title || "Bài chưa đặt tên"}</h2>
                <p>{message}</p>
                <p className="statline">{previewWords.filter((word) => word.lemma && word.lemma !== "…").length} từ mới</p>
                <span className="btn btn-primary">Bắt đầu học</span>
              </div>
              <NotebookArt />
            </article>
            {previewWords.map((word) => (
              <article key={word.lemma + word.meaningVi} className="card">
                <strong className="lemma" style={{ fontSize: 28 }}>{word.lemma}</strong>
                <p>{word.meaningVi}</p>
                <p className="example">{word.exampleEn}</p>
                {word.warning ? <p className={word.warning.startsWith("Chưa") || word.warning.includes("hai lần") ? "warn" : "ok-note"}>{word.warning}</p> : null}
              </article>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );

  function update(index: number, patch: Partial<DraftItem>) {
    setItems(items.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item));
  }
  function move(index: number, direction: number) {
    const next = [...items];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    const [row] = next.splice(index, 1);
    next.splice(target, 0, row);
    setItems(next);
  }
}

function blank(item: DraftItem): DraftItem {
  return { id: item.id, lemma: item.lemma || "", meaningVi: item.meaningVi || "", exampleEn: item.exampleEn || "", note: item.note || "", warnings: item.warnings || [] };
}

type VocabWord = { id: number; lemma: string; pos: string; meaningVi: string; exampleEn: string; level: string; topic: string };

const numberFormat = new Intl.NumberFormat("vi-VN");

function VocabPicker({ picked, onToggle }: { picked: VocabWord[]; onToggle: (word: VocabWord) => void }) {
  const [level, setLevel] = useState("");
  const [topic, setTopic] = useState("");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [info, setInfo] = useState<any>(null);
  const [words, setWords] = useState<VocabWord[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQuery(q.trim()), 250);
    return () => clearTimeout(timer);
  }, [q]);
  useEffect(() => {
    let stop = false;
    const path = `/api/tutor/vocab?level=${encodeURIComponent(level)}&topic=${encodeURIComponent(topic)}&q=${encodeURIComponent(query)}&offset=0&limit=30`;
    api<any>(path)
      .then((next) => {
        if (stop) return;
        setInfo(next);
        setWords(next.words);
        setTotal(next.total);
        setError("");
      })
      .catch((err: ApiError) => {
        if (!stop) setError(err.message);
      });
    return () => { stop = true; };
  }, [level, topic, query]);
  async function more() {
    const next = await api<any>(`/api/tutor/vocab?level=${encodeURIComponent(level)}&topic=${encodeURIComponent(topic)}&q=${encodeURIComponent(query)}&offset=${words.length}&limit=30`);
    setWords([...words, ...next.words]);
    setTotal(next.total);
  }
  const levels = ["", "B1", "B2", "C1", "C2"];
  return (
    <section className="stack">
      <h2>Kho {info ? numberFormat.format(info.bankTotal) : "50.000"} từ</h2>
      <p className="help">B1 là nhóm dễ hơn. C2 là từ ít gặp. Nghĩa lấy từ Wiktionary tiếng Việt. Chọn từ rồi cho vào bài. Thỏ chỉ thấy từ sau khi bài được giao.</p>
      <input className="input" placeholder="Tìm từ hoặc nghĩa, ví dụ apple hoặc táo" value={q} onChange={(event) => setQ(event.target.value)} />
      <div className="filters">
        {levels.map((item) => (
          <button key={item || "all"} type="button" className="filter-chip" aria-pressed={level === item} onClick={() => setLevel(item)}>
            {item || "Mọi cấp"}
          </button>
        ))}
      </div>
      <select className="select" value={topic} onChange={(event) => setTopic(event.target.value)}>
        <option value="">Mọi chủ đề</option>
        {(info?.topics || []).map((item: { topic: string; count: number }) => (
          <option key={item.topic} value={item.topic}>{item.topic === "Khác" ? "Chủ đề khác" : item.topic} · {numberFormat.format(item.count)}</option>
        ))}
      </select>
      {error ? <p className="error-text">{error}</p> : null}
      <p className="muted">{numberFormat.format(total)} từ</p>
      <div className="list">
        {words.map((word) => (
          <label key={word.id} className="card stack">
            <span className="spread">
              <span><input type="checkbox" checked={picked.some((item) => item.id === word.id)} onChange={() => onToggle(word)} /> <strong>{word.lemma}</strong> <span className="muted">{word.pos}</span></span>
              <span className="chip">{word.level}</span>
            </span>
            <span>{word.meaningVi}</span>
            <span className="muted">{word.topic === "Khác" ? "Chủ đề khác" : word.topic}{word.exampleEn ? ` · ${word.exampleEn}` : ""}</span>
          </label>
        ))}
      </div>
      {words.length < total ? <button className="btn btn-secondary" onClick={more}>Xem thêm</button> : null}
    </section>
  );
}

export function Bank() {
  const [data, setData] = useState<any>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [vocabPicked, setVocabPicked] = useState<VocabWord[]>([]);
  const [notice, setNotice] = useState("");
  const navigate = useNavigate();
  useEffect(() => { api("/api/tutor/bank").then(setData); }, []);
  if (!data) return <Loading />;
  function toggleVocab(word: VocabWord) {
    setNotice("");
    setVocabPicked((current) => {
      if (current.some((item) => item.id === word.id)) return current.filter((item) => item.id !== word.id);
      if (current.length >= 30) {
        setNotice("Một bài chọn tối đa 30 từ.");
        return current;
      }
      return [...current, word];
    });
  }
  async function assignPicked() {
    const draft = await api<Editor>("/api/tutor/lessons", { method: "POST", body: "{}" });
    const senses = data.collections.flatMap((collection: any) => collection.senses).filter((sense: any) => picked.includes(sense.id));
    const oneTopic = new Set(vocabPicked.map((word) => word.topic));
    const oneLevel = new Set(vocabPicked.map((word) => word.level));
    const title = vocabPicked.length && oneTopic.size === 1
      ? `${oneLevel.size === 1 ? `${vocabPicked[0].level} · ` : ""}${vocabPicked[0].topic === "Khác" ? "Chủ đề khác" : vocabPicked[0].topic}`
      : draft.lesson.title;
    await api(`/api/tutor/lessons/${draft.lesson.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        version: draft.lesson.version,
        title,
        items: [
          ...senses.map((sense: any) => ({ lemma: sense.lemma, meaningVi: sense.meaningVi, exampleEn: sense.exampleEn, senseId: sense.id })),
          ...vocabPicked.map((word) => ({ lemma: word.lemma, pos: word.pos, meaningVi: word.meaningVi, exampleEn: word.exampleEn, note: `${word.level} · ${word.topic}` })),
        ],
      }),
    });
    navigate(`/kem/giao/${draft.lesson.id}`);
  }
  const chosen = picked.length + vocabPicked.length;
  return (
    <div className="stack-lg">
      <div className="spread"><h1>Danh sách từ</h1>{chosen ? <button className="btn btn-primary" onClick={assignPicked}>Cho {chosen} từ vào bài mới</button> : null}</div>
      {notice ? <p className="warn">{notice}</p> : null}
      <VocabPicker picked={vocabPicked} onToggle={toggleVocab} />
      <h2>Từ trong lớp</h2>
      {data.collections.map((collection: any) => (
        <section key={collection.id} className="stack">
          <h2>{collection.title}</h2>
          <div className="list">
            {collection.senses.map((sense: any) => (
              <label key={sense.id} className="card spread">
                <span><input type="checkbox" checked={picked.includes(sense.id)} onChange={() => setPicked(picked.includes(sense.id) ? picked.filter((id) => id !== sense.id) : [...picked, sense.id])} /> <strong>{sense.lemma}</strong> · {sense.meaningVi}</span>
                {sense.assigned ? <span className="chip">Đã giao cho Thỏ</span> : <span className="chip wait">Chưa giao</span>}
              </label>
            ))}
          </div>
        </section>
      ))}
      <section className="stack">
        <h2>Thỏ muốn học thêm</h2>
        {data.suggestions.map((item: any) => (
          <article key={item.id} className="card spread">
            <div><strong>{item.lemma}</strong><p>{item.sentence}</p></div>
            <button className="btn btn-ghost" onClick={async () => { await api(`/api/tutor/suggestions/${item.id}/dismiss`, { method: "POST" }); setData({ ...data, suggestions: data.suggestions.filter((row: any) => row.id !== item.id) }); }}>Để đó đã</button>
          </article>
        ))}
        {!data.suggestions.length ? <p className="muted">Thỏ chưa gửi từ nào.</p> : null}
      </section>
      <section className="stack">
        <h2>Câu Thỏ gặp trong bài tập</h2>
        {data.encounters.map((item: any) => <article key={item.id} className="card"><strong>{item.lemma}</strong><p>{item.sentence}</p></article>)}
      </section>
      <BookForm onCreated={() => api("/api/tutor/bank").then(setData)} />
    </div>
  );
}

function BookForm({ onCreated }: { onCreated: () => void }) {
  const [title, setTitle] = useState("");
  const [book, setBook] = useState("");
  return (
    <form className="card stack" onSubmit={async (event) => {
      event.preventDefault();
      await api("/api/tutor/collections", { method: "POST", body: JSON.stringify({ title, bookName: book, unitName: title }) });
      setTitle("");
      onCreated();
    }}>
      <h2>Theo sách của Thỏ</h2>
      <input className="input" placeholder="Tên bài, ví dụ Unit 3" value={title} onChange={(event) => setTitle(event.target.value)} />
      <input className="input" placeholder="Tên sách, không có thì để trống" value={book} onChange={(event) => setBook(event.target.value)} />
      <button className="btn btn-secondary">Tạo danh sách</button>
    </form>
  );
}

export function TutorLesson() {
  const { id = "" } = useParams();
  const [data, setData] = useState<any>(null);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  async function load() { setData(await api(`/api/tutor/lessons/${id}`)); }
  useEffect(() => { load(); }, [id]);
  if (!data) return <Loading />;
  return (
    <div className="stack">
      <p className="kicker">{lessonStatus[data.lesson.status]}</p>
      <h1>{data.lesson.title || "Bài"}</h1>
      <p>{data.lesson.message}</p>
      <div className="list">
        {data.items.map((item: DraftItem) => <article key={item.id} className="card"><strong>{item.lemma}</strong><p>{item.meaningVi}</p><p>{item.exampleEn}</p></article>)}
      </div>
      <h2>Câu Thỏ đã làm</h2>
      {data.attempts?.map((attempt: any) => (
        <article key={attempt.id} className="card">
          <strong>{attempt.lemma}</strong>
          <p>{attempt.answer}</p>
          <p>{attempt.feedback}</p>
          <p className="muted">{attempt.time} · {attempt.source}</p>
        </article>
      ))}
      {data.lesson.status === "submitted" ? (
        <form className="card stack" onSubmit={async (event) => {
          event.preventDefault();
          await api(`/api/tutor/lessons/${id}/review`, { method: "POST", body: JSON.stringify({ body: note }) });
          setMessage("Đã gửi góp ý");
          await load();
        }}>
          <label className="field"><span className="label">Góp ý cho Thỏ</span><textarea className="textarea" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Viết ngắn, Thỏ đọc được trong bài" /></label>
          <button className="btn btn-primary">Gửi góp ý</button>
        </form>
      ) : null}
      {message ? <p role="status">{message}</p> : null}
    </div>
  );
}

export function Oral() {
  const [items, setItems] = useState<any[]>([]);
  const [message, setMessage] = useState("");
  const [open, setOpen] = useState("");
  useEffect(() => { api<{ items: any[]; message: string }>("/api/tutor/oral").then((data) => { setItems(data.items); setMessage(data.message); }); }, []);
  async function mark(item: any, result: string) {
    await api("/api/tutor/oral", { method: "POST", body: JSON.stringify({ senseId: item.senseId, result, idempotencyKey: crypto.randomUUID() }) });
    setItems(items.filter((row) => row.senseId !== item.senseId));
  }
  return (
    <div className="stack">
      <h1>Hỏi miệng Thỏ</h1>
      {message ? <p>{message}</p> : null}
      {items.map((item) => (
        <article key={item.senseId} className="card stack">
          <h2>{item.lemma}</h2>
          <p>Hỏi: {item.prompt}</p>
          {open === item.senseId ? <p className="banner">Nghĩa: {item.meaningVi}</p> : <button className="btn btn-secondary" onClick={() => setOpen(item.senseId)}>Xem nghĩa</button>}
          <div className="row">
            <button className="btn btn-primary" onClick={() => mark(item, "correct")}>Thỏ nói đúng</button>
            <button className="btn btn-secondary" onClick={() => mark(item, "hinted")}>Bin phải nhắc</button>
            <button className="btn btn-ghost" onClick={() => mark(item, "again")}>Chưa thuộc</button>
          </div>
        </article>
      ))}
      {!items.length ? <Empty title="Chưa có từ để hỏi" body={message || "Thỏ học thêm vài từ, hôm sau từ cần ôn sẽ hiện ở đây."} /> : null}
    </div>
  );
}

export function TutorProgress() {
  return (
    <div className="stack">
      <h1>Thỏ học thế nào</h1>
      <TutorProgressBody />
    </div>
  );
}

function TutorProgressBody() {
  const [data, setData] = useState<any>(null);
  useEffect(() => { api("/api/tutor/progress").then(setData); }, []);
  if (!data) return <Loading />;
  if (data.empty) return <Empty title="Lớp chưa có Thỏ" />;
  return (
    <>
      <p>{data.openQuestions} câu đang chờ · {data.waitingLessons?.length || 0} bài chờ xem</p>
      <button className="card"><span className="kicker">Nhớ được sau 1 tuần</span><strong>{data.retention?.text === "Chưa đủ dữ liệu" ? "Chưa đủ bài để tính" : data.retention?.text}</strong></button>
      {(data.retention?.items || []).map((item: any) => <p key={item.senseId}>{item.lemma} · {item.correct ? "Nhớ đúng" : "Chưa nhớ"}</p>)}
      <h2>Từ hay sai</h2>
      {(data.confused || []).map((item: any) => <p key={item.senseId}>{item.lemma} · {item.count} lần</p>)}
      {(data.skills || []).map((skill: any) => <p key={skill.skill}>{skill.label}: {skill.correct}/{skill.total || 0}</p>)}
    </>
  );
}

export function TutorThread() {
  return <ThreadView tutor />;
}
