"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Bot,
  Building2,
  CreditCard,
  LayoutDashboard,
  Receipt,
  Settings,
  UserRound,
  UsersRound,
} from "lucide-react";

const ADMIN_NAV = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/ai", label: "AI settings", icon: Bot },
  { href: "/admin/users", label: "Users", icon: UsersRound },
  { href: "/admin/organizations", label: "Organizations", icon: Building2 },
  { href: "/admin/billing", label: "Plans & pricing", icon: CreditCard },
  { href: "/admin/payments", label: "Payments", icon: Receipt },
  { href: "/admin/logs", label: "Logs", icon: Activity },
  { href: "/admin/profile", label: "My profile", icon: UserRound },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav className="mt-8 space-y-1" aria-label="Platform administration">
      <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
        Workspace
      </p>
      {ADMIN_NAV.map(({ href, label, icon: Icon }) => {
        const active = href === "/admin" ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`admin-nav-link group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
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
      })}
    </nav>
  );
}
