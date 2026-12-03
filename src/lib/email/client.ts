/**
 * Module 32 — Email client for notifications.
 *
 * Provider-agnostic email delivery. Supports:
 * - Resend (RESEND_API_KEY)
 * - SendGrid (SENDGRID_API_KEY)
 * - Generic HTTP endpoint (EMAIL_API_URL + EMAIL_API_KEY)
 *
 * Falls back to console logging when no provider is configured, so the app
 * never crashes due to missing email configuration in development.
 */

type EmailProvider = "resend" | "sendgrid" | "generic" | "none";

function detectProvider(): EmailProvider {
  if (process.env.RESEND_API_KEY) return "resend";
  if (process.env.SENDGRID_API_KEY) return "sendgrid";
  if (process.env.EMAIL_API_URL && process.env.EMAIL_API_KEY) return "generic";
  return "none";
}

const FROM_EMAIL = process.env.EMAIL_FROM ?? "noreply@yourdomain.com";
const FROM_NAME = process.env.EMAIL_FROM_NAME ?? "AdPilot AI";

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export async function sendEmail(message: EmailMessage): Promise<void> {
  const provider = detectProvider();
  if (provider === "none") {
    console.warn("[email] No email provider configured. Message not sent:", message.subject);
    return;
  }

  try {
    switch (provider) {
      case "resend":
        await sendViaResend(message);
        break;
      case "sendgrid":
        await sendViaSendGrid(message);
        break;
      case "generic":
        await sendViaGeneric(message);
        break;
    }
  } catch (err) {
    console.error("[email] Failed to send email:", err);
    throw err;
  }
}

async function sendViaResend(message: EmailMessage): Promise<void> {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: `${FROM_NAME} <${FROM_EMAIL}>`,
      to: [message.to],
      subject: message.subject,
      html: message.html,
      text: message.text,
    }),
  });
  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(`Resend API error (${response.status}): ${errorText}`);
  }
}

async function sendViaSendGrid(message: EmailMessage): Promise<void> {
  const response = await fetch("https://api.sendgrid.com/v3/mail/send", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.SENDGRID_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      personalizations: [{ to: [{ email: message.to }] }],
      from: { email: FROM_EMAIL, name: FROM_NAME },
      subject: message.subject,
      content: [
        { type: "text/html", value: message.html },
        ...(message.text ? [{ type: "text/plain", value: message.text }] : []),
      ],
    }),
  });
  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(`SendGrid API error (${response.status}): ${errorText}`);
  }
}

async function sendViaGeneric(message: EmailMessage): Promise<void> {
  const response = await fetch(process.env.EMAIL_API_URL!, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.EMAIL_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
      from: `${FROM_NAME} <${FROM_EMAIL}>`,
    }),
  });
  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(`Generic email API error (${response.status}): ${errorText}`);
  }
}

export function isEmailConfigured(): boolean {
  return detectProvider() !== "none";
}
