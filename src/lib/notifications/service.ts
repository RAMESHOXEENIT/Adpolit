import type { Notification } from "@/types/database";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, isEmailConfigured } from "@/lib/email/client";
import {
  subscriptionActivatedEmail,
  subscriptionPaymentFailedEmail,
  subscriptionCanceledEmail,
  subscriptionPastDueEmail,
} from "@/lib/email/templates";
import { env } from "@/lib/config/env";

/**
 * Module 32 — Notifications
 *
 * Triggered by: CPL increase, lead decrease, campaign stopped, budget change,
 * sync failure, new recommendation, weekly report ready, subscription events.
 */

export type NotificationType =
  | "cpl_increase"
  | "lead_decrease"
  | "campaign_stopped"
  | "budget_changed"
  | "sync_failed"
  | "new_recommendation"
  | "weekly_report_ready"
  | "subscription_activated"
  | "subscription_payment_failed"
  | "subscription_canceled"
  | "subscription_past_due";

export interface NotifyOptions {
  organizationId: string;
  type: NotificationType;
  title: string;
  body?: string;
  /** Optional user email to send an email notification in addition to in-app. */
  emailTo?: string;
  /** Template data for subscription emails. */
  templateData?: {
    plan?: string;
    amount?: number;
    currency?: string;
    organizationName?: string;
  };
}

export async function notify(opts: NotifyOptions): Promise<void> {
  try {
    const admin = createAdminClient();
    await admin.from("notifications").insert({
      organization_id: opts.organizationId,
      type: opts.type,
      title: opts.title,
      body: opts.body ?? null,
    });
  } catch (err) {
    console.error("[notifications] failed to create notification", err);
  }

  // Send email for subscription events if email is configured and a recipient is provided.
  if (opts.emailTo && isEmailConfigured()) {
    try {
      await sendSubscriptionEmail(opts);
    } catch (err) {
      console.error("[notifications] failed to send subscription email", err);
    }
  }
}

async function sendSubscriptionEmail(opts: NotifyOptions): Promise<void> {
  const to = opts.emailTo;
  if (!to) return;
  const plan = opts.templateData?.plan ?? "pro";
  const amount = opts.templateData?.amount ?? 0;
  const currency = opts.templateData?.currency ?? "usd";
  const organizationName =
    opts.templateData?.organizationName ?? env.app.url;

  switch (opts.type) {
    case "subscription_activated":
      await sendEmail({
        to,
        ...subscriptionActivatedEmail({ to, plan, amount, currency, organizationName }),
      });
      break;
    case "subscription_payment_failed":
      await sendEmail({
        to,
        ...subscriptionPaymentFailedEmail({ to, plan, organizationName }),
      });
      break;
    case "subscription_canceled":
      await sendEmail({
        to,
        ...subscriptionCanceledEmail({ to, plan, organizationName }),
      });
      break;
    case "subscription_past_due":
      await sendEmail({
        to,
        ...subscriptionPastDueEmail({ to, plan, organizationName }),
      });
      break;
    default:
      // Non-subscription types don't get email by default.
      break;
  }
}

export async function listNotifications(
  organizationId: string,
  opts: { unreadOnly?: boolean; limit?: number } = {}
): Promise<Notification[]> {
  const admin = createAdminClient();
  let q = admin
    .from("notifications")
    .select("*")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .limit(opts.limit ?? 50);
  if (opts.unreadOnly) q = q.is("read_at", null);
  const { data } = await q;
  return (data as Notification[]) ?? [];
}

export async function markRead(organizationId: string, notificationId: string): Promise<void> {
  const admin = createAdminClient();
  await admin
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("organization_id", organizationId)
    .eq("id", notificationId);
}
