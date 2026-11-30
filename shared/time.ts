let clock = () => new Date();

export function now(): Date {
  return clock();
}

export function setNowForTests(next: () => Date) {
  clock = next;
}

export function resetNow() {
  clock = () => new Date();
}

export function zonedDate(timeZone: string, instant = now()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instant);
}

export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

export function daysBetween(earlier: string, later: string): number {
  const [ay, am, ad] = earlier.split("-").map(Number);
  const [by, bm, bd] = later.split("-").map(Number);
  const a = Date.UTC(ay, am - 1, ad);
  const b = Date.UTC(by, bm - 1, bd);
  return Math.round((b - a) / 86400000);
}

export function formatStudyDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  const label = new Intl.DateTimeFormat("vi-VN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(utc);
  return label.charAt(0).toLocaleUpperCase("vi-VN") + label.slice(1);
}

export function formatClock(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(new Date(iso));
}

export function estimateMinutes(newCount: number, dueCount: number, applyCount: number): number {
  if (newCount === 0) return Math.max(3, Math.min(8, Math.max(dueCount, 1)));
  const raw = Math.round(newCount * 2 + dueCount * 0.5 + applyCount * 0.5);
  return Math.max(10, Math.min(15, raw));
}
