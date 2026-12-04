"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/browser";
import { isValidProfileEmail, isValidTimezone } from "@/lib/profile";

type FormStatus = { type: "error" | "success"; message: string } | null;

interface ProfileSettingsFormProps {
  email: string;
  fullName: string;
  contactPhone: string;
  timezone: string;
}

function messageFromError(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

export function ProfileSettingsForm({
  email,
  fullName: initialFullName,
  contactPhone: initialContactPhone,
  timezone: initialTimezone,
}: ProfileSettingsFormProps) {
  const router = useRouter();
  const [fullName, setFullName] = useState(initialFullName);
  const [contactPhone, setContactPhone] = useState(initialContactPhone);
  const [timezone, setTimezone] = useState(initialTimezone);
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState<"profile" | "email" | "password" | null>(null);
  const [profileStatus, setProfileStatus] = useState<FormStatus>(null);
  const [emailStatus, setEmailStatus] = useState<FormStatus>(null);
  const [passwordStatus, setPasswordStatus] = useState<FormStatus>(null);

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileStatus(null);
    if (fullName.trim().length > 100) {
      setProfileStatus({ type: "error", message: "Name must be 100 characters or fewer." });
      return;
    }
    if (contactPhone.trim().length > 40) {
      setProfileStatus({ type: "error", message: "Phone number must be 40 characters or fewer." });
      return;
    }
    if (!isValidTimezone(timezone.trim())) {
      setProfileStatus({ type: "error", message: "Enter a valid IANA timezone, such as America/Los_Angeles." });
      return;
    }

    setBusy("profile");
    try {
      const { error } = await createClient().auth.updateUser({
        data: {
          full_name: fullName.trim(),
          contact_phone: contactPhone.trim(),
          timezone: timezone.trim(),
        },
      });
      if (error) throw error;
      setProfileStatus({ type: "success", message: "Profile details saved." });
      router.refresh();
    } catch (error) {
      setProfileStatus({ type: "error", message: messageFromError(error) });
    } finally {
      setBusy(null);
    }
  }

  async function requestEmailChange(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setEmailStatus(null);
    const emailToSet = newEmail.trim().toLowerCase();
    if (!isValidProfileEmail(emailToSet)) {
      setEmailStatus({ type: "error", message: "Enter a valid email address." });
      return;
    }
    if (emailToSet === email.toLowerCase()) {
      setEmailStatus({ type: "error", message: "That is already your current email address." });
      return;
    }

    setBusy("email");
    try {
      const { error } = await createClient().auth.updateUser({ email: emailToSet });
      if (error) throw error;
      setEmailStatus({
        type: "success",
        message: "Follow the confirmation instructions sent by Supabase before using the new address.",
      });
      setNewEmail("");
    } catch (error) {
      setEmailStatus({ type: "error", message: messageFromError(error) });
    } finally {
      setBusy(null);
    }
  }

  async function changePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordStatus(null);
    if (newPassword.length < 8) {
      setPasswordStatus({ type: "error", message: "Password must be at least 8 characters." });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordStatus({ type: "error", message: "Passwords do not match." });
      return;
    }

    setBusy("password");
    try {
      const { error } = await createClient().auth.updateUser({ password: newPassword });
      if (error) throw error;
      setNewPassword("");
      setConfirmPassword("");
      setPasswordStatus({ type: "success", message: "Password updated." });
    } catch (error) {
      setPasswordStatus({ type: "error", message: messageFromError(error) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Personal details</CardTitle>
          <CardDescription>Manage the name and contact details shown in your workspace.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={saveProfile} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="profile-name">Display name</Label>
              <Input
                id="profile-name"
                autoComplete="name"
                maxLength={100}
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="profile-phone">Contact phone</Label>
              <Input
                id="profile-phone"
                type="tel"
                autoComplete="tel"
                maxLength={40}
                value={contactPhone}
                onChange={(event) => setContactPhone(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="profile-timezone">Timezone</Label>
              <Input
                id="profile-timezone"
                placeholder="America/Los_Angeles"
                value={timezone}
                onChange={(event) => setTimezone(event.target.value)}
              />
            </div>
            {profileStatus && (
              <p className={profileStatus.type === "error" ? "text-sm text-destructive" : "text-sm text-emerald-700"} role="status">
                {profileStatus.message}
              </p>
            )}
            <Button type="submit" disabled={busy !== null}>
              {busy === "profile" ? "Saving…" : "Save details"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Email address</CardTitle>
          <CardDescription>
            Current email: <span className="font-medium text-foreground">{email}</span>. Supabase will require confirmation before the change takes effect.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={requestEmailChange} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="profile-new-email">New email address</Label>
              <Input
                id="profile-new-email"
                type="email"
                autoComplete="email"
                required
                maxLength={254}
                value={newEmail}
                onChange={(event) => setNewEmail(event.target.value)}
              />
            </div>
            {emailStatus && (
              <p className={emailStatus.type === "error" ? "text-sm text-destructive" : "text-sm text-emerald-700"} role="status">
                {emailStatus.message}
              </p>
            )}
            <Button type="submit" variant="outline" disabled={busy !== null}>
              {busy === "email" ? "Sending…" : "Change email"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Password</CardTitle>
          <CardDescription>Choose a new password while signed in. Passwords are never visible to administrators.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={changePassword} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="profile-new-password">New password</Label>
              <Input
                id="profile-new-password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="profile-confirm-password">Confirm new password</Label>
              <Input
                id="profile-confirm-password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
              />
            </div>
            {passwordStatus && (
              <p className={passwordStatus.type === "error" ? "text-sm text-destructive" : "text-sm text-emerald-700"} role="status">
                {passwordStatus.message}
              </p>
            )}
            <Button type="submit" variant="outline" disabled={busy !== null}>
              {busy === "password" ? "Updating…" : "Update password"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
