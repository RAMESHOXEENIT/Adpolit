import { NextResponse } from "next/server";

import { requirePermission } from "@/lib/auth/guards";
import {
  getUserAdProviderCredentials,
  saveUserAdProviderCredentials,
  type UserAdProvider,
} from "@/lib/provider-user-credentials";
import { env } from "@/lib/config/env";

type RouteContext = { params: Promise<{ provider: string }> };

function isProvider(value: string): value is UserAdProvider {
  return value === "google" || value === "meta";
}

function redirectUri(provider: UserAdProvider): string {
  return provider === "google" ? env.google.redirectUri : env.meta.redirectUri;
}

export async function GET(_request: Request, context: RouteContext) {
  const { user } = await requirePermission("connections:connect");
  const { provider } = await context.params;
  if (!isProvider(provider)) return NextResponse.json({ error: "Unsupported provider." }, { status: 404 });

  try {
    const credentials = await getUserAdProviderCredentials(user.id, provider);
    return NextResponse.json({ configured: Boolean(credentials), redirectUri: redirectUri(provider) });
  } catch (error) {
    console.error(`Unable to load ${provider} Ads credential status`, error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : `Unable to load ${provider} Ads settings.` },
      { status: 500 }
    );
  }
}

export async function POST(request: Request, context: RouteContext) {
  const { user } = await requirePermission("connections:connect");
  const { provider } = await context.params;
  if (!isProvider(provider)) return NextResponse.json({ error: "Unsupported provider." }, { status: 404 });

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (
    Object.values(body).some((value) => typeof value !== "string" || value.length > 4096) ||
    Object.keys(body).some((key) => !/^[a-zA-Z]+$/.test(key))
  ) {
    return NextResponse.json({ error: "Credential values must be text under 4096 characters." }, { status: 400 });
  }

  try {
    await saveUserAdProviderCredentials(user.id, provider, body as Record<string, string>);
    return NextResponse.json({ success: true, configured: true });
  } catch (error) {
    console.error(`Unable to save ${provider} Ads credentials`, error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : `Unable to save ${provider} Ads settings.` },
      { status: 400 }
    );
  }
}
