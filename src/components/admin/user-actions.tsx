"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";

/**
 * Superadmin actions for a registered user.
 * All mutations go through POST /api/admin/users/[id] (superadmin-only + audited).
 */
export function UserActions({
  userId,
  targetEmail,
  isSuperadmin,
  banned,
  isSelf,
}: {
  userId: string;
  targetEmail: string;
  isSuperadmin: boolean;
  banned: boolean;
  isSelf: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function act(action: string) {
    const confirmation =
      action === "send_reset"
        ? `Send a password reset email to ${targetEmail}?`
        : `Confirm: ${action.replace(/_/g, " ")} for this user?`;
    if (!confirm(confirmation)) return;
    setBusy(action);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(body.error ?? "Action failed");
      router.refresh();
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        variant={isSuperadmin ? "destructive" : "outline"}
        disabled={busy !== null || isSelf}
        title={isSelf ? "You cannot change your own superadmin flag" : undefined}
        onClick={() => act(isSuperadmin ? "revoke_superadmin" : "grant_superadmin")}
      >
        {busy === "grant_superadmin" || busy === "revoke_superadmin"
          ? "Working…"
          : isSuperadmin
            ? "Revoke superadmin"
            : "Grant superadmin"}
      </Button>

      <Button
        size="sm"
        variant={banned ? "outline" : "destructive"}
        disabled={busy !== null || isSelf}
        title={isSelf ? "You cannot ban yourself" : undefined}
        onClick={() => act(banned ? "unban" : "ban")}
      >
        {busy === "ban" || busy === "unban" ? "Working…" : banned ? "Unban user" : "Ban user"}
      </Button>

      <Button
        size="sm"
        variant="outline"
        disabled={busy !== null}
        onClick={() => act("send_reset")}
      >
        {busy === "send_reset" ? "Sending…" : "Send password reset email"}
      </Button>

      {error && <span className="text-sm text-destructive">{error}</span>}
    </div>
  );
}
