"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  BarChart3,
  BrainCircuit,
  FileText,
  Megaphone,
  LayoutDashboard,
  MessagesSquare,
  PanelsTopLeft,
  Plug,
  ScanSearch,
  Settings,
  Sparkles,
  Wand2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { MAIN_NAV } from "@/lib/config/features";

const NAV_ICONS: Record<string, LucideIcon> = {
  "/dashboard": LayoutDashboard,
  "/campaigns": Megaphone,
  "/ads": PanelsTopLeft,
  "/analytics": BarChart3,
  "/chat": MessagesSquare,
  "/recommendations": Sparkles,
  "/reports": FileText,
  "/visibility-audit": ScanSearch,
  "/ai-explanation": BrainCircuit,
  "/actions": Wand2,
  "/connections": Plug,
  "/settings": Settings,
};

const ADVERTISING_PATHS = new Set([
  "/campaigns",
  "/ads",
  "/analytics",
  "/actions",
  "/connections",
]);
const ADVERTISING_ITEMS = MAIN_NAV.filter((item) => ADVERTISING_PATHS.has(item.href));

interface AppNavProps {
  organizationId: string;
}

export function AppNav({ organizationId }: AppNavProps) {
  const pathname = usePathname();
  const advertisingActive = [...ADVERTISING_PATHS].some(
    (href) => pathname === href || pathname.startsWith(`${href}/`)
  );

  return (
    <nav aria-label="Main navigation" className="mt-4 flex flex-wrap gap-1 pb-1 md:mt-0 md:flex-col md:pb-0">
      {MAIN_NAV.map((item) => {
        if (item.href === "/campaigns") {
          return (
            <details
              key="advertising"
              open={advertisingActive}
              className="group w-full md:w-full"
            >
              <summary
                className={`flex cursor-pointer list-none items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-all [&::-webkit-details-marker]:hidden ${
                  advertisingActive
                    ? "bg-brand-gradient text-white shadow-md shadow-primary/25"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Megaphone className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Advertising
                </span>
                <ChevronDown
                  className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <div className="ml-3 mt-1 flex flex-col gap-1 border-l border-border/70 pl-2">
                {ADVERTISING_ITEMS.map((advertisingItem) => (
                  <NavigationLink
                    key={advertisingItem.href}
                    href={advertisingItem.href}
                    label={advertisingItem.label}
                    pathname={pathname}
                  />
                ))}
              </div>
            </details>
          );
        }
        if (ADVERTISING_PATHS.has(item.href)) return null;

        return (
          <NavigationLink
            key={item.href}
            href={item.href}
            label={item.label}
            pathname={pathname}
          />
        );
      })}
    </nav>
  );
}

function NavigationLink({
  href,
  label,
  pathname,
}: {
  href: string;
  label: string;
  pathname: string;
}) {
  const active =
    href === "/dashboard"
      ? pathname === href
      : pathname === href || pathname.startsWith(`${href}/`);
  const Icon = NAV_ICONS[href] ?? LayoutDashboard;

  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`group flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-all md:w-full ${
        active
          ? "bg-brand-gradient text-white shadow-md shadow-primary/25"
          : "text-muted-foreground hover:bg-accent hover:text-foreground"
      }`}
    >
      <Icon
        className={`h-4 w-4 shrink-0 transition-colors ${
          active ? "text-white" : "text-muted-foreground group-hover:text-foreground"
        }`}
      />
      {label}
    </Link>
  );
}
