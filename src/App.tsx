import type { ReactNode } from "react";
import { Link, Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { Forgot, Invite, Login, Reset, Settings } from "./account";
import { useAuth } from "./auth";
import {
  LessonResult,
  Mail,
  Mistakes,
  Progress,
  Reading,
  ReviewHub,
  StudentToday,
  Study,
  ThreadView,
  WordDetail,
  Words,
} from "./student";
import { Bank, Compose, Oral, TutorLesson, TutorProgress, TutorThread, TutorToday } from "./tutor";
import { Icon } from "./ui";

function Home() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/dang-nhap" replace />;
  return <Navigate to={user.role === "tutor" ? "/kem" : "/hoc"} replace />;
}

function Require({ role, children }: { role: "tutor" | "student"; children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <p className="page">Đang mở Góc Từ</p>;
  if (!user) return <Navigate to="/dang-nhap" replace />;
  if (user.role !== role) return <Navigate to={user.role === "tutor" ? "/kem" : "/hoc"} replace />;
  return children;
}

function Bell({ href }: { href: string }) {
  const { unread } = useAuth();
  return (
    <Link className="icon-btn bell" to={href} aria-label={unread ? `${unread} thông báo chưa đọc` : "Thông báo"}>
      <Icon name="bell" />
      {unread ? <span className="badge">{unread}</span> : null}
    </Link>
  );
}

function StudentShell() {
  const location = useLocation();
  const focus = location.pathname.includes("/phien/");
  return (
    <div className="student-shell">
      <a className="skip" href="#noi-dung">Đi tới nội dung</a>
      {focus ? null : (
        <div className="page" style={{ paddingBottom: 0 }}>
          <div className="topbar">
            <Link className="brand" to="/hoc">Góc Từ</Link>
            <div className="top-links">
              <Nav to="/hoc" label="Hôm nay" />
              <Nav to="/hoc/so-tu" label="Từ đã học" />
              <Nav to="/hoc/on" label="Luyện bài" />
              <Nav to="/hoc/tien-bo" label="Kết quả" />
            </div>
            <div className="row">
              <Bell href="/hoc/hop-thu" />
              <Link to="/cai-dat">Cài đặt</Link>
            </div>
          </div>
        </div>
      )}
      <main id="noi-dung" className={focus ? undefined : "page"}>{<Outlet />}</main>
      {focus ? null : (
        <nav className="bottom-nav" aria-label="Chính">
          <Nav to="/hoc" label="Hôm nay" icon="today" />
          <Nav to="/hoc/so-tu" label="Từ đã học" icon="book" />
          <Nav to="/hoc/on" label="Luyện bài" icon="check" />
          <Nav to="/hoc/tien-bo" label="Kết quả" icon="chart" />
        </nav>
      )}
    </div>
  );
}

function TutorShell() {
  const { user } = useAuth();
  return (
    <div className="tutor-shell">
      <a className="skip" href="#noi-dung">Đi tới nội dung</a>
      <aside className="sidebar">
        <Link className="brand" to="/kem">Góc Từ</Link>
        <nav className="nav" aria-label="Chính">
          <Nav to="/kem" label="Hôm nay" icon="today" />
          <Nav to="/kem/giao" label="Soạn bài" icon="pen" />
          <Nav to="/kem/kho" label="Danh sách từ" icon="book" />
          <Nav to="/kem/cau-hoi" label="Thỏ hỏi" icon="inbox" />
          <Nav to="/kem/tien-bo" label="Kết quả" icon="chart" />
        </nav>
      </aside>
      <div>
        <div className="page" style={{ paddingBottom: 0 }}>
          <div className="topbar">
            <strong className="muted">{user?.displayName || "Bin"}</strong>
            <div className="row">
              <Bell href="/kem/cau-hoi" />
              <Link to="/cai-dat">Cài đặt</Link>
            </div>
          </div>
        </div>
        <main id="noi-dung" className="page"><Outlet /></main>
      </div>
      <nav className="bottom-nav" aria-label="Chính">
        <Nav to="/kem" label="Hôm nay" icon="today" />
        <Nav to="/kem/giao" label="Soạn bài" icon="pen" />
        <Nav to="/kem/kho" label="Danh sách từ" icon="book" />
        <Nav to="/kem/cau-hoi" label="Thỏ hỏi" icon="inbox" />
        <Nav to="/kem/tien-bo" label="Kết quả" icon="chart" />
      </nav>
    </div>
  );
}

function Nav({ to, label, icon }: { to: string; label: string; icon?: "today" | "book" | "check" | "chart" | "pen" | "inbox" }) {
  const location = useLocation();
  const current = to === "/hoc" || to === "/kem" ? location.pathname === to : location.pathname.startsWith(to);
  return (
    <Link to={to} aria-current={current ? "page" : undefined}>
      {icon ? <Icon name={icon} /> : null}
      {label}
    </Link>
  );
}

function TutorComposeEntry() {
  return <TutorToday />;
}

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/dang-nhap" element={<Login />} />
      <Route path="/quen-mat-khau" element={<Forgot />} />
      <Route path="/dat-lai/:token" element={<Reset />} />
      <Route path="/moi/:token" element={<Invite />} />
      <Route path="/cai-dat" element={<Settings />} />
      <Route element={<Require role="student"><StudentShell /></Require>}>
        <Route path="/hoc" element={<StudentToday />} />
        <Route path="/hoc/phien/:id" element={<Study />} />
        <Route path="/hoc/bai/:id" element={<LessonResult />} />
        <Route path="/hoc/so-tu" element={<Words />} />
        <Route path="/hoc/so-tu/:id" element={<WordDetail />} />
        <Route path="/hoc/so-loi" element={<Mistakes />} />
        <Route path="/hoc/on" element={<ReviewHub />} />
        <Route path="/hoc/tien-bo" element={<Progress />} />
        <Route path="/hoc/hop-thu" element={<Mail />} />
        <Route path="/hoc/trao-doi/:id" element={<ThreadView />} />
        <Route path="/hoc/doc" element={<Reading />} />
      </Route>
      <Route element={<Require role="tutor"><TutorShell /></Require>}>
        <Route path="/kem" element={<TutorToday />} />
        <Route path="/kem/giao" element={<TutorComposeEntry />} />
        <Route path="/kem/giao/:id" element={<Compose />} />
        <Route path="/kem/kho" element={<Bank />} />
        <Route path="/kem/cau-hoi" element={<Mail base="/kem/cau-hoi" />} />
        <Route path="/kem/cau-hoi/:id" element={<TutorThread />} />
        <Route path="/kem/tien-bo" element={<TutorProgress />} />
        <Route path="/kem/hoi-mieng" element={<Oral />} />
        <Route path="/kem/bai/:id" element={<TutorLesson />} />
      </Route>
      <Route path="*" element={<Home />} />
    </Routes>
  );
}
