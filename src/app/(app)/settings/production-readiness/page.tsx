import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/guards";
import { env } from "@/lib/config/env";
import { getOpenAiApiKeyStatus } from "@/lib/ai/platform-credentials";
import { hasStripeSettings } from "@/lib/billing/stripe";

type ReadinessCheck = {
  label: string;
  configured: boolean;
  detail: string;
};

function isPublicHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname !== "localhost" &&
      url.hostname !== "127.0.0.1"
    );
  } catch {
    return false;
  }
}

export default async function ProductionReadinessPage() {
  await requirePermission("settings:manage");
  const openAiKeyStatus = await getOpenAiApiKeyStatus();
  const aiProviderConfigured =
    env.ai.provider === "anthropic" ? Boolean(env.ai.apiKey) : openAiKeyStatus.configured;

  const requiredChecks: ReadinessCheck[] = [
    {
      label: "Public application URL",
      configured: isPublicHttpsUrl(env.app.url),
      detail: "Set NEXT_PUBLIC_APP_URL to the production HTTPS URL.",
    },
    {
      label: "Supabase server and client keys",
      configured: Boolean(env.supabase.url && env.supabase.anonKey && env.supabase.serviceRoleKey),
      detail: "Configure the Supabase URL, anon key, and service-role key.",
    },
    {
      label: "Credential encryption key",
      configured: Boolean(env.crypto.credentialsKey),
      detail: "Configure CREDENTIALS_ENCRYPTION_KEY and keep it stable for stored credentials.",
    },
    {
      label: "AI provider API key",
      configured: aiProviderConfigured,
      detail:
        env.ai.provider === "anthropic"
          ? "Configure AI_API_KEY for the selected Anthropic provider."
          : "Add the OpenAI key in Platform admin → AI settings or configure AI_API_KEY.",
    },
  ];

  const optionalChecks: ReadinessCheck[] = [
    {
      label: "Google Ads",
      configured: isPublicHttpsUrl(env.google.redirectUri),
      detail: "Configure the public Google OAuth callback URL. Each user supplies their own OAuth client ID, client secret, and Ads developer token.",
    },
    {
      label: "Meta Ads",
      configured: isPublicHttpsUrl(env.meta.redirectUri),
      detail: "Configure the public Meta OAuth callback URL. Each user supplies their own Meta app ID and app secret.",
    },
    {
      label: "Microsoft Ads",
      configured: isPublicHttpsUrl(env.microsoftAds.redirectUri),
      detail: "Configure the public Microsoft OAuth callback URL. Each user supplies their own Microsoft client ID, client secret, and developer token.",
    },
    {
      label: "Stripe billing",
      // The admin can connect Stripe entirely from Platform admin → Plans &
      // pricing (secret key + automatic webhook); env vars are only a fallback.
      configured: (await hasStripeSettings()) || Boolean(env.stripe.secretKey && env.stripe.webhookSecret),
      detail: "Connect Stripe from Platform admin → Plans & pricing (one click sets up the webhook), or set the Stripe env keys.",
    },
  ];

  const configuredRequired = requiredChecks.filter((check) => check.configured).length;
  const progress = Math.round((configuredRequired / requiredChecks.length) * 100);

  return (
    <div className="max-w-3xl space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Production readiness</CardTitle>
          <CardDescription>
            Configuration progress for this deployment. Secret values are never shown here.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between gap-4 text-sm">
            <span className="font-medium">
              {configuredRequired} of {requiredChecks.length} required settings configured
            </span>
            <span className="text-muted-foreground">{progress}%</span>
          </div>
          <div
            className="mt-2 h-2 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-label="Required production configuration"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
          >
            <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${progress}%` }} />
          </div>
          <div className="mt-5 divide-y">
            {requiredChecks.map((check) => (
              <ReadinessRow key={check.label} check={check} required />
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Optional services</CardTitle>
          <CardDescription>
            Configure only the integrations and billing features you plan to offer.
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y">
          {optionalChecks.map((check) => (
            <ReadinessRow key={check.label} check={check} />
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Verify before launch</CardTitle>
          <CardDescription>
            These checks require access to your deployment and Supabase project and cannot be
            confirmed from environment-variable presence alone.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p>Apply database migrations and verify Row Level Security policies in the production project.</p>
          <p>Set and verify production OAuth callback URLs in each provider console.</p>
          <p>Test sign-in, password recovery, account connection, data sync, and billing webhooks if enabled.</p>
          <p>Confirm backups, restore procedures, monitoring, and an incident/rollback plan.</p>
          <p>
            <Link href="/settings/audit" className="underline underline-offset-4">
              Review workspace audit logs
            </Link>
          </p>
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        This tracker checks server-side configuration presence only; it does not verify live
        service connectivity or certify the deployment as production-ready.
      </p>
    </div>
  );
}

function ReadinessRow({ check, required = false }: { check: ReadinessCheck; required?: boolean }) {
  return (
    <div className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div>
        <p className="text-sm font-medium">{check.label}</p>
        <p className="text-xs text-muted-foreground">{check.detail}</p>
      </div>
      <Badge
        className="w-fit shrink-0"
        variant={check.configured ? "success" : required ? "warning" : "outline"}
      >
        {check.configured ? "Configured" : required ? "Needs setup" : "Optional"}
      </Badge>
    </div>
  );
}
