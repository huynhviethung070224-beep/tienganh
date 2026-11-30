import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { api, ApiError } from "./api";
import { useAuth, type SessionUser } from "./auth";
import { speak } from "./speech";
import { Loading } from "./ui";

export function Login() {
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      const data = await api<{ user: SessionUser }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      await refresh();
      navigate(data.user.role === "tutor" ? "/kem" : "/hoc");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Chưa đăng nhập được.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="auth">
      <form className="auth-card card" onSubmit={submit}>
        <div>
          <p className="kicker">Sổ từ vựng</p>
          <h1>Góc Từ</h1>
          <p>Bin soạn bài. Thỏ học.</p>
        </div>
        <label className="field">
          <span className="label">Tên</span>
          <input className="input" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </label>
        <label className="field">
          <span className="label">Mật khẩu</span>
          <input className="input" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        </label>
        {error ? <p className="error-text" role="alert">{error}</p> : null}
        <button className="btn btn-primary" disabled={pending}>{pending ? "Đang đăng nhập" : "Đăng nhập"}</button>
        <Link to="/quen-mat-khau">Quên mật khẩu</Link>
        <div className="demo">
          <strong>Hai tài khoản</strong>
          <p>Bin · mật khẩu Bin123456</p>
          <p>Thỏ · mật khẩu Tho123456</p>
          <button type="button" className="btn btn-secondary" onClick={() => { setEmail("Bin"); setPassword("Bin123456"); }}>Điền Bin</button>
          <button type="button" className="btn btn-secondary" onClick={() => { setEmail("Thỏ"); setPassword("Tho123456"); }}>Điền Thỏ</button>
        </div>
      </form>
    </main>
  );
}

export function Forgot() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [path, setPath] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    const data = await api<{ message: string; resetPath?: string }>("/api/auth/forgot", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
    setMessage(data.message);
    setPath(data.resetPath || "");
  }
  return (
    <main className="auth">
      <form className="auth-card card" onSubmit={submit}>
        <h1>Quên mật khẩu</h1>
        <label className="field">
          <span className="label">Email</span>
          <input className="input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </label>
        <button className="btn btn-primary">Tạo đường đặt lại</button>
        {message ? <p>{message}</p> : null}
        {path ? <Link to={path}>Mở đường đặt lại trong môi trường thử</Link> : null}
      </form>
    </main>
  );
}

export function Reset() {
  const { token = "" } = useParams();
  const navigate = useNavigate();
  const { refresh } = useAuth();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      const data = await api<{ user: SessionUser }>("/api/auth/reset", {
        method: "POST",
        body: JSON.stringify({ token, password }),
      });
      await refresh();
      navigate(data.user.role === "tutor" ? "/kem" : "/hoc");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Chưa đặt lại được.");
    }
  }
  return (
    <main className="auth">
      <form className="auth-card card" onSubmit={submit}>
        <h1>Đặt mật khẩu mới</h1>
        <label className="field">
          <span className="label">Mật khẩu mới</span>
          <input className="input" type="password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} required />
        </label>
        {error ? <p className="error-text" role="alert">{error}</p> : null}
        <button className="btn btn-primary">Lưu mật khẩu</button>
      </form>
    </main>
  );
}

export function Invite() {
  const { token = "" } = useParams();
  const navigate = useNavigate();
  const { refresh } = useAuth();
  const [info, setInfo] = useState<string>("Đang kiểm tra lời mời");
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("Em");
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    api<{ status: string; message: string }>(`/api/invites/${token}`)
      .then((data) => {
        if (!live) return;
        setInfo(data.message);
        setOpen(data.status === "open");
      })
      .catch((reason) => {
        if (!live) return;
        setOpen(false);
        setInfo(reason instanceof Error ? reason.message : "Liên kết không dùng được.");
      });
    return () => {
      live = false;
    };
  }, [token]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    try {
      await api(`/api/invites/${token}/accept`, {
        method: "POST",
        body: JSON.stringify({ email, password, displayName }),
      });
      await refresh();
      navigate("/hoc");
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Chưa vào lớp được.");
    }
  }

  return (
    <main className="auth">
      <form className="auth-card card" onSubmit={submit}>
        <h1>Vào lớp</h1>
        <p>{info}</p>
        {open ? (
          <>
            <label className="field"><span className="label">Tên hiển thị</span><input className="input" value={displayName} onChange={(event) => setDisplayName(event.target.value)} /></label>
            <label className="field"><span className="label">Email</span><input className="input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
            <label className="field"><span className="label">Mật khẩu</span><input className="input" type="password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
            {error ? <p className="error-text" role="alert">{error}</p> : null}
            <button className="btn btn-primary">Tạo tài khoản và vào lớp</button>
          </>
        ) : <Link to="/dang-nhap">Về đăng nhập</Link>}
      </form>
    </main>
  );
}

export function Settings() {
  const { user, loading, logout, refresh } = useAuth();
  const navigate = useNavigate();
  const [message, setMessage] = useState("");
  const [invite, setInvite] = useState("");
  if (loading) return <Loading />;
  if (!user) return <Navigate to="/dang-nhap" replace />;
  const account = user;
  const classroom = account.classroom;

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await api("/api/me", { method: "PATCH", body: JSON.stringify({ displayName: data.get("displayName") }) });
    if (account.role === "tutor") {
      await api("/api/classroom", {
        method: "PATCH",
        body: JSON.stringify({
          schoolName: data.get("schoolName"),
          bookName: data.get("bookName"),
          wordsPerSession: data.get("wordsPerSession"),
          intervals: data.get("intervals"),
          tutorSelf: data.get("tutorSelf"),
          studentSelf: data.get("studentSelf"),
          tutorCallsStudent: data.get("tutorCallsStudent"),
          studentCallsTutor: data.get("studentCallsTutor"),
        }),
      });
    }
    await refresh();
    setMessage("Đã lưu");
  }

  return (
    <main className="page">
      <h1>Cài đặt</h1>
      <form className="stack card" onSubmit={saveName}>
        <label className="field"><span className="label">Tên trên màn hình</span><input className="input" name="displayName" defaultValue={user.displayName} /></label>
        {user.role === "tutor" && classroom ? (
          <>
            <label className="field"><span className="label">Bin tự gọi mình là</span><input className="input" name="tutorSelf" defaultValue={classroom.voice.tutorSelf} /></label>
            <label className="field"><span className="label">Bin gọi Thỏ là</span><input className="input" name="tutorCallsStudent" defaultValue={classroom.voice.tutorCallsStudent} /></label>
            <label className="field"><span className="label">Thỏ tự gọi mình là</span><input className="input" name="studentSelf" defaultValue={classroom.voice.studentSelf} /></label>
            <label className="field"><span className="label">Thỏ gọi Bin là</span><input className="input" name="studentCallsTutor" defaultValue={classroom.voice.studentCallsTutor} /></label>
            <label className="field"><span className="label">Trường của Thỏ</span><input className="input" name="schoolName" defaultValue={classroom.schoolName} /></label>
            <label className="field"><span className="label">Sách tiếng Anh</span><input className="input" name="bookName" defaultValue={classroom.bookName} placeholder="Không có thì để trống" /></label>
            <label className="field"><span className="label">Mỗi buổi học mấy từ mới</span><input className="input" name="wordsPerSession" type="number" min={1} max={12} defaultValue={classroom.wordsPerSession} /></label>
            <label className="field"><span className="label">Bao nhiêu ngày thì ôn lại</span><input className="input" name="intervals" defaultValue={classroom.intervals} /><span className="help">Ví dụ 1, 3, 7 là ôn lại sau 1 ngày, 3 ngày, rồi 7 ngày.</span></label>
          </>
        ) : null}
        <button className="btn btn-primary">Lưu</button>
        {message ? <p role="status">{message}</p> : null}
      </form>
      <div className="card stack" style={{ marginTop: 16 }}>
        <button className="btn btn-secondary" type="button" onClick={() => speak("Can I borrow your pen?")}>Nghe thử loa</button>
        {user.role === "tutor" ? (
          <button className="btn btn-secondary" type="button" onClick={async () => {
            try {
              const data = await api<{ path: string; message: string }>("/api/tutor/invites", { method: "POST" });
              setInvite(`${location.origin}${data.path}`);
              setMessage(data.message);
            } catch (reason) {
              setMessage(reason instanceof Error ? reason.message : "Chưa tạo được lời mời.");
            }
          }}>Tạo link mời vào lớp</button>
        ) : null}
        {invite ? <p className="message">{invite}</p> : null}
        <button className="btn btn-ghost" type="button" onClick={async () => { await logout(); navigate("/dang-nhap"); }}>Đăng xuất</button>
      </div>
    </main>
  );
}
