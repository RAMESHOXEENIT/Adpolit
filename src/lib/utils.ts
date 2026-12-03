import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(value: number, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatPercent(value: number, digits = 1): string {
  return `${value.toFixed(digits)}%`;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

/**
 * Returns a production-safe error message. In development, includes the full
 * message; in production, only a generic message to avoid leaking internals.
 */
export function safeError(err: unknown): string {
  if (process.env.NODE_ENV === "production") {
    return "Internal server error.";
  }
  return err instanceof Error ? err.message : String(err);
}

/** Signed percentage change between two periods, null when baseline is 0/undefined. */
export function percentChange(current: number, previous: number | null | undefined): number | null {
  if (previous === null || previous === undefined || previous === 0) return null;
  return ((current - previous) / previous) * 100;
}
