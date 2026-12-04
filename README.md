# AI Ad Optimization Assistant

AI-powered advertising assistant that connects to Google Ads, Meta Ads, and Microsoft Advertising.
It imports ad data, calculates KPIs, detects changes and problems, investigates reasons with
evidence, explains findings in plain language, and provides recommendations.

**Core principle: the AI analyzes and recommends — the user makes every advertising decision.**

## Tech stack

- **Frontend**: Next.js (App Router) · TypeScript · Tailwind CSS v4 · shadcn/ui-style components
- **Auth**: Supabase Auth (registration, login, logout, email verification, password reset, sessions)
- **Database**: Supabase PostgreSQL with Row Level Security on every organization-scoped table
- **Ads APIs**: Google Ads API, Meta Marketing API, and Microsoft Advertising API (read-only sync; owner-approved Google/Meta campaign pause and enable actions)
- **AI**: OpenAI-compatible chat completions with a whitelisted, audited tool layer
- **Billing**: Stripe (Phase 13)

## Getting started

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
copy .env.example .env      # Windows
# cp .env.example .env      # macOS/Linux
# Fill in Supabase + AI keys; add provider callback URLs as needed

# 3. Create the database (Supabase CLI)
npx supabase link --project-ref <your-project-ref>
npx supabase db push        # applies supabase/migrations/*.sql
# For a new project using the Supabase SQL Editor, run supabase/schema.sql once.
# Then optionally run supabase/seed.sql for industry reference data.

# 4. Run
npm run dev
```

Open http://localhost:3000 → register → create workspace → business profile → connect Google Ads,
Meta Ads, or Microsoft Ads.
The development command assigns a separate `.next-dev-<port>` build directory to each server so
multiple local ports do not overwrite each other's route chunks. Use `npm run dev:3001` to run a
second instance. After changing from a previously started `next dev` server, stop the old server
and restart with these commands, then hard-refresh the browser.
To connect Meta Ads, create your own Meta developer app with Facebook Login, enter its app ID and
app secret on the Connections page, and add the app's displayed callback URL to its valid OAuth
redirect URIs. The app requests read-only
`ads_read` access and `ads_management` for owner-approved campaign pause/enable actions. Meta may
require app review before accounts outside your developer/test roles can use these permissions.
Users with an existing Meta connection must reconnect and grant `ads_management` before executing
Meta campaign actions; the app verifies that permission immediately before the mutation.

To connect Microsoft Ads, create your own Microsoft Entra app with the callback URL shown on the
Connections page, then enter its client ID, client secret, and approved Microsoft Advertising
developer token there. The app requests read-only reporting access.

### Stripe plan pricing

Configure `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`, apply migrations with
`npx supabase db push`, and open **Platform admin → Plans & pricing** to set the
Pro and Agency monthly USD prices. The amount is saved independently from
gateway credentials and is used by the landing page and workspace billing page.
A matching monthly recurring Stripe Price is created or reused when a customer
starts checkout; existing subscribers keep their current Stripe price.
The legacy `STRIPE_PRICE_ID_PRO` and `STRIPE_PRICE_ID_AGENCY` variables are used
as initial Stripe price references when they match the saved plan amount.

### Payment gateway credentials

Apply migration `0013_payment_gateways.sql` after the existing migrations and set
`CREDENTIALS_ENCRYPTION_KEY` to a stable secret before saving payment provider
credentials in **Platform admin → Plans & pricing**. The gateway settings form
stores credentials encrypted and never returns saved secret values to the browser.
Keep the encryption key stable: changing it makes previously saved credentials
unreadable. Enabled Stripe credentials saved here are used for plan-price updates,
Stripe checkout, and webhook verification, and take precedence over the server
environment variables. Checkout remains Stripe-only; Razorpay, PayPal, Cashfree,
and PayU credentials are not yet used to initiate or activate subscriptions.

Each gateway card has a **Connect** button. Stripe connects in one click via
OAuth when `STRIPE_CONNECT_CLIENT_ID` (and optionally
`STRIPE_CONNECT_CLIENT_SECRET`) is set for a Stripe Connect app whose redirect
URI is `<NEXT_PUBLIC_APP_URL>/api/admin/billing/gateways/connect/callback`; the
callback stores the access token, registers the webhook, and enables the
gateway. Razorpay, PayPal, Cashfree, and PayU have no OAuth flow, so their
Connect button opens a dialog where API keys are pasted once and verified live
against the provider API before saving (PayU cannot be verified and is saved
unchecked).

When `NEXT_PUBLIC_APP_URL` is not publicly reachable (e.g. `http://localhost:3000`),
Stripe webhook registration is impossible — Stripe rejects non-public callback
URLs. In that case Stripe connect runs in **local dev mode**: the key is still
validated, saved encrypted, and enabled for checkout, but the webhook endpoint
is skipped and the card shows what is missing. To activate webhooks locally,
expose the app with a tunnel (`ngrok http 3000` or `stripe listen`), point
`NEXT_PUBLIC_APP_URL` at the public URL, restart the dev server, and re-run
setup. Stripe events never activate subscriptions until the webhook is live.

### Testing subscriptions without a public URL

A webhook cannot reach `localhost`, so a real Stripe checkout never activates
the plan locally. Two mechanisms cover this:

1. **Checkout confirmation on return** (works everywhere, including
   production): after a successful payment, Stripe redirects the customer to
   `/api/billing/checkout/confirm?session_id=…`. The server fetches the
   session from Stripe directly (outbound requests work on localhost) and
   writes the same `billing_customers` row the webhook would. Sandbox
   checkouts therefore activate immediately even when the webhook is not
   registered. The webhook remains the primary path in production and the
   confirm route is idempotent with it.
2. **Plan simulator** (development only): **Settings → Billing** (owner)
   includes a **Plan simulator** card that writes the same `billing_customers`
   row without any payment — useful for testing plan limits and the admin
   dashboard. The endpoint is `POST /api/billing/dev-simulate` and returns 404
   in production.

### Create the schema using the Supabase SQL Editor

For a new or empty Supabase project, open **SQL Editor → New query**, paste the
contents of [supabase/schema.sql](supabase/schema.sql), and run it once. This
file is generated from the ordered migrations and includes the tables, indexes,
helper functions, and Row Level Security policies. Optionally run
[supabase/seed.sql](supabase/seed.sql) afterward to insert industry reference
data.

Do not run the consolidated schema over an existing database: the migrations
create tables and policies and are not a reset script. For a linked project,
use `npx supabase db push` so Supabase tracks which migrations have already run.

### Advertising account connections

Set `NEXT_PUBLIC_APP_URL` to the deployed HTTPS app URL. Callback URLs are
derived from it automatically; optional `GOOGLE_ADS_REDIRECT_URI`,
`META_ADS_REDIRECT_URI` (or legacy `META_REDIRECT_URI`), and
`MICROSOFT_ADS_REDIRECT_URI` values can override the derived URLs. Register
each callback URL in the corresponding provider app. OAuth app credentials are
supplied by each user on the Connections page:

- Google Ads: `https://your-app.example.com/api/auth/google/callback`
- Meta Ads: `https://your-app.example.com/api/auth/meta/callback`
- Microsoft Ads: `https://your-app.example.com/api/auth/microsoft/callback`

Google, Meta, and Microsoft credentials are entered by each user on the
Connections page and encrypted at rest. Apply migrations
`0014_user_microsoft_credentials.sql` and
`0015_user_google_meta_credentials.sql` before using those forms. Each user must
register the callback URL shown for the provider in their own app. Google Ads
API access and developer-token approval, Meta app mode/review and permissions,
and Microsoft Advertising developer-token approval are controlled by those
providers and cannot be enabled by this app alone. Redeploy after changing
callback URL environment variables.

## Scripts

| Script              | Purpose                              |
| ------------------- | ------------------------------------ |
| `npm run dev`       | Development server                   |
| `npm run build`     | Production build                     |
| `npm run start`     | Start production server              |
| `npm run typecheck` | TypeScript check (no emit)           |

### Deployment environment settings

Platform administrators can review required and optional environment-variable status at
**Platform admin → Settings**. This page displays variable names and whether a value is present,
never the values themselves. Set secrets and deployment variables in Vercel under
**Project Settings → Environment Variables**, then redeploy. `NEXT_PUBLIC_*` values are included
in the build and require a new deployment after changes. Some credentials can instead be managed
through **Platform admin → AI settings** and **Plans & pricing**.

## Repository layout

```
docs/                     Architecture, module roadmap, DB schema, AI reasoning rules
supabase/migrations/      0001–0015: schema + RLS + monitoring, billing, gateways, and per-user ad credentials
supabase/seed.sql         Initial industry configuration (Module 06)
src/app/(marketing)       Public landing page with header + footer (route group, serves `/`)
src/app/(auth)            Login / register / forgot / reset password
src/app/(app)             Authenticated app: dashboard, campaigns, analytics, chat, …
src/app/onboarding        Workspace + business profile setup
src/app/api               Route handlers (auth, sync, AI chat, reports, webhooks, …)
src/components            UI components (shadcn-style + marketing + domain components)
src/lib/
  config/                 Env validation, feature flags, navigation
  supabase/               Browser/server/admin clients + middleware session refresh
  auth/                   Guards + role/permission system (33) + platform superadmin
  admin/                  Superadmin cross-tenant queries (service-role only)
  analytics/              KPI engine (12), period comparison (14)
  normalization/          Provider → common structure (10)
  google/                 OAuth (7), Ads API client (7/8), sync pipeline (9)
  meta/                   OAuth (27), Marketing API client (28)
  intelligence/           Change tracking (15), history (16), anomalies (17),
                          business events (18), seasonality (19)
  ai/                     Context builder (20), tools (21), reasoning (22),
                          LLM client + chat loop (23), recommendations (25)
  reports/                Weekly report (30), export CSV/PDF (31)
  notifications/          Notification service (32)
  billing/                Stripe (35) · usage/ tracker (36)
  audit/                  Audit logging (37) · monitoring/ (38)
  mcp/                    MCP tool registry (39)
  agency/                 Multi-client management (40)
  actions/                Controlled ad actions with human approval (41)
scripts/mcp-server.ts     MCP stdio entry point (39)
```

## Documentation

- [Architecture](docs/architecture.md)
- [Module roadmap — all 41 modules](docs/modules.md)
- [Next enhancement roadmap](docs/next-enhancement-roadmap.md)
- [Database schema](docs/database-schema.md)
- [AI reasoning rules](docs/ai-reasoning.md)

## Non-negotiable rules

1. The AI never changes budgets, campaigns, bids, or ads — recommendations require human approval.
2. The application (not the AI) calculates every KPI.
3. The AI gets only whitelisted, read-only, organization-scoped tools — no raw DB access.
4. Every conclusion is backed by evidence; insufficient evidence → low confidence + "investigate".
5. Observed account history is always distinguished from industry assumptions.
6. OAuth tokens are encrypted at rest and never leave the server.
