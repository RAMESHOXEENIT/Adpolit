"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface Account {
  id: string;
  name: string;
  currency: string;
  status: string;
}

/** Module 08 — save the selected account, then run the initial sync (Module 09). */
export function AccountSelectList({
  connectionId,
  accounts,
  error,
  organizationId,
  userId,
  provider = "google",
}: {
  connectionId: string;
  accounts: Account[];
  error: string | null;
  organizationId: string;
  userId: string;
  provider?: "google" | "meta" | "microsoft";
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function select(account: Account) {
    setBusy(true);
    setMessage(null);
    try {
      // Save the selected account on the connection.
      const saveRes = await fetch(`/api/connections/${provider}/select`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          connectionId,
          organizationId,
          ...(provider === "google"
            ? { customerId: account.id }
            : { accountId: account.id }),
          label: account.name,
          userId,
        }),
      });
      const saveBody = (await saveRes.json()) as { error?: string };
      if (!saveRes.ok) throw new Error(saveBody.error ?? "Failed to save account selection");

      // Kick off the initial sync (Module 09).
      setMessage("Account saved. Starting initial sync…");
      const syncRes = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ connectionId, type: "initial" }),
      });
      const syncBody = (await syncRes.json()) as { jobId?: string; error?: string };
      if (!syncRes.ok || !syncBody.jobId) {
        throw new Error(syncBody.error ?? "Sync failed to start");
      }

      for (let attempt = 0; attempt < 30; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const pollResponse = await fetch(`/api/sync?jobId=${encodeURIComponent(syncBody.jobId)}`);
        const pollBody = (await pollResponse.json()) as {
          error?: string;
          job?: { status: string; records_synced: number; error: string | null };
        };
        if (!pollResponse.ok) throw new Error(pollBody.error ?? "Unable to check sync status");
        if (!pollBody.job) throw new Error("Initial sync job could not be found");
        if (pollBody.job.status === "failed") {
          throw new Error(pollBody.job.error ?? "Initial sync failed");
        }
        if (pollBody.job.status === "completed" || pollBody.job.status === "partial") {
          if (pollBody.job.records_synced === 0) {
            setMessage(
              "Sync completed but returned no campaigns or ads. Check that the selected account contains accessible advertising data, then try Sync now from Connections.",
            );
            setBusy(false);
            return;
          }
          router.push("/campaigns");
          router.refresh();
          return;
        }
      }

      setMessage("The initial sync is still running. Check its status on the Connections page.");
      router.push("/connections");
      router.refresh();
    } catch (err) {
      setMessage(String(err));
      setBusy(false);
    }
  }

  if (error) {
    return (
      <Card>
        <CardContent className="py-6 text-sm text-destructive">{error}</CardContent>
      </Card>
    );
  }

  if (accounts.length === 0) {
    return (
      <Card>
        <CardContent className="py-6 text-sm text-muted-foreground">
          No ad accounts found for this {provider === "google" ? "Google" : provider === "meta" ? "Meta" : "Microsoft"} login. Make sure you granted access to your Ads account.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {accounts.map((a) => (
        <Card key={a.id}>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div>
              <div className="font-medium">{a.name}</div>
              <div className="text-xs text-muted-foreground">
                {provider === "google" ? "Customer ID" : "Account ID"}: {a.id}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Badge variant="outline">{a.currency}</Badge>
              <Badge variant={a.status === "ENABLED" || a.status === "Active" ? "success" : "secondary"}>
                {a.status}
              </Badge>
              <Button size="sm" onClick={() => select(a)} disabled={busy}>
                {busy ? "Working…" : "Select"}
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
      {message && <p className="text-sm text-muted-foreground">{message}</p>}
    </div>
  );
}
