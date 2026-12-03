import { requireOrg, can } from "@/lib/auth/guards";
import { FEATURES } from "@/lib/config/features";
import { ActionCenter } from "@/components/action-center";
import type { AdAction } from "@/types/database";

export default async function ActionsPage() {
  if (!FEATURES.adActions) {
    return <div className="p-6 text-sm text-muted-foreground">Controlled ad actions are not enabled.</div>;
  }
  const { supabase, organizationId, role } = await requireOrg();
  const [{ data: actions, error: actionsError }, { data: campaigns, error: campaignsError }] = await Promise.all([
    supabase
      .from("ad_actions")
      .select("*, campaigns(name), ad_connections(account_label, provider)")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("campaigns")
      .select("id, name, provider")
      .eq("organization_id", organizationId)
      .in("provider", ["google", "meta"])
      .order("name"),
  ]);
  if (actionsError) throw new Error(`Unable to load ad actions: ${actionsError.message}`);
  if (campaignsError) throw new Error(`Unable to load campaigns: ${campaignsError.message}`);

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold">Controlled ad actions</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Proposals require an owner’s approval and a separate explicit execution. Only pausing or enabling
          Google and Meta campaigns is currently supported. Meta accounts must grant ads_management.
        </p>
      </div>
      <ActionCenter
        campaigns={campaigns ?? []}
        actions={(actions ?? []) as unknown as Array<
          AdAction & {
            campaigns: { name: string } | null;
            ad_connections: { account_label: string | null; provider: string } | null;
          }
        >}
        canPropose={can(role, "actions:propose")}
        canApprove={can(role, "actions:approve")}
      />
    </div>
  );
}
