"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface AdminUserProfileEditorProps {
  userId: string;
  email: string;
  fullName: string;
  contactPhone: string;
  timezone: string;
}

export function AdminUserProfileEditor({
  userId,
  email: initialEmail,
  fullName: initialFullName,
  contactPhone: initialContactPhone,
  timezone: initialTimezone,
}: AdminUserProfileEditorProps) {
  const router = useRouter();
  const [email, setEmail] = useState(initialEmail === "(no email)" ? "" : initialEmail);
  const [fullName, setFullName] = useState(initialFullName);
  const [contactPhone, setContactPhone] = useState(initialContactPhone);
  const [timezone, setTimezone] = useState(initialTimezone);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, fullName, contactPhone, timezone }),
      });
      const result = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Unable to update user profile.");
      setSuccess("User profile updated.");
      router.refresh();
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : "Unable to update user profile."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Edit account profile</CardTitle>
        <CardDescription>
          Admin email changes take effect immediately. Passwords cannot be viewed or set by admins; send a reset email from the account actions.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={saveProfile} className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="admin-user-email">Email address</Label>
            <Input
              id="admin-user-email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="admin-user-name">Display name</Label>
            <Input
              id="admin-user-name"
              autoComplete="name"
              maxLength={100}
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="admin-user-phone">Contact phone</Label>
            <Input
              id="admin-user-phone"
              type="tel"
              autoComplete="tel"
              maxLength={40}
              value={contactPhone}
              onChange={(event) => setContactPhone(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="admin-user-timezone">Timezone</Label>
            <Input
              id="admin-user-timezone"
              placeholder="America/Los_Angeles"
              value={timezone}
              onChange={(event) => setTimezone(event.target.value)}
            />
          </div>
          <div className="space-y-3 sm:col-span-2">
            {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
            {success && <p className="text-sm text-emerald-700" role="status">{success}</p>}
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save user profile"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
