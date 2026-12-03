import { NextResponse } from "next/server";

import { requirePermission } from "@/lib/auth/guards";
import {
  buildRecommendation,
  decideRecommendation,
  listRecommendations,
  saveRecommendation,
} from "@/lib/ai/recommendations";
import { buildAiContext } from "@/lib/ai/context-builder";
import { writeAuditLog } from "@/lib/audit/logger";

/**
 * Module 26 — Recommendation Center API
 * GET  → list recommendations
 * POST → decide on one (accept | reject | dismiss | completed)
 * An AI recommendation is never treated as an executed advertising action.
 */

const VALID_DECISIONS = new Set(["accepted", "rejected", "dismissed", "completed"]);

export async function GET() {
  const { organizationId } = await requirePermission("recommendations:view");
  const recommendations = await listRecommendations(organizationId);
  return NextResponse.json({ recommendations });
}

export async function POST(request: Request) {
  const { organizationId, user } = await requirePermission("recommendations:decide");
  let body: { action?: string; id?: string; decision?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (body.action === "generate") {
    try {
      const openRecommendations = await listRecommendations(organizationId, "open");
      if (openRecommendations.length > 0) {
        return NextResponse.json(
          { error: "Resolve your open recommendation before generating another." },
          { status: 409 },
        );
      }

      const context = await buildAiContext({
        organizationId,
        question: "Create a simple recommendation from recent account performance.",
      });
      const recommendation = buildRecommendation(context);
      if (recommendation.evidence.length === 0) {
        return NextResponse.json(
          {
            error: "No significant KPI changes found. Sync account data and try again after performance changes are available.",
          },
          { status: 422 },
        );
      }

      const saved = await saveRecommendation(organizationId, recommendation);
      await writeAuditLog({
        organizationId,
        actorUserId: user.id,
        action: "recommendation.generated",
        entityType: "recommendation",
        entityId: saved.id,
        metadata: { title: saved.title },
      });
      return NextResponse.json({ recommendation: saved }, { status: 201 });
    } catch (error) {
      console.error("Unable to generate recommendation", error);
      return NextResponse.json(
        { error: "Unable to generate a recommendation right now. Please try again." },
        { status: 500 },
      );
    }
  }

  if (!body.id || !VALID_DECISIONS.has(body.decision ?? "")) {
    return NextResponse.json({ error: "id and a valid decision are required" }, { status: 400 });
  }

  try {
    await decideRecommendation(
      organizationId,
      body.id,
      body.decision as "accepted" | "rejected" | "dismissed" | "completed",
      user.id,
    );

    await writeAuditLog({
      organizationId,
      actorUserId: user.id,
      action: "recommendation.decided",
      entityType: "recommendation",
      entityId: body.id,
      metadata: { decision: body.decision },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to update recommendation.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
