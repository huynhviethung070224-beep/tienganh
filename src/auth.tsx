import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api } from "./api";

export type SessionUser = {
  id: string;
  email: string;
  displayName: string;
  role: "tutor" | "student";
  aiAvailable: boolean;
  classroom: null | {
    id: string;
    name: string;
    timezone: string;
    schoolName: string;
    bookName: string;
    wordsPerSession: number;
    sessionMinutes: number;
    intervals: string;
    surveyEnabled: boolean;
    repliedLine: string;
    voice: {
      tutorSelf: string;
      studentSelf: string;
      tutorCallsStudent: string;
      studentCallsTutor: string;
    };
  };
};

type AuthState = {
  user: SessionUser | null;
  unread: number;
  loading: boolean;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);

  async function refresh() {
    const data = await api<{ user: SessionUser | null; unread?: number }>("/api/auth/me");
    setUser(data.user);
    setUnread(data.unread ?? 0);
  }

  useEffect(() => {
    refresh()
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") refresh().catch(() => undefined);
    };
    const timer = window.setInterval(tick, 8000);
    window.addEventListener("focus", tick);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, []);

  async function logout() {
    await api("/api/auth/logout", { method: "POST" });
    setUser(null);
    setUnread(0);
  }

  return <AuthContext.Provider value={{ user, unread, loading, refresh, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("Auth");
  return value;
}
