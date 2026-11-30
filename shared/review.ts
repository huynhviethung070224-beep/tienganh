import { addDays } from "./time";
import type { ReviewKind, ReviewState } from "./types";

export const DEFAULT_INTERVALS = [1, 3, 7, 14, 30];

export function parseIntervals(raw: string | null | undefined): number[] {
  if (!raw) return [...DEFAULT_INTERVALS];
  const values = raw
    .split(/[,\s]+/)
    .map((part) => Number(part))
    .filter((value) => Number.isFinite(value) && value > 0);
  return values.length ? values : [...DEFAULT_INTERVALS];
}

export function blankReview(date: string): ReviewState {
  return {
    step: 0,
    dueOn: addDays(date, 1),
    lastPromotedOn: null,
    lastContactOn: date,
    independentAttempts: 0,
  };
}

export function applyReview(
  state: ReviewState | null,
  event: { date: string; kind: ReviewKind },
  intervals = DEFAULT_INTERVALS,
): ReviewState {
  const current = state ?? blankReview(event.date);
  const touch = { ...current, lastContactOn: event.date };

  if (event.kind === "introduce") {
    if (!state) return blankReview(event.date);
    return touch;
  }

  if (event.kind === "pending" || event.kind === "unchecked") return touch;

  if (event.kind === "practice") return touch;

  if (event.kind === "again" || event.kind === "unknown") {
    return {
      ...touch,
      step: 0,
      dueOn: addDays(event.date, 1),
      independentAttempts: current.independentAttempts + 1,
    };
  }

  if (event.kind === "hinted") {
    return {
      ...touch,
      dueOn: addDays(event.date, 1),
      independentAttempts: current.independentAttempts + 1,
    };
  }

  if (current.lastPromotedOn === event.date) return touch;

  const gap = intervals[Math.min(current.step, intervals.length - 1)] ?? 30;
  return {
    ...touch,
    step: current.step + 1,
    dueOn: addDays(event.date, gap),
    lastPromotedOn: event.date,
    independentAttempts: current.independentAttempts + 1,
  };
}
