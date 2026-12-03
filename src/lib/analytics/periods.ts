/**
 * Module 14 — Period Comparison
 * This Week vs Last Week, This Month vs Last Month, This Month vs Same Month Last Year.
 * Dates are computed in UTC and are timezone-agnostic by design (v1).
 */

export type PeriodPreset =
  | "7d"
  | "14d"
  | "30d"
  | "90d"
  | `${number}d`
  | "week"
  | "last_week"
  | "month"
  | "last_month"
  | "same_month_last_year";

export interface DateRange {
  start: string; // YYYY-MM-DD (inclusive)
  end: string; // YYYY-MM-DD (inclusive)
}

function iso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

/** Start of the current week (Monday) in UTC. */
function startOfWeek(date: Date): Date {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay(); // 0 = Sunday
  const diff = day === 0 ? 6 : day - 1;
  return addDays(d, -diff);
}

function startOfMonth(date: Date, monthOffset = 0): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + monthOffset, 1));
}

function endOfMonth(date: Date, monthOffset = 0): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + monthOffset + 1, 0));
}

export function getPresetRange(preset: PeriodPreset, today = new Date()): DateRange {
  const t = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  switch (preset) {
    case "7d":
      return { start: iso(addDays(t, -6)), end: iso(t) };
    case "14d":
      return { start: iso(addDays(t, -13)), end: iso(t) };
    case "30d":
      return { start: iso(addDays(t, -29)), end: iso(t) };
    case "90d":
      return { start: iso(addDays(t, -89)), end: iso(t) };
    case "week": {
      const s = startOfWeek(t);
      return { start: iso(s), end: iso(t) };
    }
    case "last_week": {
      const s = startOfWeek(t);
      return { start: iso(addDays(s, -7)), end: iso(addDays(s, -1)) };
    }
    case "month": {
      const s = startOfMonth(t);
      return { start: iso(s), end: iso(t) };
    }
    case "last_month": {
      const s = startOfMonth(t, -1);
      return { start: iso(s), end: iso(endOfMonth(t, -1)) };
    }
    case "same_month_last_year": {
      const s = new Date(Date.UTC(t.getUTCFullYear() - 1, t.getUTCMonth(), 1));
      const e = new Date(Date.UTC(t.getUTCFullYear() - 1, t.getUTCMonth() + 1, 0));
      return { start: iso(s), end: iso(e) };
    }
    default: {
      const match = /^(\d+)d$/.exec(preset);
      const days = match ? Number(match[1]) : 0;
      if (!Number.isSafeInteger(days) || days < 1 || days > 3650) {
        throw new Error(`Unsupported date range: ${preset}`);
      }
      return { start: iso(addDays(t, 1 - days)), end: iso(t) };
    }
  }
}

/** The automatically paired comparison range for a preset (for the *vs* comparisons). */
export function getComparisonRange(preset: PeriodPreset, today = new Date()): DateRange | null {
  switch (preset) {
    case "7d":
    case "14d":
    case "30d":
    case "90d": {
      const current = getPresetRange(preset, today);
      const days =
        (new Date(current.end).getTime() - new Date(current.start).getTime()) / 86400000 + 1;
      return { start: iso(addDays(new Date(current.start), -days)), end: iso(addDays(new Date(current.start), -1)) };
    }
    case "week":
      return getPresetRange("last_week", today);
    case "month":
      return getPresetRange("last_month", today);
    default:
      if (/^\d+d$/.test(preset)) {
        const current = getPresetRange(preset, today);
        const days = Number(preset.slice(0, -1));
        return {
          start: iso(addDays(new Date(current.start), -days)),
          end: iso(addDays(new Date(current.start), -1)),
        };
      }
      return null;
  }
}
