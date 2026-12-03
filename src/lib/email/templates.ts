/**
 * Module 32 — Email templates for subscription and billing events.
 *
 * All templates return { subject, html, text } for use with sendEmail().
 */

import { env } from "@/lib/config/env";

const APP_URL = env.app.url;

export function subscriptionActivatedEmail(opts: {
  to: string;
  plan: string;
  amount: number;
  currency: string;
  organizationName: string;
}) {
  const subject = `Your ${opts.plan} subscription is active`;
  const html = `
<!DOCTYPE html>
<html>
<body style="font-family: system-ui, -apple-system, sans-serif; line-height: 1.6; color: #1f2937; max-width: 600px; margin: 0 auto; padding: 24px;">
  <div style="background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%); color: white; padding: 32px; border-radius: 12px 12px 0 0;">
    <h1 style="margin: 0; font-size: 24px;">AdPilot AI</h1>
    <p style="margin: 8px 0 0; opacity: 0.9;">Subscription activated</p>
  </div>
  <div style="background: #f8fafc; padding: 32px; border-radius: 0 0 12px 12px; border: 1px solid #e2e8f0;">
    <h2 style="margin-top: 0; font-size: 20px;">Hello from AdPilot AI</h2>
    <p>Your workspace <strong>${opts.organizationName}</strong> is now on the <strong>${opts.plan}</strong> plan.</p>
    <table style="width: 100%; border-collapse: collapse; margin: 24px 0;">
      <tr><td style="padding: 8px 0; border-bottom: 1px solid #e2e8f0;">Plan</td><td style="padding: 8px 0; border-bottom: 1px solid #e2e8f0; text-align: right;"><strong>${opts.plan.charAt(0).toUpperCase() + opts.plan.slice(1)}</strong></td></tr>
      <tr><td style="padding: 8px 0; border-bottom: 1px solid #e2e8f0;">Amount</td><td style="padding: 8px 0; border-bottom: 1px solid #e2e8f0; text-align: right;"><strong>${opts.currency.toUpperCase()} ${(opts.amount / 100).toFixed(2)}</strong></td></tr>
      <tr><td style="padding: 8px 0; border-bottom: 1px solid #e2e8f0;">Status</td><td style="padding: 8px 0; border-bottom: 1px solid #e2e8f0; text-align: right;"><span style="color: #10b981; font-weight: 600;">Active</span></td></tr>
    </table>
    <p>You can manage your subscription anytime in <a href="${APP_URL}/settings/billing" style="color: #3b82f6;">Settings → Billing</a>.</p>
    <p style="margin-top: 32px; font-size: 14px; color: #6b7280;">Need help? Reply to this email or contact support.</p>
  </div>
</body>
</html>
  `;
  const text = `Your ${opts.plan} subscription is active. Your workspace ${opts.organizationName} is now subscribed. Manage your subscription at ${APP_URL}/settings/billing.`;
  return { subject, html, text };
}

export function subscriptionPaymentFailedEmail(opts: {
  to: string;
  plan: string;
  organizationName: string;
}) {
  const subject = `Payment failed for your ${opts.plan} subscription`;
  const html = `
<!DOCTYPE html>
<html>
<body style="font-family: system-ui, -apple-system, sans-serif; line-height: 1.6; color: #1f2937; max-width: 600px; margin: 0 auto; padding: 24px;">
  <div style="background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%); color: white; padding: 32px; border-radius: 12px 12px 0 0;">
    <h1 style="margin: 0; font-size: 24px;">AdPilot AI</h1>
    <p style="margin: 8px 0 0; opacity: 0.9;">Payment action required</p>
  </div>
  <div style="background: #f8fafc; padding: 32px; border-radius: 0 0 12px 12px; border: 1px solid #e2e8f0;">
    <h2 style="margin-top: 0; font-size: 20px;">Payment failed</h2>
    <p>We were unable to process your payment for the <strong>${opts.plan}</strong> plan on workspace <strong>${opts.organizationName}</strong>.</p>
    <p>Please update your payment method to avoid service interruption.</p>
    <a href="${APP_URL}/settings/billing" style="display: inline-block; background: #f59e0b; color: white; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: 600; margin: 16px 0;">Update Payment Method</a>
    <p style="margin-top: 32px; font-size: 14px; color: #6b7280;">Questions? Reply to this email or contact support.</p>
  </div>
</body>
</html>
  `;
  const text = `Payment failed for your ${opts.plan} subscription on workspace ${opts.organizationName}. Please update your payment method at ${APP_URL}/settings/billing.`;
  return { subject, html, text };
}

export function subscriptionCanceledEmail(opts: {
  to: string;
  plan: string;
  organizationName: string;
}) {
  const subject = `Your ${opts.plan} subscription has been canceled`;
  const html = `
<!DOCTYPE html>
<html>
<body style="font-family: system-ui, -apple-system, sans-serif; line-height: 1.6; color: #1f2937; max-width: 600px; margin: 0 auto; padding: 24px;">
  <div style="background: linear-gradient(135deg, #64748b 0%, #475569 100%); color: white; padding: 32px; border-radius: 12px 12px 0 0;">
    <h1 style="margin: 0; font-size: 24px;">AdPilot AI</h1>
    <p style="margin: 8px 0 0; opacity: 0.9;">Subscription canceled</p>
  </div>
  <div style="background: #f8fafc; padding: 32px; border-radius: 0 0 12px 12px; border: 1px solid #e2e8f0;">
    <h2 style="margin-top: 0; font-size: 20px;">Your subscription has been canceled</h2>
    <p>Your <strong>${opts.plan}</strong> plan for workspace <strong>${opts.organizationName}</strong> has been canceled.</p>
    <p>You'll continue to have access until the end of your current billing period.</p>
    <a href="${APP_URL}/settings/billing" style="display: inline-block; background: #3b82f6; color: white; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: 600; margin: 16px 0;">Reactivate Subscription</a>
    <p style="margin-top: 32px; font-size: 14px; color: #6b7280;">We're sorry to see you go. If there's anything we could do better, please let us know.</p>
  </div>
</body>
</html>
  `;
  const text = `Your ${opts.plan} subscription has been canceled. You'll have access until the end of your current billing period. Reactivate at ${APP_URL}/settings/billing.`;
  return { subject, html, text };
}

export function subscriptionPastDueEmail(opts: {
  to: string;
  plan: string;
  organizationName: string;
}) {
  const subject = `Your ${opts.plan} subscription is past due`;
  const html = `
<!DOCTYPE html>
<html>
<body style="font-family: system-ui, -apple-system, sans-serif; line-height: 1.6; color: #1f2937; max-width: 600px; margin: 0 auto; padding: 24px;">
  <div style="background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%); color: white; padding: 32px; border-radius: 12px 12px 0 0;">
    <h1 style="margin: 0; font-size: 24px;">AdPilot AI</h1>
    <p style="margin: 8px 0 0; opacity: 0.9;">Subscription past due</p>
  </div>
  <div style="background: #f8fafc; padding: 32px; border-radius: 0 0 12px 12px; border: 1px solid #e2e8f0;">
    <h2 style="margin-top: 0; font-size: 20px;">Payment overdue</h2>
    <p>Your <strong>${opts.plan}</strong> subscription for workspace <strong>${opts.organizationName}</strong> is past due.</p>
    <p>Please update your payment method to restore full access.</p>
    <a href="${APP_URL}/settings/billing" style="display: inline-block; background: #ef4444; color: white; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: 600; margin: 16px 0;">Update Payment Method</a>
    <p style="margin-top: 32px; font-size: 14px; color: #6b7280;">Questions? Reply to this email or contact support.</p>
  </div>
</body>
</html>
  `;
  const text = `Your ${opts.plan} subscription is past due. Please update your payment method at ${APP_URL}/settings/billing.`;
  return { subject, html, text };
}

export function getOrganizationName(organizationId: string): string {
  return "Your Workspace";
}
