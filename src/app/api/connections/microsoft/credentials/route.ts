import { NextResponse } from "next/server";

import { requirePermission } from "@/lib/auth/guards";
import {
  getMicrosoftUserCredentials,
  saveMicrosoftUserCredentials,
} from "@/lib/microsoft/user-credentials";
import { env } from "@/lib/config/env";

export async function GET() {
  const { user } = await requirePermission("connections:connect");
  try {
    const credentials = await getMicrosoftUserCredentials(user.id);
    return NextResponse.json({
      configured: Boolean(credentials),
      redirectUri: env.microsoftAds.redirectUri,
    });
  } catch (error) {
    console.error("Unable to load Microsoft Ads credentials status", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to load Microsoft Ads settings." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const { user } = await requirePermission("connections:connect");
  let body: { clientId?: unknown; clientSecret?: unknown; developerToken?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (
    [body.clientId, body.clientSecret, body.developerToken].some(
      (value) => value !== undefined && (typeof value !== "string" || value.length > 4096)
    )
  ) {
    return NextResponse.json({ error: "Microsoft Ads credentials must be text under 4096 characters." }, { status: 400 });
  }

  try {
    await saveMicrosoftUserCredentials(user.id, {
      clientId: typeof body.clientId === "string" ? body.clientId : "",
      clientSecret: typeof body.clientSecret === "string" ? body.clientSecret : "",
      developerToken: typeof body.developerToken === "string" ? body.developerToken : "",
    });
    return NextResponse.json({ success: true, configured: true });
  } catch (error) {
    console.error("Unable to save Microsoft Ads credentials", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to save Microsoft Ads settings." },
      { status: 400 }
    );
  }
}
