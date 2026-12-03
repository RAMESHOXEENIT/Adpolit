import Link from "next/link";
import { notFound } from "next/navigation";

import { getOrganizationDetail } from "@/lib/admin/org";
import { requireSuperadmin } from "@/lib/auth/guards";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatCurrency } from "@/lib/utils";

/** Platform superadmin — organization drill-down. */
export default async function AdminOrgDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireSuperadmin();

  const org = await getOrganizationDetail(id);
  if (!org) notFound();

  const bp = org.business_profile as Record<string, unknown> | null;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">{org.name}</CardTitle>
              <CardDescription className="font-mono text-xs">{org.id}</CardDescription>
            </div>
            <div className="flex gap-1">
              {org.industry && <Badge variant="secondary">{org.industry}</Badge>}
              <Badge variant="outline">{org.member_count} members</Badge>
              <Badge variant="outline">{org.connection_count} connections</Badge>
              <Badge variant="outline">{org.campaign_count} campaigns</Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-2 text-sm sm:grid-cols-3">
          <span>
            <span className="text-muted-foreground">Owner: </span>
            {org.owner_email ?? "—"}
          </span>
          <span>
            <span className="text-muted-foreground">Created: </span>
            {new Date(org.created_at).toLocaleDateString()}
          </span>
          <span>
            <span className="text-muted-foreground">Business: </span>
            {(bp?.business_name as string) ?? "not set up"}
          </span>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Members</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {org.members.map((m) => (
              <div key={m.user_id} className="flex items-center justify-between gap-2 text-sm">
                <Link href={`/admin/users/${m.user_id}`} className="truncate underline">
                  {m.email ?? m.user_id}
                </Link>
                <Badge variant="secondary">{m.role}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Business profile</CardTitle>
            <CardDescription>Context given to the AI</CardDescription>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            {bp ? (
              <>
                <p>
                  <span className="text-muted-foreground">Goal: </span>
                  {(bp.primary_goal as string) ?? "—"}
                </p>
                <p>
                  <span className="text-muted-foreground">Conversion: </span>
                  {(bp.primary_conversion as string) ?? "—"}
                </p>
                <p>
                  <span className="text-muted-foreground">Budget: </span>
                  {bp.monthly_ad_budget != null ? formatCurrency(Number(bp.monthly_ad_budget)) : "—"}
                </p>
                <p>
                  <span className="text-muted-foreground">Website: </span>
                  {(bp.website as string) ?? "—"}
                </p>
              </>
            ) : (
              <p className="text-muted-foreground">No business profile yet.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Connections</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {org.connections.length === 0 && (
              <p className="text-sm text-muted-foreground">No ad accounts connected.</p>
            )}
            {org.connections.map((c) => (
              <div key={c.id} className="flex items-center justify-between text-sm">
                <span>
                  {c.account_label ?? c.provider_account_id}{" "}
                  <span className="text-muted-foreground">({c.provider})</span>
                </span>
                <div className="flex items-center gap-2">
                  {c.last_synced_at && (
                    <span className="text-xs text-muted-foreground">
                      synced {new Date(c.last_synced_at).toLocaleDateString()}
                    </span>
                  )}
                  <Badge variant={c.status === "connected" ? "success" : "warning"}>{c.status}</Badge>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recommendations</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {org.recommendations.length === 0 && (
              <p className="text-sm text-muted-foreground">None yet.</p>
            )}
            {org.recommendations.map((r) => (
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
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Campaign performance (30 days)</CardTitle>
          <CardDescription>KPIs computed by the application KPI engine</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {org.campaigns.length === 0 && (
            <p className="text-sm text-muted-foreground">No campaigns synced yet.</p>
          )}
          {org.campaigns.map((c) => (
            <div
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
            >
              <span className="font-medium">
                {c.name} <Badge variant="outline" className="ml-1">{c.provider}</Badge>
              </span>
              <span className="flex flex-wrap gap-3 text-muted-foreground">
                <span>Spend {formatCurrency(c.kpis.spend, c.currency)}</span>
                <span>Clicks {c.kpis.clicks}</span>
                <span>Leads {c.kpis.leads}</span>
                <span>CPL {c.kpis.cpl !== null ? formatCurrency(c.kpis.cpl, c.currency) : "—"}</span>
                <span>CVR {c.kpis.cvr !== null ? `${c.kpis.cvr.toFixed(1)}%` : "—"}</span>
              </span>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Anomalies</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {org.anomalies.length === 0 && (
              <p className="text-sm text-muted-foreground">No anomalies detected.</p>
            )}
            {org.anomalies.map((a) => (
              <div key={a.id} className="flex items-center justify-between text-sm">
                <span>
                  {a.metric.toUpperCase()} {a.percentage_change >= 0 ? "+" : ""}
                  {a.percentage_change.toFixed(1)}%
                </span>
                <Badge
                  variant={
                    a.severity === "critical" ? "destructive" : a.severity === "warning" ? "warning" : "secondary"
                  }
                >
                  {a.severity}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Audit trail</CardTitle>
            <CardDescription>Recent activity in this workspace</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {org.recentAudit.length === 0 && (
              <p className="text-sm text-muted-foreground">No audit entries.</p>
            )}
            {org.recentAudit.map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-2 text-sm">
                <Badge variant="outline">{a.action}</Badge>
                <span className="text-xs text-muted-foreground">
                  {a.actor_user_id ? (
                    <Link href={`/admin/users/${a.actor_user_id}`} className="underline">
                      actor
                    </Link>
                  ) : (
                    "system"
                  )}{" "}
                  · {new Date(a.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
