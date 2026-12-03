import { requireOrg } from "@/lib/auth/guards";
import { BusinessProfileForm } from "@/components/onboarding/business-profile-form";
import { INDUSTRY_CONFIGS } from "@/lib/industry/config";

/** Module 34 — Settings → Business (Module 05 profile editor). */
export default async function BusinessSettingsPage() {
  const { supabase, organizationId } = await requireOrg();

  const { data: profile, error } = await supabase
    .from("business_profiles")
    .select("*")
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (error) throw new Error(`Unable to load business profile: ${error.message}`);

  return (
    <div className="max-w-2xl">
      <BusinessProfileForm
        organizationId={organizationId}
        initial={profile as never}
        industries={Object.values(INDUSTRY_CONFIGS).map((i) => ({ id: i.id, label: i.label }))}
      />
    </div>
  );
}
