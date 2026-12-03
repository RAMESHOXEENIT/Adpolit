import { NextResponse } from "next/server";

import { requirePermission } from "@/lib/auth/guards";
import { buildAiContext } from "@/lib/ai/context-builder";
import { runChatTurn, type ChatMessage } from "@/lib/ai/client";
import { createClient } from "@/lib/supabase/server";
import { getUsage, recordUsage, wouldExceedLimit } from "@/lib/usage/tracker";
import { withMonitoring } from "@/lib/monitoring";

/**
 * Module 23 — AI Chat
 *
 * 1. Build evidence pack (Module 20) — server side, deterministic
 * 2. Run the model with whitelisted tools only (Module 21)
 * 3. Enforce the reasoning structure (Module 22/24)
 * 4. Persist conversation + record usage
 */
export async function POST(request: Request) {
  try {
    const { organizationId, user, role } = await requirePermission("chat:use");
    const usage = await getUsage(organizationId);
    if (wouldExceedLimit(usage, "aiTokens")) {
      return NextResponse.json(
        { error: "Monthly AI request limit reached. Upgrade your plan to continue." },
        { status: 429 }
      );
    }
    const body = (await request.json()) as {
      conversationId?: string;
      message?: string;
    };

    if (!body.message?.trim()) {
      return NextResponse.json({ error: "message required" }, { status: 400 });
    }
    const message = body.message;

    const supabase = await createClient();

    // Load or create conversation.
    let conversationId = body.conversationId ?? null;
    if (conversationId) {
      const { data: existing } = await supabase
        .from("ai_conversations")
        .select("id")
        .eq("id", conversationId)
        .eq("organization_id", organizationId)
        .maybeSingle();
      if (!existing) conversationId = null;
    }
    if (!conversationId) {
      const { data: created } = await supabase
        .from("ai_conversations")
        .insert({
          organization_id: organizationId,
          user_id: user.id,
          title: message.slice(0, 80),
        })
        .select("id")
        .single();
      conversationId = created?.id ?? null;
    }
    if (!conversationId) {
      return NextResponse.json({ error: "Failed to create conversation" }, { status: 500 });
    }

    // Prior messages for context.
    const { data: history } = await supabase
      .from("ai_messages")
      .select("role, content")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true });

    await supabase.from("ai_messages").insert({
      conversation_id: conversationId,
      organization_id: organizationId,
      role: "user",
      content: message,
    });

    const { data: profile } = await supabase
      .from("business_profiles")
      .select("*")
      .eq("organization_id", organizationId)
      .maybeSingle();

    // Module 20 — evidence pack.
    const contextPack = await withMonitoring("ai.context", () =>
      buildAiContext({
        organizationId,
        question: message,
        businessProfile: profile as never,
      })
    );

    const chatMessages: ChatMessage[] = [
      ...((history ?? []) as Array<{ role: "user" | "assistant" | "tool"; content: string }>).map((m) => ({
        role: m.role,
        content: m.content,
      })),
      { role: "user", content: message },
    ];

    const { reply, toolCalls, tokensUsed } = await withMonitoring("ai.chat", () =>
      runChatTurn({
        messages: chatMessages,
        contextPack,
        toolCtx: { organizationId, actorUserId: user.id },
      })
    );

    await supabase.from("ai_messages").insert({
      conversation_id: conversationId,
      organization_id: organizationId,
      role: "assistant",
      content: reply,
      structured: {
        tool_calls: toolCalls,
        period: contextPack.period,
        confidence_note: "Confidence is stated in the answer body.",
        user_role: role,
      } as never,
    });

    await recordUsage({ organizationId, metric: "ai_request" });
    if (tokensUsed > 0) {
      await recordUsage({ organizationId, metric: "ai_tokens", value: tokensUsed });
    }

    return NextResponse.json({ conversationId, reply, toolCalls });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
