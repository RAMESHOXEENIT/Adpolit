import { requireUser } from "@/lib/auth/guards";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ProfileSettingsForm } from "@/components/profile/profile-settings-form";
import { SignOutButton } from "@/components/sign-out-button";
import { readProfileFields } from "@/lib/profile";

export default async function AccountSettingsPage() {
  const { user } = await requireUser();
  const profile = readProfileFields(user.user_metadata);

  return (
    <div className="max-w-3xl space-y-6">
      <ProfileSettingsForm email={user.email ?? ""} {...profile} />
      <Card>
        <CardHeader>
          <CardTitle>Account security</CardTitle>
          <CardDescription>Authentication details for this account</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">User ID</span>
            <span className="font-mono text-xs">{user.id}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Email verified</span>
            <span>{user.email_confirmed_at ? "yes" : "no"}</span>
          </div>
          <div className="pt-2">
            <SignOutButton />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
