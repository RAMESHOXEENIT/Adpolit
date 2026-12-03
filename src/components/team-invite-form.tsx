"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function TeamInviteForm({ canInviteAdmins }: { canInviteAdmins: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"member" | "viewer" | "admin">("member");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/organizations/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, role }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Failed to send invitation");
      setEmail("");
      setRole("member");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
      <label className="grid gap-1 text-xs text-muted-foreground">
        Invite by email
        <Input
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="w-64"
        />
      </label>
      <label className="grid gap-1 text-xs text-muted-foreground">
        Role
        <select
          value={role}
          onChange={(event) => setRole(event.target.value as "member" | "viewer" | "admin")}
          className="h-9 rounded-md border border-input bg-transparent px-3 text-sm"
        >
          <option value="member">Member</option>
          <option value="viewer">Viewer</option>
          {canInviteAdmins && <option value="admin">Admin</option>}
        </select>
      </label>
      <Button type="submit" disabled={busy}>
        {busy ? "Sending…" : "Send invitation"}
      </Button>
      {error && <p role="alert" className="w-full text-sm text-destructive">{error}</p>}
    </form>
  );
}
