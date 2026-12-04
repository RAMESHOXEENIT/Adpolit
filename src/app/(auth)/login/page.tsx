"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowRight, LockKeyhole, Mail } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthShell } from "@/components/auth-shell";
import { createClient } from "@/lib/supabase/browser";
import { isPaidPlan } from "@/lib/billing/plan-utils";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) {
        setError(signInError.message);
        return;
      }

      const requestedPath = params.get("next");
      const safeRequestedPath =
        requestedPath?.startsWith("/") &&
        !requestedPath.startsWith("//") &&
        !requestedPath.includes("\\")
          ? requestedPath
          : null;
      const roles = data.user?.app_metadata?.roles;
      const isSuperadmin =
        data.user?.app_metadata?.platform_role === "superadmin" ||
        (Array.isArray(roles) && roles.includes("superadmin"));
      const nextPath = isSuperadmin
        ? safeRequestedPath?.startsWith("/admin")
          ? safeRequestedPath
          : "/admin"
        : isPaidPlan(params.get("plan"))
          ? `/onboarding?plan=${params.get("plan")}`
        : safeRequestedPath && !safeRequestedPath.startsWith("/admin")
          ? safeRequestedPath
          : "/dashboard";
      router.replace(nextPath);
    } catch (loginError) {
      setError(
        loginError instanceof Error
          ? loginError.message
          : "Unable to log in. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {loading && (
        <div
          className="fixed inset-x-0 top-0 z-[100] h-1 bg-sky-100"
          role="progressbar"
          aria-label="Signing in"
          aria-valuetext="Signing in"
        >
          <div className="h-full w-1/3 animate-pulse bg-brand-gradient" />
        </div>
      )}
      <Card className="auth-form-card w-full max-w-md">
        <CardHeader className="auth-card-header">
          <div className="auth-card-icon" aria-hidden="true">
            <LockKeyhole className="h-5 w-5" />
          </div>
          <CardTitle className="auth-card-title">Log in</CardTitle>
          <CardDescription>Access your advertising workspace</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="auth-field">
              <Label htmlFor="email">Email address</Label>
              <div className="auth-input-shell">
                <Mail className="h-4 w-4" aria-hidden="true" />
                <Input id="email" type="email" placeholder="you@company.com" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
            </div>
            <div className="auth-field">
              <Label htmlFor="password">Password</Label>
              <div className="auth-input-shell">
                <LockKeyhole className="h-4 w-4" aria-hidden="true" />
                <Input
                  id="password"
                  type="password"
                  placeholder="Enter your password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={loading} aria-busy={loading}>
              {loading && <span className="auth-button-spinner" aria-hidden="true" />}
              {loading ? "Logging in…" : "Log in"}
              {!loading && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
            </Button>
          </form>
          <div className="mt-4 flex justify-between text-sm">
            <Link href="/forgot-password" className="text-muted-foreground hover:underline">
              Forgot password?
            </Link>
            <Link
              href={isPaidPlan(params.get("plan")) ? `/register?plan=${params.get("plan")}` : "/register"}
              className="hover:underline"
            >
              Create account
            </Link>
          </div>
        </CardContent>
      </Card>
    </>
  );
}

export default function LoginPage() {
  return (
    <AuthShell mode="login">
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
