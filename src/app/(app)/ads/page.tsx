import { requireOrg } from "@/lib/auth/guards";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import { Megaphone } from "lucide-react";

export default async function AdsPage() {
  const { supabase, organizationId } = await requireOrg();
  const { data, error } = await supabase
    .from("ads")
    .select("id, name, provider, status, type, headlines, descriptions, final_url, metadata")
    .eq("organization_id", organizationId)
    .order("name")
    .limit(200);
  if (error) throw new Error(`Unable to load ads: ${error.message}`);

  const ads = data ?? [];

  return (
    <div className="p-6">
      <PageHeader
        icon={Megaphone}
        eyebrow="Advertising"
        title="Ads"
        description="Review synced ad copy and provider status, including drafts when available from the ad platform."
      />

      <div className="mt-6 space-y-3">
        {ads.length === 0 ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">No synced ads yet</CardTitle>
              <CardDescription>
                Connect an ad account and run a sync from Connections. Draft visibility depends on what the provider exposes to your account.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : (
          ads.map((ad) => (
            <Card key={ad.id}>
              <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold">{ad.name}</h2>
                    <Badge variant="outline" className="capitalize">{ad.provider}</Badge>
                    <Badge variant={["enabled", "active"].includes(ad.status) ? "success" : "secondary"}>
                      {ad.status === "draft" ? "Draft" : ad.status}
                    </Badge>
                  </div>
                  {typeof ad.metadata?.effective_status === "string" &&
                    ad.metadata.effective_status.toLowerCase() !== ad.status && (
                      <p className="text-xs text-muted-foreground">
                        Effective status: {ad.metadata.effective_status.toLowerCase()}
                      </p>
                    )}
                  {(ad.headlines?.length > 0 || ad.descriptions?.length > 0) && (
                    <p className="line-clamp-3 text-sm text-muted-foreground">
                      {[...(ad.headlines ?? []), ...(ad.descriptions ?? [])].join(" · ")}
                    </p>
                  )}
                  {ad.final_url && (
                    <a
                      href={ad.final_url}
                      target="_blank"
                      rel="noreferrer"
                      className="block break-all text-xs text-primary hover:underline"
                    >
                      {ad.final_url}
                    </a>
                  )}
                </div>
                {ad.type && <span className="text-xs text-muted-foreground">{ad.type}</span>}
              </CardContent>
            </Card>
          ))
        )}
      </div>
      {ads.length >= 200 && (
        <p className="mt-4 text-xs text-muted-foreground">Showing the most recent 200 synced ads.</p>
      )}
    </div>
  );
}
