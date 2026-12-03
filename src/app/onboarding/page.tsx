import Link from "next/link";
import { redirect } from "next/navigation";

import { requireUser } from "@/lib/auth/guards";
import { OrganizationForm } from "@/components/onboarding/organization-form";
import { isPaidPlan } from "@/lib/billing/stripe";

/**
 * Module 04 — Organization / Workspace creation (step 1 of onboarding).
 * Organization → Owner → Business Information.
 */
export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string }>;
}) {
  const [{ user, supabase }, params] = await Promise.all([requireUser(), searchParams]);
  const requestedPlan = params.plan ?? null;
  const plan = isPaidPlan(requestedPlan) ? requestedPlan : null;
  const { data: membership, error } = await supabase
    .from("organization_users")
    .select("organization_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Unable to check workspace membership: ${error.message}`);
  if (membership) {
    redirect(plan ? `/settings/billing?plan=${plan}` : "/dashboard");
  }

  return (
    <main className="mx-auto max-w-xl px-6 py-16">
      <h1 className="text-2xl font-bold">Create your workspace</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Your workspace (organization) owns all advertising data. Everything you connect belongs to it.
      </p>
      <div className="mt-8">
        <OrganizationForm userEmail={user.email ?? ""} selectedPlan={plan} />
      </div>
      <p className="mt-6 text-sm text-muted-foreground">
        <Link href="/dashboard" className="hover:underline">
          Back to dashboard
        </Link>
      </p>
    </main>
  );
}
