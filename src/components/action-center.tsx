"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import type { AdAction } from "@/types/database";

interface CampaignOption {
  id: string;
  name: string;
  provider: string;
}

interface ActionItem extends AdAction {
  campaigns: { name: string } | null;
  ad_connections: { account_label: string | null; provider: string } | null;
}

export function ActionCenter({
  campaigns,
  actions,
  canPropose,
  canApprove,
}: {
  campaigns: CampaignOption[];
  actions: ActionItem[];
  canPropose: boolean;
  canApprove: boolean;
}) {
  const router = useRouter();
  const [campaignId, setCampaignId] = useState("");
  const [actionType, setActionType] = useState<"pause_campaign" | "enable_campaign">("pause_campaign");
  const [notes, setNotes] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function request(url: string, options?: RequestInit) {
    setBusyId(url);
    setMessage(null);
    try {
      const response = await fetch(url, options);
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Request failed");
      setMessage("Action updated.");
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
    }
  }

  async function submitProposal(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await request("/api/actions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ campaignId, actionType, notes }),
    });
    setNotes("");
  }

  return (
    <div className="space-y-6">
      {canPropose && (
        <form onSubmit={submitProposal} className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-[1fr_180px_auto]">
          <label className="grid gap-1 text-sm">
            Campaign
            <select
              required
              value={campaignId}
              onChange={(event) => setCampaignId(event.target.value)}
              className="h-9 rounded-md border border-input bg-transparent px-3"
            >
              <option value="">Select a campaign</option>
              {campaigns.map((campaign) => (
                <option key={campaign.id} value={campaign.id}>
                  {campaign.name} ({campaign.provider})
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            Proposed action
            <select
              value={actionType}
              onChange={(event) => setActionType(event.target.value as "pause_campaign" | "enable_campaign")}
              className="h-9 rounded-md border border-input bg-transparent px-3"
            >
              <option value="pause_campaign">Pause campaign</option>
              <option value="enable_campaign">Enable campaign</option>
            </select>
          </label>
          <div className="flex items-end">
            <Button type="submit" disabled={!campaignId || busyId !== null}>
              Propose for approval
            </Button>
          </div>
          <label className="grid gap-1 text-sm sm:col-span-3">
            Notes (optional)
            <textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              maxLength={1000}
              rows={2}
              className="rounded-md border border-input bg-transparent px-3 py-2"
            />
          </label>
        </form>
      )}

      {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
      <div className="space-y-3">
        {actions.length === 0 && <p className="text-sm text-muted-foreground">No ad actions have been proposed.</p>}
        {actions.map((action) => (
          <article key={action.id} className="rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold">{action.action_type.replaceAll("_", " ")}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {action.campaigns?.name ?? "Campaign"} · {action.ad_connections?.provider ?? "unknown"} ·{" "}
                  {action.ad_connections?.account_label ?? "ad account"}
                </p>
                {typeof action.payload.notes === "string" && (
                  <p className="mt-2 text-sm">{action.payload.notes}</p>
                )}
                <p className="mt-1 text-xs text-muted-foreground">
                  {new Date(action.created_at).toLocaleString()} · risk: {action.risk}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border px-2.5 py-1 text-xs">{action.status.replaceAll("_", " ")}</span>
                {canApprove && action.status === "pending_approval" && (
                  <>
                    <Button
                      size="sm"
                      disabled={busyId !== null}
                      onClick={() => void request(`/api/actions/${action.id}/approve`, { method: "POST" })}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId !== null}
                      onClick={() => void request(`/api/actions/${action.id}/reject`, { method: "POST" })}
                    >
                      Reject
                    </Button>
                  </>
                )}
                {canApprove && action.status === "approved" && (
                  <Button
                    size="sm"
                    disabled={busyId !== null}
                    onClick={() => void request(`/api/actions/${action.id}/execute`, { method: "POST" })}
                  >
                    Execute approved action
                  </Button>
                )}
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
