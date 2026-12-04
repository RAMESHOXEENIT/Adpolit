import Link from "next/link";
import { notFound } from "next/navigation";

import { requireSuperadmin } from "@/lib/auth/guards";
import { getUserDetail } from "@/lib/admin/service";
import { createAdminClient } from "@/lib/supabase/admin";
import { UserActions } from "@/components/admin/user-actions";
import { AdminUserProfileEditor } from "@/components/admin/user-profile-editor";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { readProfileFields } from "@/lib/profile";

/**
 * Platform superadmin — full detail about one registered user:
 * account, organizations, connections, recommendations, AI activity, audit.
 */
export default async function AdminUserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user: viewer } = await requireSuperadmin();

  const detail = await getUserDetail(id);
  if (!detail) notFound();
  const profile = readProfileFields(detail.user_metadata);

  const admin = createAdminClient();
  const orgIds = detail.memberships.map((m) => m.organization_id);

  const empty = Promise.resolve({ data: [] as unknown[] });
  const [connections, recs, conversations, audit, billing] = await Promise.all([
    orgIds.length
      ? admin.from("ad_connections").select("id, provider, account_label, status").in("organization_id", orgIds)
      : empty,
    orgIds.length
      ? admin
          .from("recommendations")
          .select("id, title, status, confidence, created_at")
          .in("organization_id", orgIds)
          .order("created_at", { ascending: false })
          .limit(15)
      : empty,
    admin.from("ai_conversations").select("id, title, created_at").eq("user_id", id).limit(10),
    admin
      .from("audit_logs")
      .select("id, action, created_at")
      .eq("actor_user_id", id)
      .order("created_at", { ascending: false })
      .limit(15),
    orgIds.length
      ? admin
          .from("billing_customers")
          .select("organization_id, plan, status, stripe_subscription_id, stripe_customer_id, current_period_end, paused_at")
          .in("organization_id", orgIds)
      : empty,
  ]);

  const connRows = (connections.data ?? []) as any[];
  const recRows = (recs.data ?? []) as any[];
  const convRows = (conversations.data ?? []) as any[];
  const auditRows = (audit.data ?? []) as any[];
  const billingRows = (billing.data ?? []) as any[];
  if (orgIds.length > 0) {
    const { data: billingDetails, error: billingDetailsError } = await admin
      .from("billing_customers")
      .select("organization_id, payment_gateway, provider_subscription_id, currency")
      .in("organization_id", orgIds);
    if (billingDetailsError) {
      console.error("Unable to load additional subscription details:", billingDetailsError.message);
    } else {
      const detailsByOrg = new Map(
        (billingDetails ?? []).map((row) => [row.organization_id, row])
      );
      for (const row of billingRows) {
        Object.assign(row, detailsByOrg.get(row.organization_id));
      }
    }
  }

  return (
    <div className="admin-user-detail space-y-6">
      <Card className="admin-detail-card admin-profile-card">
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="text-base">{detail.email}</CardTitle>
              <CardDescription className="font-mono text-xs">{detail.id}</CardDescription>
            </div>
            <div className="flex gap-1">
              {detail.banned && <Badge variant="destructive">banned</Badge>}
              {detail.email_confirmed_at ? (
                <Badge variant="success">verified</Badge>
              ) : (
                <Badge variant="secondary">unverified</Badge>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="grid gap-2 sm:grid-cols-4">
            <span>
              <span className="text-muted-foreground">Signed up: </span>
              {new Date(detail.created_at).toLocaleString()}
            </span>
            <span>
              <span className="text-muted-foreground">Last sign-in: </span>
              {detail.last_sign_in_at ? new Date(detail.last_sign_in_at).toLocaleString() : "never"}
            </span>
            <span>
              <span className="text-muted-foreground">Phone: </span>
              {detail.phone ?? "—"}
            </span>
            <span>
              <span className="text-muted-foreground">Plan: </span>
              <Badge variant={detail.plan === "free" ? "secondary" : "success"} className="capitalize">
                {detail.plan}
              </Badge>
            </span>
          </div>
          <UserActions
            userId={detail.id}
            targetEmail={detail.email}
            isSuperadmin={detail.superadmin}
            banned={detail.banned}
            isSelf={detail.id === viewer.id}
          />
        </CardContent>
      </Card>

      {detail.id === viewer.id ? (
        <Card>
          <CardContent className="pt-6 text-sm text-muted-foreground">
            Manage your own email, password, and profile details from{" "}
            <Link href="/admin/profile" className="font-medium text-foreground underline">
              My profile
            </Link>
            .
          </CardContent>
        </Card>
      ) : (
        <AdminUserProfileEditor
          userId={detail.id}
          email={detail.email}
          {...profile}
        />
      )}

      <Card className="admin-detail-card">
        <CardHeader>
          <CardTitle>Subscriptions</CardTitle>
          <CardDescription>Billing details across this user&apos;s workspaces</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {billingRows.length === 0 && (
            detail.plan === "free" ? (
              <p className="text-sm text-muted-foreground">No paid or billing subscription records.</p>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm">
                <div>
                  <p className="font-medium">{detail.memberships.length > 0 ? "Workspace plan" : "Resolved account plan"}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Plan is available, but no matching billing record was returned.
                  </p>
                </div>
                <Badge variant="success" className="capitalize">{detail.plan}</Badge>
              </div>
            )
          )}
          {billingRows.map((billingRow) => {
            const membership = detail.memberships.find(
              (item) => item.organization_id === billingRow.organization_id
            );
            const subscriptionId =
              billingRow.provider_subscription_id ?? billingRow.stripe_subscription_id;
            return (
              <div
                key={billingRow.organization_id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm"
              >
                <div>
                  <Link
                    href={`/admin/organizations/${billingRow.organization_id}`}
                    className="font-medium underline"
                  >
                    {membership?.organization_name ?? "Unknown workspace"}
                  </Link>
                  <div className="mt-1 text-xs text-muted-foreground">
                    Gateway: {billingRow.payment_gateway ?? "none"}
                    {billingRow.currency ? ` · ${billingRow.currency.toUpperCase()}` : ""}
                  </div>
                  <div className="mt-1 text-xs">
                    <span className="text-muted-foreground">Subscription ID: </span>
                    <span className="break-all font-mono">
                      {subscriptionId ?? "not available"}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={billingRow.plan === "free" ? "secondary" : "success"} className="capitalize">
                    {billingRow.plan}
                  </Badge>
                  <Badge
                    variant={
                      billingRow.status === "active"
                        ? "success"
                        : billingRow.status === "past_due"
                          ? "warning"
                          : billingRow.status === "canceled"
                            ? "destructive"
                            : "secondary"
                    }
                    className="capitalize"
                  >
                    {billingRow.status}
                  </Badge>
                  {billingRow.paused_at && <Badge variant="warning">paused</Badge>}
                  {billingRow.current_period_end && (
                    <span className="text-xs text-muted-foreground">
                      Renewal {new Date(billingRow.current_period_end).toLocaleDateString()}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card className="admin-detail-card">
        <CardHeader>
          <CardTitle>Organizations ({detail.memberships.length})</CardTitle>
          <CardDescription>Workspaces this user belongs to and their role</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {detail.memberships.length === 0 && (
            <p className="text-sm text-muted-foreground">No organization memberships.</p>
          )}
          {detail.memberships.map((m) => (
            <div key={m.organization_id} className="flex items-center justify-between text-sm">
              <Link href={`/admin/organizations/${m.organization_id}`} className="underline">
                {m.organization_name}
              </Link>
              <div className="flex items-center gap-2">
                <Badge variant="secondary">{m.role}</Badge>
                <span className="text-xs text-muted-foreground">
                  since {new Date(m.joined_at).toLocaleDateString()}
                </span>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="admin-detail-card">
          <CardHeader>
            <CardTitle>Ad connections</CardTitle>
            <CardDescription>Every ad account across their organizations</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {connRows.length === 0 && (
              <p className="text-sm text-muted-foreground">No ad accounts connected.</p>
            )}
            {connRows.map((c) => (
              <div key={c.id} className="flex items-center justify-between text-sm">
                <span>
                  {c.account_label ?? c.provider_account_id}{" "}
                  <span className="text-muted-foreground">({c.provider})</span>
                </span>
                <Badge variant={c.status === "connected" ? "success" : "warning"}>{c.status}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="admin-detail-card">
          <CardHeader>
            <CardTitle>Recommendations</CardTitle>
            <CardDescription>Latest across their organizations</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {recRows.length === 0 && <p className="text-sm text-muted-foreground">None yet.</p>}
            {recRows.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate">{r.title}</span>
                <div className="flex shrink-0 gap-1">
                  <Badge variant="outline">{r.confidence}</Badge>
                  <Badge variant={r.status === "open" ? "secondary" : "success"}>{r.status}</Badge>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="admin-detail-card">
          <CardHeader>
            <CardTitle>AI conversations ({convRows.length})</CardTitle>
            <CardDescription>Chat sessions started by this user</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {convRows.length === 0 && <p className="text-sm text-muted-foreground">No conversations yet.</p>}
            {convRows.map((c) => (
              <div key={c.id} className="flex items-center justify-between text-sm">
                <span className="truncate">{c.title ?? "(untitled)"}</span>
                <span className="text-xs text-muted-foreground">
                  {new Date(c.created_at).toLocaleDateString()}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="admin-detail-card">
          <CardHeader>
            <CardTitle>Actions performed ({auditRows.length})</CardTitle>
            <CardDescription>Audit trail where this user is the actor</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {auditRows.length === 0 && <p className="text-sm text-muted-foreground">No audit entries.</p>}
            {auditRows.map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-2 text-sm">
                <Badge variant="outline">{a.action}</Badge>
                <span className="text-xs text-muted-foreground">
                  {new Date(a.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
