import { can, requireOrg } from "@/lib/auth/guards";
import { listRecommendations } from "@/lib/ai/recommendations";
import { RecommendationCard } from "@/components/recommendation-card";
import { RecommendationGenerateButton } from "@/components/recommendation-generate-button";

/** Review evidence-based suggestions and decide what to do next. */
export default async function RecommendationsPage() {
  const { organizationId, role } = await requireOrg();
  const recommendations = await listRecommendations(organizationId);

  const open = recommendations.filter((r) => r.status === "open");
  const decided = recommendations.filter((r) => r.status !== "open");
  const canDecide = can(role, "recommendations:decide");

  return (
    <div className="space-y-7 p-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Recommendations</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Suggestions based on recent account performance. They never change your campaigns.
          </p>
        </div>
        {canDecide && (
          <RecommendationGenerateButton disabled={open.length > 0} />
        )}
      </header>

      <section className="mt-6">
        <h2 className="text-lg font-semibold">Needs your review</h2>
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          {open.length === 0 && (
            <div className="rounded-2xl border border-dashed border-border bg-card/60 px-5 py-6">
              <p className="font-medium text-foreground">Nothing to review yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Generate a suggestion from synced performance data. Significant KPI changes are needed.
              </p>
              {!canDecide && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Ask a workspace member or admin to generate recommendations.
                </p>
              )}
            </div>
          )}
          {open.map((r) => (
            <RecommendationCard key={r.id} recommendation={r} canDecide={canDecide} />
          ))}
        </div>
      </section>

      {decided.length > 0 && (
        <section className="mt-8">
          <h2 className="text-lg font-semibold">Decision history</h2>
          <div className="mt-3 grid gap-4 opacity-80 lg:grid-cols-2">
            {decided.map((r) => (
              <RecommendationCard key={r.id} recommendation={r} canDecide={false} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
