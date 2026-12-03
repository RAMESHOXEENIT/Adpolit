# Module Roadmap — 41 Modules / 17 Phases

Status legend: ✅ core workflow implemented · 🔧 partial, externally dependent, or intentionally scoped · ⬜ not started

## Phase 1 — Foundation

| #  | Module                  | Status | Location |
| -- | ----------------------- | :----: | -------- |
| 01 | Project Setup           | ✅ | `package.json`, `tsconfig.json`, `next.config.ts`, `.env.example`, `src/lib/config/env.ts` |
| 02 | Supabase Configuration  | ✅ | `src/lib/supabase/{browser,server,admin,middleware}.ts`, `supabase/migrations/0001` |
| 03 | Authentication          | ✅ | `src/app/(auth)/*`, `src/app/auth/callback`, `src/middleware.ts` |

## Phase 2 — Business Setup

| #  | Module             | Status | Location |
| -- | ------------------ | :----: | -------- |
| 04 | Organization / Workspace | ✅ | `src/app/onboarding`, `src/app/api/organizations`, `src/components/org-switcher.tsx` |
| 05 | Business Profile   | ✅ | `src/app/onboarding/business-profile`, `src/app/api/business-profile` |
| 06 | Industry Configuration | ✅ | `src/lib/industry/config.ts` (chiropractic, dental, med spa, salon, HVAC, plumbing, roofing, legal) |

## Phase 3 — Google Ads Integration

| #  | Module             | Status | Location |
| -- | ------------------ | :----: | -------- |
| 07 | Google OAuth       | ✅ | `src/lib/google/oauth.ts`, `src/lib/security/credentials.ts`, `src/app/api/auth/google*` |
| 08 | Account Selection  | ✅ | `src/app/(app)/connections/google/select`, `src/app/api/connections/google/select` |
| 09 | Advertising Data Sync | ✅ | `src/lib/google/{ads-client,sync}.ts`, `src/lib/microsoft/{ads-client,sync}.ts`, `src/app/api/sync` — Google and Microsoft campaigns, ad groups, ads, daily metrics, and snapshot change detection |

## Phase 4 — Advertising Data

| #  | Module             | Status | Location |
| -- | ------------------ | :----: | -------- |
| 10 | Data Normalization | ✅ | `src/lib/normalization/index.ts` |
| 11 | Performance Data   | ✅ | `performance_data` table, sync upserts |

## Phase 5 — KPI & Analytics

| #  | Module             | Status | Location |
| -- | ------------------ | :----: | -------- |
| 12 | KPI Engine         | ✅ | `src/lib/analytics/kpi.ts` (CTR, CPC, CPL, CPA, CVR, ROAS) |
| 13 | Dashboard          | ✅ | `src/app/(app)/dashboard` — KPI cards + daily spend/leads/CPL trend |
| 14 | Period Comparison  | ✅ | `src/lib/analytics/periods.ts`, `compareKPIs` deltas |

## Phase 6 — Understanding What Changed

| #  | Module             | Status | Location |
| -- | ------------------ | :----: | -------- |
| 15 | Campaign Change Tracking | ✅ | `src/lib/intelligence/changes.ts` (diff + persistence) |
| 16 | Historical Analysis | ✅ | `src/lib/intelligence/history.ts` |
| 17 | Anomaly Detection | ✅ | `src/lib/intelligence/anomalies.ts` (threshold rules + severity), `src/lib/intelligence/sync-analysis.ts` (persisted weekly comparisons) |
| 18 | Business Events    | ✅ | `src/lib/intelligence/business-events.ts`, `src/app/api/business-events` |
| 19 | Seasonality        | ✅ | `src/lib/intelligence/seasonality.ts` (observed vs assumption) |

## Phase 8/9 — AI Intelligence & UX

| #  | Module             | Status | Location |
| -- | ------------------ | :----: | -------- |
| 20 | AI Context Builder | ✅ | `src/lib/ai/context-builder.ts` |
| 21 | AI Tool Layer      | ✅ | `src/lib/ai/tools.ts` (9 read-only tools, audited); OpenAI and Anthropic adapters |
| 22 | AI Reasoning Engine | ✅ | `src/lib/ai/reasoning.ts` |
| 23 | AI Chat            | ✅ | `src/app/(app)/chat`, `src/app/api/ai/chat`, `src/lib/ai/client.ts` (token usage recorded) |
| 24 | AI Explanation     | ✅ | structured sections enforced by system prompt + UI renderer |

## Phase 10 — Recommendations

| #  | Module             | Status | Location |
| -- | ------------------ | :----: | -------- |
| 25 | Recommendation Engine | ✅ | `src/lib/ai/recommendations.ts` |
| 26 | Recommendation Center | ✅ | `src/app/(app)/recommendations`, `src/app/api/recommendations` |

## Phase 11 — Meta Ads

| #  | Module             | Status | Location |
| -- | ------------------ | :----: | -------- |
| 27 | Meta OAuth         | ✅ | `src/lib/meta/oauth.ts`, `src/app/api/auth/meta*`, per-user ad-account selection; `ads_read` and `ads_management` permissions |
| 28 | Meta Marketing API | ✅ | `src/lib/meta/marketing-client.ts` (Graph API v26.0), `src/lib/meta/sync.ts` (read-only campaign + daily insights sync) |
| 29 | Cross-Platform Analytics | ✅ | Shared KPI engine with Google, Meta, and Microsoft platform filters in analytics |

## Phase 12 — Reports & Notifications

| #  | Module             | Status | Location |
| -- | ------------------ | :----: | -------- |
| 30 | Weekly AI Report   | ✅ | `src/lib/reports/weekly.ts` |
| 31 | Report Builder     | ✅ | `src/app/(app)/reports`, `src/lib/reports/export.ts` (CSV/PDF exports) |
| 32 | Notifications      | 🔧 | `src/lib/notifications/service.ts` (in-app notifications; email/channel delivery remains unconfigured) |

## Phase 13 — Users & Billing

| #  | Module             | Status | Location |
| -- | ------------------ | :----: | -------- |
| 33 | Users & Permissions | ✅ | `src/lib/auth/guards.ts`, team role management and Supabase Auth invitations; platform superadmin console at `/admin` (users, organizations, reports, billing) — see [Architecture](architecture.md) |
| 34 | Settings           | ✅ | `src/app/(app)/settings/*` |
| 35 | Billing            | ✅ | `src/lib/billing/stripe.ts`, checkout, customer portal, subscription and invoice-status webhooks; one-click gateway connect (`src/lib/billing/gateway-connect.ts` OAuth for Stripe, `src/lib/billing/gateway-verify.ts` live key checks for Razorpay/PayPal/Cashfree) |
| 36 | Usage Management   | ✅ | `src/lib/usage/tracker.ts`, `api/usage` (requests, tokens, connected-account and report limits) |

## Phase 14 — Security & Monitoring

| #  | Module             | Status | Location |
| -- | ------------------ | :----: | -------- |
| 37 | Audit Logs         | ✅ | `src/lib/audit/logger.ts`, settings/audit |
| 38 | System Monitoring  | 🔧 | `src/lib/monitoring/index.ts`, migration 0009 (durable metric events; external APM/alert delivery remains optional) |

## Phase 15–17 — Advanced

| #  | Module             | Status | Location |
| -- | ------------------ | :----: | -------- |
| 39 | MCP Server         | 🔧 | `src/lib/mcp/registry.ts`, `scripts/mcp-server.ts` (tool registry exists; authenticated transport not wired) |
| 40 | Agency Management  | 🔧 | `src/lib/agency/service.ts`, migration 0006 (agency-client listing and account counts; consent/invitation, white-label settings and portal workflows remain) |
| 41 | Controlled Ad Actions | 🔧 | `src/lib/actions/controller.ts`, `/actions` and `/api/actions` (owner-approved Google/Meta pause/enable; Meta `ads_management` checked at execution; other mutations require additional authorization) |

## MVP definition (Section 8)

Core workflows are implemented, but production readiness still requires live
provider credential setup and end-to-end validation. Remaining scoped work
includes Microsoft ad-group/ad performance, external notification/APM delivery,
authenticated MCP transport, full agency consent/portal flows, and additional
approved action types.

## Microsoft Advertising (additional provider)

Microsoft Advertising uses the Microsoft identity platform and the Advertising API v13.
Configure `MICROSOFT_ADS_REDIRECT_URI` for the app and register that callback in each user's
own Entra app. Each user supplies their Microsoft OAuth client ID, client secret, and approved
Microsoft Advertising developer token on the Connections page. After migration
`0014_user_microsoft_credentials.sql` is applied, these settings are encrypted per user. The
integration stores encrypted user tokens and their associated app credentials on each connection,
validates account access before selection, and imports read-only campaign/ad-group/ad metadata
plus campaign-level daily performance. Microsoft Ads sync does not yet import ad-group- or
ad-level performance.
