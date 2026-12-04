"use client";

import { Suspense, useState } from "react";
import { useRouter } from "next/navigation";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowRight, LockKeyhole, Mail, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthShell } from "@/components/auth-shell";
import { createClient } from "@/lib/supabase/browser";
import { isPaidPlan } from "@/lib/billing/plan-utils";

function RegisterForm() {
  const router = useRouter();
  const params = useSearchParams();
  const selectedPlan = isPaidPlan(params.get("plan")) ? params.get("plan") : null;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const onboardingPath = selectedPlan
        ? `/onboarding?plan=${selectedPlan}`
        : "/onboarding";
      const { data, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(onboardingPath)}`,
        },
      });
      if (signUpError) {
        setError(signUpError.message);
        return;
      }

      if (data.session) {
        router.replace(onboardingPath);
      } else {
        setSubmitted(true); // email verification required
      }
    } catch (signUpError) {
      setError(
        signUpError instanceof Error
          ? signUpError.message
          : "Unable to create your account. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="auth-form-card w-full max-w-md">
      <CardHeader className="auth-card-header">
        <div className="auth-card-icon" aria-hidden="true">
          <Sparkles className="h-5 w-5" />
        </div>
        <CardTitle className="auth-card-title">Create your account</CardTitle>
        <CardDescription>Start analyzing your advertising performance</CardDescription>
      </CardHeader>
      <CardContent>
        {submitted ? (
          <p className="text-sm text-muted-foreground">
            Check your email to verify your account. Then create your workspace
            {selectedPlan ? " and continue to the selected plan" : ""}.
          </p>
        ) : (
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
                  placeholder="At least 8 characters"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={loading} aria-busy={loading}>
              {loading && <span className="auth-button-spinner" aria-hidden="true" />}
              {loading ? "Creating…" : "Sign up"}
              {!loading && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
            </Button>
          </form>
        )}
        <p className="mt-4 text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link
            href={selectedPlan ? `/login?plan=${selectedPlan}` : "/login"}
            className="hover:underline"
          >
            Log in
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}

export default function RegisterPage() {
  return (
    <AuthShell mode="register">
      <Suspense>
        <RegisterForm />
      </Suspense>
    </AuthShell>
  );
}
