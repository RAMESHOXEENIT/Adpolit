import Link from "next/link";

import { cn } from "@/lib/utils";

/**
 * AdPilot AI brand logo — gradient mark + wordmark.
 * Shared across the marketing site, auth pages, and app chrome.
 */
export function Logo({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link
      href={href}
      aria-label="AdPilot AI home"
      className={cn("inline-flex items-center gap-2 text-lg font-bold tracking-tight", className)}
    >
      <span
        aria-hidden="true"
        className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-gradient text-base text-white shadow-lg shadow-primary/25"
      >
        A
      </span>
      <span>
        AdPilot <span className="text-gradient-brand">AI</span>
      </span>
    </Link>
  );
}
