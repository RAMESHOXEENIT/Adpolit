import { ProfileSettingsForm } from "@/components/profile/profile-settings-form";
import { requireSuperadmin } from "@/lib/auth/guards";
import { readProfileFields } from "@/lib/profile";

export default async function AdminProfilePage() {
  const { user } = await requireSuperadmin();
  const profile = readProfileFields(user.user_metadata);

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="text-xl font-semibold">My profile</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Update your administrator account details and sign-in credentials.
        </p>
      </div>
      <ProfileSettingsForm email={user.email ?? ""} {...profile} />
    </div>
  );
}
