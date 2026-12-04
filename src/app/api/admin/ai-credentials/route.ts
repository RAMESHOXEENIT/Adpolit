import { NextResponse } from "next/server";

import { writeAuditLog } from "@/lib/audit/logger";
import {
  getOpenAiApiKeyStatus,
  removeOpenAiApiKey,
  saveOpenAiApiKey,
} from "@/lib/ai/platform-credentials";
import { requireSuperadmin } from "@/lib/auth/guards";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function PUT(request: Request) {
  const { user } = await requireSuperadmin();
  const body: unknown = await request.json().catch(() => null);
  if (!isRecord(body) || typeof body.apiKey !== "string") {
    return NextResponse.json({ error: "Enter a valid OpenAI API key." }, { status: 400 });
  }

  const apiKey = body.apiKey.trim();
  if (!apiKey || apiKey.length > 2048 || /\s/.test(apiKey)) {
    return NextResponse.json(
      { error: "The API key must be non-empty, contain no spaces, and be 2,048 characters or fewer." },
      { status: 400 }
    );
  }

  try {
    await saveOpenAiApiKey(apiKey);
    await writeAuditLog({
      organizationId: null,
      actorUserId: user.id,
      action: "platform.ai_credentials.updated",
      entityType: "ai_provider",
      entityId: "openai",
      metadata: { provider: "openai" },
    });
    return NextResponse.json({ success: true, status: await getOpenAiApiKeyStatus() });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to save the OpenAI API key.";
    const status = message.includes("Apply Supabase migration 0022") ? 503 : 500;
    console.error("Unable to save OpenAI platform credentials", error);
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE() {
  const { user } = await requireSuperadmin();

  try {
    const removed = await removeOpenAiApiKey();
    if (removed) {
      await writeAuditLog({
        organizationId: null,
        actorUserId: user.id,
        action: "platform.ai_credentials.removed",
        entityType: "ai_provider",
        entityId: "openai",
        metadata: { provider: "openai" },
      });
    }
    return NextResponse.json({ success: true, status: await getOpenAiApiKeyStatus() });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to remove the OpenAI API key.";
    const status = message.includes("Apply Supabase migration 0022") ? 503 : 500;
    console.error("Unable to remove OpenAI platform credentials", error);
    return NextResponse.json({ error: message }, { status });
  }
}
