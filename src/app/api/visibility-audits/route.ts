import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";

import { requirePermission } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { auditUrl, saveAudit } from "@/lib/seo/auditor";
import { countVisibilityAuditsSince, getUsage } from "@/lib/usage/tracker";
import { getPlanPricing } from "@/lib/billing/plans";

/**
 * Module 39 — Website Visibility Audits
 * POST: Run a new visibility audit on a URL (plan-quota enforced, SSRF-protected)
 * GET: List existing audits for the organization
 */

function isValidUrl(url: unknown): url is string {
  if (typeof url !== "string" || url.length < 4 || url.length > 2048) {
    return false;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  try {
    const { organizationId, user } = await requirePermission("reports:create");

    // Read body safely.
    let body: { url?: string };
    try {
      body = (await request.json()) as { url?: string };
    } catch {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }

    if (!isValidUrl(body.url)) {
      return NextResponse.json(
        { error: "A valid http/https URL is required" },
        { status: 400 },
      );
    }

    const supabase = await createClient();

    // Check plan-based quota before running the (potentially expensive) audit.
    const usage = await getUsage(organizationId);
    const pricing = await getPlanPricing();
    const quota = pricing[usage.plan].limits.visibilityAuditsPerMonth;
    const currentMonthCount = await countVisibilityAuditsSince(
      organizationId,
      monthStartUtc().toISOString(),
    );

    if (currentMonthCount >= quota) {
      return NextResponse.json(
        {
          error: `Monthly audit quota reached (${currentMonthCount}/${quota} used). Upgrade to Pro or Agency for more audits.`,
          quota,
          used: currentMonthCount,
        },
        { status: 403 },
      );
    }

    const result = await auditUrl(body.url);
    const saved = await saveAudit(supabase, organizationId, body.url, result);
    revalidateTag("usage");

    return NextResponse.json({ audit: saved, result });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

function monthStartUtc(): Date {
  const date = new Date();
  date.setUTCDate(1);
  date.setUTCHours(0, 0, 0, 0);
  return date;
}

export async function GET() {
  try {
    const { supabase, organizationId } = await requirePermission("reports:view");
    const { data, error } = await supabase
      .from("visibility_audits")
      .select("*")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(`Unable to load audits: ${error.message}`);
    return NextResponse.json({ audits: data ?? [] });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}