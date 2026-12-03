/**
 * Cross-cutting app configuration: navigation, feature flags, KPI labels.
 */

export interface NavItem {
  href: string;
  label: string;
  /** Minimum role required (Module 33). */
  minRole?: "viewer" | "member" | "admin" | "owner";
}

export const MAIN_NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/campaigns", label: "Campaigns" },
  { href: "/ads", label: "Ads" },
  { href: "/analytics", label: "Analytics" },
  { href: "/chat", label: "AI Chat" },
  { href: "/recommendations", label: "Recommendations" },
  { href: "/reports", label: "Reports", minRole: "viewer" },
  { href: "/visibility-audit", label: "Visibility Audit" },
  { href: "/ai-explanation", label: "AI Explanation" },
  { href: "/actions", label: "Ad Actions", minRole: "viewer" },
  { href: "/connections", label: "Connections", minRole: "viewer" },
  { href: "/settings", label: "Settings" },
];

export const SETTINGS_NAV: NavItem[] = [
  { href: "/settings/business", label: "Business" },
  { href: "/settings/advertising", label: "Advertising" },
  { href: "/settings/ai", label: "AI Preferences" },
  { href: "/settings/notifications", label: "Notifications" },
  { href: "/settings/account", label: "Account" },
  { href: "/settings/billing", label: "Billing", minRole: "owner" },
  { href: "/settings/payments", label: "Payments", minRole: "owner" },
  { href: "/settings/team", label: "Team", minRole: "admin" },
  { href: "/settings/audit", label: "Audit Logs", minRole: "admin" },
  { href: "/settings/production-readiness", label: "Production Readiness", minRole: "admin" },
];

/** Feature flags — flip as each phase completes. */
export const FEATURES = {
  googleAds: true,
  metaAds: true, // Phase 11 (Modules 27-29)
  microsoftAds: true,
  reports: true, // Phase 12 (Modules 30-32)
  billing: true, // Phase 13 (Module 35), subject to server-side Stripe configuration
  mcp: false, // Phase 15 (Module 39)
  agency: false, // Phase 16 (Module 40)
  adActions: true, // Phase 17 (Module 41): owner-approved pause/enable only
} as const;
