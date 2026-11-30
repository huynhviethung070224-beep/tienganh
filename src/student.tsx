import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { progressLabel } from "../shared/activities";
import { outcomeLabel, skillLabel } from "../shared/phrases";
import type { Activity, Step } from "../shared/types";
import { api, ApiError } from "./api";
import { useAuth } from "./auth";
import { speak, stopSpeech } from "./speech";
import { Empty, Loading, NotebookArt, outcomeTone } from "./ui";

type Today = {
  dateLabel: string;
  greeting: string;
  messageFrom: string;
  lesson: null | {
    id: string;
    title: string;
    message: string;
    newCount: number;
    reviewCount: number;
    applyCount: number;
    minutes: number;
    sessionId: string | null;
    primaryLabel: string;
  };
  dueCount: number;
  primaryLabel: string;
  quickLabel: string | null;
  emptyCopy: string | null;
  unread: { id: string; type: string; title: string; body: string; href: string }[];
  week: { studyDays: number; correct: number; due: number };
  surveyAvailable: boolean;
};

type AttemptView = {
  answer?: string;
  outcome?: string;
  feedback?: string;
  reveal?: string | null;
  spelling?: { target: string; index: number; letter: string } | null;
  saved?: boolean;
  usedHint?: boolean;
};

type StudyData = {
  session: { id: string; lessonId: string; cursor: number; status: string };
  lesson: { id: string; title: string; message: string; passage: string; contentSource: string; mode: string; kind: string };
  steps: { index: number; senseId: string; activity: Activity; attempt: AttemptView | null }[];
  wordLabel: string;
  requiredLeft: { id: string; label: string }[];
  glossary?: { lemma: string; meaningVi: string }[];
  sourceLabel?: string;
};

export function StudentToday() {
  const [data, setData] = useState<Today | null>(null);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  async function load() {
    try {
      setData(await api<Today>("/api/student/today"));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Chưa tải được.");
    }
  }
  useEffect(() => {
    load();
  }, []);

  async function begin(path: string, body?: string) {
    const session = await api<StudyData>(path, { method: "POST", body });
    navigate(`/hoc/phien/${session.session.id}`);
  }

  if (error) return <p className="error-text" role="alert">{error}</p>;
  if (!data) return <Loading />;
  const lesson = data.lesson;
  const parts = [
    lesson && lesson.reviewCount ? `Ôn ${lesson.reviewCount} từ đã học` : "",
    lesson && lesson.newCount ? `Học ${lesson.newCount} từ mới` : "",
    lesson && lesson.applyCount ? `${lesson.applyCount} câu tập đặt` : "",
    lesson ? `khoảng ${lesson.minutes} phút` : "",
  ].filter(Boolean);
  const notes = data.unread.filter((item) => ["answered", "reviewed", "retry", "revision"].includes(item.type));

  return (
    <div className="today-layout">
      <section className="stack-lg">
        <div>
          <p className="kicker">{data.dateLabel}</p>
          <h1>{data.greeting}</h1>
        </div>
        {lesson ? (
          <article className="today-card">
            <div className="copy">
              <p className="kicker">{data.messageFrom}</p>
              <h2>{lesson.title}</h2>
              <p>{lesson.message}</p>
              <p className="statline row">{parts.map((part) => <span key={part}>{part}</span>)}</p>
              {notes[0] ? <div className="banner"><Link to={notes[0].href}>{notes[0].body || notes[0].title}</Link></div> : null}
              <button className="btn btn-primary" onClick={() => lesson.sessionId ? navigate(`/hoc/phien/${lesson.sessionId}`) : begin(`/api/student/lessons/${lesson.id}/start`)}>
                {lesson.primaryLabel}
              </button>
              {data.quickLabel ? <button className="btn btn-secondary" onClick={() => begin("/api/student/quick-review")}>{data.quickLabel}</button> : null}
            </div>
            <NotebookArt />
          </article>
        ) : (
          <article className="today-card">
            <div className="copy">
              <h2>Hôm nay</h2>
              <p>{data.emptyCopy}</p>
              {data.dueCount ? <button className="btn btn-primary" onClick={() => begin("/api/student/quick-review")}>{data.primaryLabel}</button> : <Link className="btn btn-primary" to="/hoc/so-tu">Xem từ đã học</Link>}
            </div>
            <NotebookArt />
          </article>
        )}
        {data.surveyAvailable ? <button className="btn btn-secondary" onClick={() => begin("/api/student/survey")}>Làm thử 5 phút</button> : null}
        <Link to="/hoc/doc">Đọc bài theo sở thích</Link>
      </section>
      <aside className="stack">
        <section className="card">
          <h2>Tuần này</h2>
          <p>{data.week.studyDays} ngày có học</p>
          <p>{data.week.correct} câu làm đúng</p>
          <p>{data.week.due} từ đến hạn</p>
          <Link to="/hoc/tien-bo">Xem kết quả</Link>
        </section>
        {lesson ? <section className="card"><h2>{data.messageFrom}</h2><p>{lesson.message}</p></section> : null}
      </aside>
    </div>
  );
}

export function Study() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [data, setData] = useState<StudyData | null>(null);
  const [cursor, setCursor] = useState(0);
  const [ready, setReady] = useState(false);
  const [answer, setAnswer] = useState("");
  const [choice, setChoice] = useState("");
  const [hint, setHint] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [phase, setPhase] = useState("idle");
  const [error, setError] = useState("");
  const [ask, setAsk] = useState(false);
  const [summary, setSummary] = useState<any>(null);
  const [listenState, setListenState] = useState("");

  useEffect(() => {
    api<StudyData>(`/api/student/sessions/${id}`).then((payload) => {
      setData(payload);
      setCursor(payload.session.cursor);
      setReady(true);
    }).catch((reason) => setError(reason instanceof Error ? reason.message : "Chưa mở được bài."));
  }, [id]);

  const step = data?.steps[cursor];
  useEffect(() => {
    if (!step) return;
    const stored = sessionStorage.getItem(`goc-tu-draft:${user?.id}:${step.activity.id}`);
    setAnswer(stored ?? step.attempt?.answer ?? "");
    setChoice(step.attempt?.answer ?? "");
    setHint(Boolean(step.attempt?.usedHint));
    setResult(null);
    setError("");
    setListenState("");
  }, [cursor, step?.activity.id, user?.id]);

  const label = useMemo(() => (data ? progressLabel(data.steps as unknown as Step[], Math.min(cursor, data.steps.length - 1)) : ""), [data, cursor]);

  if (error && !data) return <p className="error-text" role="alert">{error}</p>;
  if (!data || !ready) return <Loading label="Đang mở bài" />;

  function keepAnswer(value: string) {
    setAnswer(value);
    if (step) sessionStorage.setItem(`goc-tu-draft:${user?.id}:${step.activity.id}`, value);
  }

  async function send(extra: Record<string, unknown> = {}) {
    if (!step) return;
    const key = String(extra.idempotencyKey || crypto.randomUUID());
    const payload = {
      activityId: step.activity.id,
      answer: step.activity.choices ? choice : answer,
      usedHint: hint,
      idempotencyKey: key,
      ...extra,
    };
    setPhase("saving");
    setError("");
    try {
      const response = await api<any>(`/api/student/sessions/${id}/attempts`, { method: "POST", body: JSON.stringify(payload) });
      setResult(response);
      setPhase("saved");
      sessionStorage.removeItem(`goc-tu-outbox:${key}`);
    } catch (reason) {
      const offline = reason instanceof ApiError && reason.status === 0;
      if (offline) {
        sessionStorage.setItem(`goc-tu-outbox:${key}`, JSON.stringify(payload));
        setPhase("queued");
        setError("Câu trả lời chưa gửi được. Thử lại.");
      } else {
        setPhase("error");
        setError(reason instanceof Error ? reason.message : "Chưa gửi được.");
      }
    }
  }

  async function retryQueued() {
    const keys = Object.keys(sessionStorage).filter((key) => key.startsWith("goc-tu-outbox:"));
    for (const storageKey of keys) {
      const payload = JSON.parse(sessionStorage.getItem(storageKey) || "{}");
      await send(payload);
    }
  }

  async function next() {
    const target = cursor + 1;
    await api(`/api/student/sessions/${id}/cursor`, { method: "POST", body: JSON.stringify({ cursor: target }) });
    setCursor(target);
    setResult(null);
  }

  async function submitLesson() {
    if (!data) return;
    try {
      const response = await api(`/api/student/lessons/${data.lesson.id}/submit`, {
        method: "POST",
        body: JSON.stringify({ idempotencyKey: `submit-${data.lesson.id}` }),
      });
      setSummary(response);
    } catch (reason) {
      if (reason instanceof ApiError) setError(reason.message + ((reason.data?.missing as string[] | undefined)?.length ? `: ${(reason.data?.missing as string[]).join(", ")}` : ""));
    }
  }

  if (summary) {
    return (
      <main className="page stack">
        <h1>Học xong</h1>
        <p>{summary.summary}</p>
        {summary.praise ? <p className="banner">{summary.praise}</p> : null}
        <Link className="btn btn-primary" to="/hoc">Về Hôm nay</Link>
        <Link to={`/hoc/bai/${data.lesson.id}`}>Xem từ vừa học</Link>
      </main>
    );
  }

  if (cursor >= data.steps.length) {
    return (
      <main className="page stack">
        <h1>{data.lesson.title}</h1>
        <p>Nộp bài, xem từ, hoặc để lúc khác học tiếp.</p>
        {error ? <p className="error-text" role="alert">{error}</p> : null}
        <button className="btn btn-primary" onClick={submitLesson}>Nộp bài</button>
        <button className="btn btn-secondary" onClick={() => navigate("/hoc")}>Học tiếp lúc khác</button>
      </main>
    );
  }

  if (!step) return <Loading />;
  const activity = step.activity;
  const savedView = !result && step.attempt && !step.attempt.saved ? {
    outcome: step.attempt.outcome,
    feedback: { tone: outcomeTone(step.attempt.outcome), body: step.attempt.feedback, reveal: step.attempt.reveal, spelling: step.attempt.spelling },
  } : null;
  const view = result?.feedback
    ? result
    : result?.outcome === "saved"
      ? { outcome: "saved", feedback: { tone: "wait", body: "Đã lưu câu này. Đáp án hiện sau khi nộp." } }
      : savedView;
  const done = Boolean(view);

  return (
      <div className="study">
      <header className="study-top">
        <button className="btn btn-ghost" onClick={() => { stopSpeech(); navigate("/hoc"); }}>Thoát</button>
        <div className="progress">
          <strong>{label || data.wordLabel}</strong>
          <div className="bar" aria-hidden="true"><span style={{ width: `${(cursor / data.steps.length) * 100}%` }} /></div>
        </div>
        <span role="status">{phase === "saving" ? "Đang lưu" : phase === "saved" ? "Đã lưu" : phase === "queued" ? "Chưa gửi" : ""}</span>
      </header>
      <div className="study-body">
        {data.lesson.passage ? <Passage text={data.lesson.passage} label={data.sourceLabel || data.lesson.contentSource} words={data.glossary || []} /> : null}
        {activity.bucket === "review" && data.steps.some((item) => item.activity.bucket === "new") ? (
          <button className="text-link" onClick={() => setCursor(data.steps.findIndex((item) => item.activity.bucket === "new"))}>Học từ mới luôn</button>
        ) : null}
        {activity.type === "meet" ? <Meet activity={activity} /> : (
          <Question
            activity={activity}
            answer={answer}
            choice={choice}
            listenState={listenState}
            onAnswer={keepAnswer}
            onChoice={setChoice}
            onListen={async (rate) => {
              const spoken = await speak(activity.listenText || activity.lemma, rate);
              setListenState(spoken === "ok" ? "" : "Chưa kiểm tra");
              if (spoken !== "ok") setError("Máy chưa có giọng tiếng Anh phù hợp. Kỹ năng nghe để ở trạng thái Chưa kiểm tra.");
            }}
          />
        )}
        {hint && activity.hint ? <p className="banner">Gợi ý: {activity.hint}</p> : null}
        {view?.feedback ? <Feedback feedback={view.feedback} outcome={view.outcome} /> : null}
        {error ? <p className="error-text" role="alert">{error} {phase === "queued" ? <button className="text-link" onClick={retryQueued}>Thử lại</button> : null}</p> : null}
      </div>
      <footer className="study-dock">
        {activity.type === "meet" ? (
          <button className="btn btn-primary" onClick={async () => {
            const response = await api<any>(`/api/student/sessions/${id}/attempts`, {
              method: "POST",
              body: JSON.stringify({ activityId: activity.id, answer: "", idempotencyKey: crypto.randomUUID() }),
            });
            if (response) await next();
          }}>Học câu tiếp</button>
        ) : done ? (
          <button className="btn btn-primary" onClick={next}>Tiếp tục</button>
        ) : (
          <button className="btn btn-primary" disabled={phase === "saving"} onClick={() => send(listenState ? { speechUnavailable: true } : {})}>Xem đúng chưa</button>
        )}
        {activity.type !== "meet" && !done ? (
          <div className="row">
            <button className="btn btn-secondary" type="button" onClick={() => setHint(true)}>Gợi ý</button>
            <button className="btn btn-ghost" type="button" onClick={() => send({ unknown: true })}>Chưa biết từ này</button>
          </div>
        ) : null}
        {done && view?.outcome === "again" ? <button className="btn btn-ghost" onClick={() => { setResult(null); setPhase("idle"); }}>Viết lại</button> : null}
        <button className="text-link" onClick={() => setAsk(true)}>Hỏi Bin</button>
      </footer>
      {ask ? (
        <Ask
          lessonId={data.lesson.id}
          step={step}
          draft={step.activity.choices ? choice : answer}
          onClose={() => setAsk(false)}
        />
      ) : null}
    </div>
  );
}

function Meet({ activity }: { activity: Activity }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="stack">
      <p className="pos">{activity.pos}</p>
      <h1 className="lemma">{activity.lemma}</h1>
      {activity.pronunciation ? <p className="muted">{activity.pronunciation}</p> : null}
      <p className="meaning">{activity.meaningVi}</p>
      <div className="row">
        <button className="btn btn-secondary" aria-label="Nghe từ" onClick={() => speak(activity.lemma)}>Nghe từ</button>
        {activity.exampleEn ? <button className="btn btn-secondary" aria-label="Nghe cả câu" onClick={() => speak(activity.exampleEn || "")}>Nghe cả câu</button> : null}
        <button className="btn btn-ghost" aria-label="Nghe chậm" onClick={() => speak(activity.exampleEn || activity.lemma, 0.7)}>Nghe chậm</button>
      </div>
      <button className="text-link" onClick={() => setOpen((value) => !value)}>{open ? "Ẩn ví dụ" : "Xem ví dụ"}</button>
      {open ? (
        <div className="card stack">
          {activity.collocation ? <p>Cụm: <strong>{activity.collocation}</strong></p> : null}
          {activity.exampleEn ? <p className="example"><em>{activity.exampleEn}</em></p> : null}
          {activity.exampleVi ? <p>{activity.exampleVi}</p> : null}
          {activity.note ? <p>{activity.note}</p> : null}
        </div>
      ) : null}
    </section>
  );
}

function Question(props: {
  activity: Activity;
  answer: string;
  choice: string;
  listenState: string;
  onAnswer: (value: string) => void;
  onChoice: (value: string) => void;
  onListen: (rate: number) => void;
}) {
  const { activity } = props;
  const typed = activity.type === "recall" || activity.type === "fill" || activity.type === "write";
  return (
    <section className="stack">
      <p className="kicker">{activity.detail || "Câu hỏi"}</p>
      <h2>{activity.prompt}</h2>
      {activity.type === "listen_choose" ? (
        <div className="row">
          <button className="btn btn-secondary" aria-label="Nghe từ" onClick={() => props.onListen(1)}>Nghe</button>
          <button className="btn btn-ghost" aria-label="Nghe chậm" onClick={() => props.onListen(0.7)}>Nghe chậm</button>
          {props.listenState ? <span className="chip wait">Chưa kiểm tra</span> : null}
        </div>
      ) : null}
      {activity.choices ? (
        <div className="stack" role="group" aria-label="Các lựa chọn">
          {activity.choices.map((item) => (
            <button key={item} className="choice" aria-pressed={props.choice === item} onClick={() => props.onChoice(item)}>{item}</button>
          ))}
        </div>
      ) : null}
      {typed ? activity.type === "write" ? (
        <textarea className="textarea" value={props.answer} onChange={(event) => props.onAnswer(event.target.value)} aria-label="Câu của em" />
      ) : (
        <input className="input" value={props.answer} autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(event) => props.onAnswer(event.target.value)} aria-label="Câu trả lời" onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.form?.requestSubmit(); }} />
      ) : null}
    </section>
  );
}

function Feedback({ feedback, outcome }: { feedback: { tone?: string; body?: string; reveal?: string | null; spelling?: { target: string; index: number; letter: string } | null }; outcome?: string }) {
  return (
    <div className={`feedback ${feedback.tone || outcomeTone(outcome)}`} role="status" aria-live="polite">
      <strong>{outcome === "correct" ? "Đúng" : outcome === "hinted" ? "Đúng nhờ gợi ý" : outcome === "practice" ? "Làm lại cho nhớ" : outcome === "pending" ? "Chờ Bin xem" : outcome === "unchecked" ? "Máy chưa nghe được" : outcome === "saved" ? "Đã lưu" : "Chưa đúng"}</strong>
      <p>{feedback.body}</p>
      {feedback.spelling ? <Spelling target={feedback.spelling.target} index={feedback.spelling.index} /> : null}
      {feedback.reveal && outcome !== "correct" ? <p>Đáp án: {feedback.reveal}</p> : null}
    </div>
  );
}

function Spelling({ target, index }: { target: string; index: number }) {
  return <p>Vị trí thiếu: {target.slice(0, index)}<span className="miss">{target[index]}</span>{target.slice(index + 1)}</p>;
}

function Passage({ text, label, words }: { text: string; label: string; words: { lemma: string; meaningVi: string }[] }) {
  const [picked, setPicked] = useState("");
  return (
    <article className="card stack">
      <p className="chip">{label === "ai" ? "AI đã tạo" : "Ví dụ soạn sẵn"}</p>
      <p className="passage">{text}</p>
      <div className="row">
        {words.map((word) => <button key={word.lemma} className="chip" onClick={() => setPicked(picked === word.lemma ? "" : word.lemma)}>{word.lemma}</button>)}
      </div>
      {picked ? <p>{words.find((word) => word.lemma === picked)?.meaningVi}</p> : null}
    </article>
  );
}

function Ask({ lessonId, step, draft, onClose }: { lessonId: string; step: StudyData["steps"][number]; draft: string; onClose: () => void }) {
  const [reason, setReason] = useState("meaning");
  const [body, setBody] = useState("");
  const [sent, setSent] = useState("");
  const [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    const key = crypto.randomUUID();
    const payload = {
      lessonId,
      senseId: step.senseId,
      reason,
      body: body || "Em muốn hỏi về câu này.",
      answer: draft,
      lemma: step.activity.lemma,
      meaningVi: step.activity.meaningVi,
      prompt: step.activity.prompt,
      idempotencyKey: key,
    };
    try {
      await api("/api/threads", { method: "POST", body: JSON.stringify(payload) });
      setSent("Đã gửi. Em học tiếp được.");
    } catch (reasonError) {
      if (reasonError instanceof ApiError && reasonError.status === 0) {
        sessionStorage.setItem(`goc-tu-outbox:${key}`, JSON.stringify({ path: "/api/threads", payload }));
        setError("Câu hỏi chưa gửi được. Thử lại.");
      } else setError(reasonError instanceof Error ? reasonError.message : "Chưa gửi được.");
    }
  }
  return (
    <div className="sheet-back" onMouseDown={onClose}>
      <form className="sheet" role="dialog" aria-labelledby="ask-title" onMouseDown={(event) => event.stopPropagation()} onSubmit={submit}>
        <h2 id="ask-title">Hỏi Bin</h2>
        <p className="muted">Câu đang gõ vẫn được giữ.</p>
        {["meaning:Chưa hiểu nghĩa", "why_wrong:Vì sao câu này sai?", "too_hard:Câu này khó quá", "free:Muốn hỏi chuyện khác"].map((item) => {
          const [value, label] = item.split(":");
          return <label key={value}><input type="radio" name="reason" checked={reason === value} onChange={() => setReason(value)} /> {label}</label>;
        })}
        <textarea className="textarea" value={body} onChange={(event) => setBody(event.target.value)} aria-label="Lời nhắn" />
        {sent ? <p role="status">{sent}</p> : null}
        {error ? <p className="error-text" role="alert">{error}</p> : null}
        <button className="btn btn-primary" type="submit">Gửi cho Bin</button>
        <button className="btn btn-ghost" type="button" onClick={onClose}>Đóng</button>
      </form>
    </div>
  );
}

export function Words() {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("");
  const [words, setWords] = useState<{ id: string; lemma: string; meaningVi: string; due: boolean; marked: boolean }[]>([]);
  const [lemma, setLemma] = useState("");
  const [sentence, setSentence] = useState("");
  const [note, setNote] = useState("");
  useEffect(() => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (filter) params.set("filter", filter);
    api<{ words: typeof words }>(`/api/student/words?${params}`).then((data) => setWords(data.words));
  }, [q, filter]);
  return (
    <div className="stack">
      <h1>Từ đã học</h1>
      <input className="input" placeholder="Tìm tiếng Anh hoặc tiếng Việt" value={q} onChange={(event) => setQ(event.target.value)} />
      <div className="row">
        <button className="btn btn-ghost" onClick={() => setFilter("")}>Tất cả</button>
        <button className="btn btn-ghost" onClick={() => setFilter("due")}>Cần ôn lại</button>
        <button className="btn btn-ghost" onClick={() => setFilter("marked")}>Đã đánh dấu</button>
      </div>
      <div className="list">
        {words.map((word) => <Link key={word.id} to={`/hoc/so-tu/${word.id}`}><strong>{word.lemma}</strong><div>{word.meaningVi}</div>{word.due ? <span className="chip">Cần ôn lại</span> : null}</Link>)}
      </div>
      {!words.length ? <Empty title="Chưa có từ nào" body="Học xong một bài, từ sẽ hiện ở đây." /> : null}
      <form className="card stack" onSubmit={async (event) => {
        event.preventDefault();
        const data = await api<{ message: string }>("/api/student/suggestions", { method: "POST", body: JSON.stringify({ lemma, sentence }) });
        setNote(data.message);
        setLemma("");
        setSentence("");
      }}>
        <h2>Muốn học thêm</h2>
        <input className="input" placeholder="Từ vừa gặp" value={lemma} onChange={(event) => setLemma(event.target.value)} />
        <textarea className="textarea" placeholder="Câu có từ đó" value={sentence} onChange={(event) => setSentence(event.target.value)} />
        <button className="btn btn-secondary">Gửi cho Bin</button>
        {note ? <p role="status">{note}</p> : null}
      </form>
    </div>
  );
}

export function WordDetail() {
  const { id = "" } = useParams();
  const [data, setData] = useState<any>(null);
  useEffect(() => { api(`/api/student/words/${id}`).then(setData); }, [id]);
  if (!data) return <Loading />;
  const sense = data.sense;
  return (
    <article className="stack">
      <p className="pos">{sense.pos}</p>
      <h1 className="lemma">{sense.lemma}</h1>
      <p className="meaning">{sense.meaningVi}</p>
      <div className="row">
        <button className="btn btn-secondary" aria-label="Nghe từ" onClick={() => speak(sense.lemma)}>Nghe từ</button>
        <button className="btn btn-ghost" onClick={async () => { await api(`/api/student/words/${id}/mark`, { method: "POST" }); setData({ ...data, marked: !data.marked }); }}>{data.marked ? "Bỏ đánh dấu" : "Đánh dấu"}</button>
      </div>
      {sense.exampleEn ? <p className="example"><em>{sense.exampleEn}</em></p> : null}
      {sense.exampleVi ? <p>{sense.exampleVi}</p> : null}
      {sense.note ? <p>{sense.note}</p> : null}
      <section className="card">
        <h2>Khi nào ôn lại</h2>
        {data.review.map((item: { skill: string; dueOn: string }) => <p key={item.skill}>{skillLabel(item.skill)}: {item.dueOn}</p>)}
      </section>
      <section className="stack">
        <h2>Câu đã làm</h2>
        {data.attempts.map((item: { id: string; answer: string; feedback: string; outcome: string }) => <div key={item.id} className="card"><p>{item.answer}</p><p className="muted">{outcomeLabel(item.outcome)} · {item.feedback}</p></div>)}
      </section>
      {data.threads.map((thread: { id: string; status: string }) => <Link key={thread.id} to={`/hoc/trao-doi/${thread.id}`}>Hỏi Bin · {thread.status === "open" ? "đang chờ" : thread.status === "answered" ? "đã trả lời" : "xong"}</Link>)}
    </article>
  );
}

export function Mistakes() {
  const [rows, setRows] = useState<any[]>([]);
  const navigate = useNavigate();
  useEffect(() => { api<{ mistakes: any[] }>("/api/student/mistakes").then((data) => setRows(data.mistakes)); }, []);
  return (
    <div className="stack">
      <h1>Từ hay sai</h1>
      <div className="list">
        {rows.map((row) => (
          <div key={row.id} className="card stack">
            <strong>{row.lemma}</strong>
            <p>Đã viết: {row.answer}</p>
            <p>{row.feedback}</p>
            <button className="btn btn-secondary" onClick={async () => {
              const session = await api<StudyData>("/api/student/practice", { method: "POST", body: JSON.stringify({ senseId: row.senseId }) });
              navigate(`/hoc/phien/${session.session.id}`);
            }}>Làm một câu khác</button>
          </div>
        ))}
      </div>
      {!rows.length ? <Empty title="Chưa có từ sai" /> : null}
    </div>
  );
}

export function ReviewHub() {
  const [collections, setCollections] = useState<any[]>([]);
  const [date, setDate] = useState("");
  const navigate = useNavigate();
  useEffect(() => { api<{ collections: any[] }>("/api/student/collections").then((data) => setCollections(data.collections)); }, []);
  async function start(collectionId: string, mode: string) {
    const session = await api<StudyData>("/api/student/exams", { method: "POST", body: JSON.stringify({ collectionId, mode, testDate: date }) });
    navigate(`/hoc/phien/${session.session.id}`);
  }
  return (
    <div className="stack">
      <h1>Luyện trước ngày kiểm tra</h1>
      <label className="field"><span className="label">Ngày kiểm tra trên lớp</span><input className="input" type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
      {collections.map((collection) => (
        <section key={collection.id} className="card stack">
          <h2>{collection.title}</h2>
          <p>{collection.senses.length} từ Bin đã giao</p>
          <div className="row">
            <button className="btn btn-secondary" onClick={() => start(collection.id, "practice")}>Luyện, được xem gợi ý</button>
            <button className="btn btn-primary" onClick={() => start(collection.id, "trial")}>Làm như bài kiểm tra</button>
          </div>
        </section>
      ))}
      {!collections.length ? <Empty title="Chưa có danh sách để luyện" body="Bin giao từ xong, danh sách sẽ hiện ở đây." /> : null}
      <Link to="/hoc/so-loi">Xem từ hay sai</Link>
    </div>
  );
}

export function Progress() {
  const [data, setData] = useState<any>(null);
  const [open, setOpen] = useState("");
  useEffect(() => { api("/api/student/progress").then(setData); }, []);
  if (!data) return <Loading />;
  return (
    <div className="stack">
      <h1>Kết quả</h1>
      <button className="card" onClick={() => setOpen(open === "days" ? "" : "days")}><strong>{data.studyDays}</strong> buổi đã học</button>
      <button className="card" onClick={() => setOpen(open === "firm" ? "" : "firm")}><strong>{data.improving}</strong> từ đang nhớ tốt hơn</button>
      {open === "firm" ? <List items={data.improvingItems} /> : null}
      <button className="card" onClick={() => setOpen(open === "due" ? "" : "due")}><strong>{data.due}</strong> từ cần ôn lại</button>
      {open === "due" ? <List items={data.dueItems} /> : null}
      <button className="card" onClick={() => setOpen(open === "retention" ? "" : "retention")}>
        <span className="kicker">Nhớ được sau 1 tuần</span>
        <strong>{data.retention.text === "Chưa đủ dữ liệu" ? "Chưa đủ bài để tính" : data.retention.text}</strong>
      </button>
      {open === "retention" ? <List items={data.retention.items} /> : null}
      {data.skills.map((skill: any) => (
        <section key={skill.skill} className="card">
          <h2>{skill.label}</h2>
          <p>{skill.correct}/{skill.total || 0} lần đúng · {skill.firm} từ {skill.firmLabel.toLocaleLowerCase("vi-VN")}</p>
        </section>
      ))}
    </div>
  );
}

function List({ items }: { items: { senseId?: string; lemma?: string; meaningVi?: string; correct?: boolean }[] }) {
  if (!items?.length) return <p>Chưa đủ bài để tính.</p>;
  return <div className="list">{items.map((item, index) => <div key={item.senseId || index} className="card"><strong>{item.lemma}</strong><div>{item.meaningVi}</div>{item.correct === true ? <span className="chip">Nhớ đúng</span> : item.correct === false ? <span className="chip fix">Chưa nhớ</span> : null}</div>)}</div>;
}

export function Mail({ base = "/hoc/trao-doi" }: { base?: string }) {
  const [threads, setThreads] = useState<any[]>([]);
  useEffect(() => { api<{ threads: any[] }>("/api/threads").then((data) => setThreads(data.threads)); }, []);
  return (
    <div className="stack">
      <h1>Hỏi và trả lời</h1>
      <div className="list">
        {threads.map((thread) => <Link key={thread.id} to={`${base}/${thread.id}`}><strong>{thread.context.lemma || "Câu hỏi"}</strong><div>{thread.context.answer}</div></Link>)}
      </div>
      {!threads.length ? <Empty title="Chưa hỏi Bin câu nào" /> : null}
    </div>
  );
}

export function ThreadView({ tutor = false }: { tutor?: boolean }) {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const [data, setData] = useState<any>(null);
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  async function load() {
    setData(await api(`/api/threads/${id}`));
  }
  useEffect(() => { load(); }, [id]);
  async function send(kind: string, text = body) {
    const key = crypto.randomUUID();
    try {
      await api(`/api/threads/${id}/messages`, { method: "POST", body: JSON.stringify({ kind, body: text, idempotencyKey: key }) });
      setBody("");
      setError("");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Chưa gửi được.");
    }
  }
  if (!data) return <Loading />;
  const line = user?.classroom?.repliedLine || "Đã có trả lời";
  return (
    <div className="stack">
      <p className="kicker">{data.thread.context.lemma}</p>
      <h1>{data.thread.context.prompt || "Câu hỏi"}</h1>
      {data.thread.context.answer ? <p className="card">Câu lúc hỏi: {data.thread.context.answer}</p> : null}
      <div className="thread">
        {data.messages.map((message: any) => (
          <article key={message.id} className={message.sender_id === user?.id ? "bubble mine" : "bubble"}>
            <strong>{message.role === "tutor" ? line : message.display_name}</strong>
            <p className="message">{message.body}</p>
          </article>
        ))}
      </div>
      {error ? <p className="error-text" role="alert">{error}</p> : null}
      <textarea className="textarea" value={body} onChange={(event) => setBody(event.target.value)} aria-label="Lời nhắn" />
      {tutor ? (
        <div className="row">
          <button className="btn btn-primary" onClick={() => send("reply")}>Trả lời Thỏ</button>
          <button className="btn btn-secondary" onClick={() => send("retry", body || "Thỏ viết lại câu này nhé.")}>Nhờ Thỏ viết lại</button>
          <button className="btn btn-ghost" onClick={() => send("mark_ok", "Câu sửa đã đúng.")}>Câu sửa đã đúng</button>
        </div>
      ) : (
        <div className="row">
          <button className="btn btn-primary" onClick={() => send("revised")}>Gửi câu viết lại</button>
          <button className="btn btn-secondary" onClick={() => send("understood", "Em hiểu rồi.")}>Em hiểu rồi</button>
        </div>
      )}
    </div>
  );
}

export function Reading() {
  const [topic, setTopic] = useState("âm nhạc");
  const [custom, setCustom] = useState("");
  const navigate = useNavigate();
  const topics = ["âm nhạc", "thể thao", "phim", "động vật"];
  return (
    <div className="stack">
      <h1>Đọc bài theo sở thích</h1>
      <div className="row">{topics.map((item) => <button key={item} className="chip" onClick={() => setTopic(item)} aria-pressed={topic === item}>{item}</button>)}</div>
      <input className="input" placeholder="Hoặc viết sở thích của mình" value={custom} onChange={(event) => setCustom(event.target.value)} />
      <button className="btn btn-primary" onClick={async () => {
        const session = await api<StudyData>("/api/student/reading", { method: "POST", body: JSON.stringify({ topic: custom || topic }) });
        navigate(`/hoc/phien/${session.session.id}`);
      }}>Tạo bài đọc</button>
    </div>
  );
}

export function LessonResult() {
  const { id = "" } = useParams();
  const [data, setData] = useState<any>(null);
  useEffect(() => { api(`/api/student/lessons/${id}`).then(setData); }, [id]);
  if (!data) return <Loading />;
  return (
    <div className="stack">
      <h1>{data.lesson.title}</h1>
      {data.lesson.reviewNote ? <p className="banner">{data.lesson.reviewNote}</p> : null}
      {data.attempts.map((item: any) => <article key={item.id} className="card"><strong>{item.lemma}</strong><p>{item.answer}</p><p>{item.feedback}</p></article>)}
    </div>
  );
}
