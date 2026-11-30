import type { ReactNode } from "react";

export function Icon({ name }: { name: "today" | "book" | "check" | "chart" | "pen" | "inbox" | "bell" }) {
  const paths: Record<string, ReactNode> = {
    today: <path d="M5 6h14v13H5zM8 4v4M16 4v4M5 10h14" />,
    book: <path d="M6 5h11a2 2 0 0 1 2 2v12H8a2 2 0 0 0-2 2V5zM6 19a2 2 0 0 1 2-2h11" />,
    check: <path d="M5 12l4 4 10-10" />,
    chart: <path d="M5 19V9M12 19V5M19 19v-7" />,
    pen: <path d="M5 19l1.5-5L16 4.5 19.5 8 10 17.5 5 19z" />,
    inbox: <path d="M4 12h4l2 3h4l2-3h4v6H4zM4 12l2-6h12l2 6" />,
    bell: <path d="M6 16h12l-1.2-2.2A6 6 0 0 1 12 5a6 6 0 0 1-4.8 8.8zM10 18a2 2 0 0 0 4 0" />,
  };
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

export function NotebookArt() {
  return (
    <svg className="art" viewBox="0 0 220 180" aria-hidden="true">
      <rect x="18" y="28" width="150" height="120" rx="8" fill="#fffdf8" stroke="#20342f" strokeWidth="2" />
      <path d="M40 52h108M40 70h108M40 88h108M40 106h78" stroke="#d8ded6" strokeWidth="2" />
      <path d="M150 96c28-8 46 10 42 28-18 4-40 2-54-10 8-12 10-16 12-18z" fill="#f4a57a" />
      <rect x="158" y="78" width="10" height="46" rx="3" transform="rotate(28 163 101)" fill="#195547" />
    </svg>
  );
}

export function Loading({ label = "Đang mở trang" }: { label?: string }) {
  return <p className="muted" role="status">{label}</p>;
}

export function Empty({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <h2>{title}</h2>
      {body ? <p>{body}</p> : null}
      {action}
    </div>
  );
}

export const lessonStatus: Record<string, string> = {
  draft: "Bản nháp",
  scheduled: "Hẹn ngày sau",
  assigned: "Thỏ đã nhận",
  in_progress: "Thỏ đang học",
  submitted: "Thỏ đã nộp",
  reviewed: "Bin đã góp ý",
};

export function outcomeTone(outcome?: string) {
  if (!outcome || outcome === "saved") return "wait";
  if (["correct", "hinted", "practice", "seen"].includes(outcome)) return "ok";
  if (["pending", "unchecked"].includes(outcome)) return "wait";
  return "fix";
}
