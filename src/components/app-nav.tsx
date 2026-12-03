"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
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

interface AppNavProps {
  organizationId: string;
}

export function AppNav({ organizationId }: AppNavProps) {
  const pathname = usePathname();

  return (
    <nav aria-label="Main navigation" className="mt-4 flex gap-1 overflow-x-auto pb-1 md:mt-0 md:flex-col md:overflow-visible md:pb-0">
      {MAIN_NAV.map((item) => {
        const active =
          item.href === "/dashboard"
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
        const Icon = NAV_ICONS[item.href] ?? LayoutDashboard;

        return (
          <Link
            key={item.href}
            href={item.href}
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
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
