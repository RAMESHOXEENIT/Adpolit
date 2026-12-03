import { redirect } from "next/navigation";

import { requireUser } from "@/lib/auth/guards";
import { BusinessProfileForm } from "@/components/onboarding/business-profile-form";
import { INDUSTRY_CONFIGS } from "@/lib/industry/config";
import { isPaidPlan } from "@/lib/billing/stripe";

/**
 * Module 05 — Business Profile
 * Gives the AI business context before it analyzes advertising data.
 */
export default async function BusinessProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string }>;
}) {
  const { supabase, user } = await requireUser();
  const params = await searchParams;
  const requestedPlan = params.plan ?? null;
  const plan = isPaidPlan(requestedPlan) ? requestedPlan : null;

  const { data: membership } = await supabase
    .from("organization_users")
    .select("organization_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!membership) redirect("/onboarding");

  const { data: profile } = await supabase
    .from("business_profiles")
    .select("*")
    .eq("organization_id", membership.organization_id)
    .maybeSingle();

  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="text-2xl font-bold">Tell us about your business</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        This context helps the AI interpret your advertising performance correctly.
      </p>
      <div className="mt-8">
        <BusinessProfileForm
          organizationId={membership.organization_id}
          initial={profile as never}
          industries={Object.values(INDUSTRY_CONFIGS).map((i) => ({ id: i.id, label: i.label }))}
          selectedPlan={plan}
        />
      </div>
    </main>
  );
}
