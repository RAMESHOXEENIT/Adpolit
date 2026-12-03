"use client";

import { useRouter } from "next/navigation";

/**
 * Module 04 — Organization switching.
 * Sets the active organization id into the session's app metadata claim
 * via the /api/organizations/switch endpoint, then refreshes.
 */
export function OrgSwitcher({
  activeName,
  organizations,
}: {
  activeName: string;
  organizations: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();

  async function switchOrg(id: string) {
    if (id === activeName) return;
    await fetch("/api/organizations/switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ organizationId: id }),
    });
    router.refresh();
  }

  if (organizations.length <= 1) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950/60">
        <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Workspace</div>
        <div className="mt-0.5 truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{activeName}</div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950/60">
      <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Workspace</div>
      <select
        className="mt-0.5 w-full bg-transparent text-sm font-semibold text-slate-800 outline-none dark:text-slate-100"
        aria-label="Switch organization"
        onChange={(e) => switchOrg(e.target.value)}
      >
        {organizations.map((org) => (
          <option key={org.id} value={org.id}>
            {org.name}
          </option>
        ))}
      </select>
    </div>
  );
}
