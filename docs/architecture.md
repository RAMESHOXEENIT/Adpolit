# Architecture

## Data flow (core principle)

```
Advertising Platform (Google Ads / Meta Ads / Microsoft Advertising)
        ↓ API
Data Collection (OAuth → sync jobs)
        ↓
Normalization (Module 10 — one shared structure)
        ↓
KPI Engine (Module 12 — the APP calculates metrics, never the AI)
        ↓
Analytics (Dashboard 13 · Period comparison 14 · Changes 15 · History 16 · Anomalies 17)
        ↓
AI Context (Module 20 — evidence pack assembled server-side)
        ↓
AI Tools (Module 21 — whitelisted, read-only, org-scoped, audited)
        ↓
AI Reasoning (Module 22 — observation → evidence → causes → context → confidence)
        ↓
Recommendation (Modules 25/26 — structured, advisory only)
        ↓
HUMAN decides
```

## Security model

| Layer          | Mechanism                                                                 |
| -------------- | ------------------------------------------------------------------------- |
| App auth       | Supabase Auth (sessions, email verification, password reset)              |
| Data isolation | Postgres RLS — `is_org_member(org)` / `has_org_role(org, role)` functions |
| Ad credentials | AES-256-GCM encryption at rest (`src/lib/security/credentials.ts`)        |
| Frontend       | Never receives OAuth tokens, credentials, or service-role keys            |
| AI access      | Fixed tool whitelist; every call written to `audit_logs`                  |
| Writes         | Role-gated server actions (`src/lib/auth/guards.ts`)                      |

## Roles (Module 33)

| Permission area        | viewer | member | admin | owner |
| ---------------------- | :----: | :----: | :---: | :---: |
| Dashboard / Chat / Recs | ✅     | ✅     | ✅    | ✅    |
| Decide recommendations  | ❌     | ✅     | ✅    | ✅    |
| Create reports         | ❌     | ✅     | ✅    | ✅    |
| Connections / Settings | ❌     | ❌     | ✅    | ✅    |
| User management        | ❌     | ❌     | ✅    | ✅    |
| Billing / ad approvals | ❌     | ❌     | ❌    | ✅    |

## Platform superadmin (cross-tenant)

Above the organization roles (`viewer`, `member`, `admin`, `owner`) sits a
separate **platform superadmin** role. It is not inherited from workspace
membership and does not require an active organization. The isolated `/admin`
layout and admin API routes call `requireSuperadmin()`; unauthorized users are
redirected to the dashboard.

- **Flag**: `auth.users.app_metadata.platform_role = "superadmin"` — writable
  only with the service-role key (Supabase dashboard or the guarded
  `POST /api/admin/users/[id]` endpoint); users can never self-grant it.
- **Guard**: `requireSuperadmin()` (`src/lib/auth/guards.ts`) at the top of
  every `/admin` page and protected admin API route. The admin layout also
  checks access before rendering the console.
- **Console**:
  - `/admin` — overview of users, organizations, connected accounts, campaigns,
    reports, recommendations, AI messages, audit events, subscriptions, revenue,
    recent system metrics, and signups.
  - `/admin/users` and `/admin/users/[id]` — paginated user listing and account
    drill-down with memberships, connections, recommendations, AI conversations,
    reports, and audit activity. Guarded actions include grant/revoke superadmin,
    ban/unban, and password reset.
  - `/admin/organizations` and `/admin/organizations/[id]` — organization listing
    and drill-down with members, business profile, connections, recent campaign
    KPIs, anomalies, recommendations, and audit activity.
  - `/admin/billing` — plan pricing and payment-gateway settings, including the
    configured Stripe connection flow.
- **Data access**: service-role client (`src/lib/admin/*`) — bypasses RLS by
  design. Keep all service-role queries behind `requireSuperadmin()`; never expose
  the service-role key or cross-tenant results to the browser without that check.
- **Audit**: admin mutations are recorded in `audit_logs` with
  `organization_id = null` and a `superadmin.<action>` action name where supported.
  User and organization detail pages also expose recent workspace/user audit entries.

**Bootstrap**: in ignored local `.env.local`, set `PLATFORM_ADMIN_EMAIL` and a
strong `PLATFORM_ADMIN_PASSWORD` (12+ characters), then run
`npm run admin:bootstrap` from the project directory. The local script creates
and confirms the Auth user if it does not exist; otherwise it resets that
user's password and adds `platform_role: "superadmin"` to trusted App Metadata
through Supabase's Admin API, preserving other app metadata. Bootstrap does not
sign the browser in: open `/login` and sign in with those credentials. Keep
them local, never use them as production credentials, and never grant the
`authenticated` database role access to `auth.users`.

## Sync pipeline (Module 09)

1. `POST /api/sync` creates a `sync_jobs` row (`pending`).
2. `startSync` runs async: `running → completed | partial | failed`.
3. Pipeline: fetch (provider client) → normalize (Module 10) → upsert `campaigns` /
   `ad_groups` / `ads` where supported → upsert `performance_data` → audit log.
4. Post-sync hooks: snapshot change detection (15), persisted weekly anomaly
   detection (17), and audit logging (37).

## AI request lifecycle (Modules 20–24)

1. `POST /api/ai/chat` loads conversation history (RLS-scoped).
2. `buildAiContext` assembles the evidence pack: current KPIs, previous KPIs,
   comparison, changes, anomalies, history, business events, seasonality.
3. `runChatTurn` calls the model with the strict system prompt + tool list.
4. Tool calls resolve via `executeAiTool` (whitelist only) and are audited.
5. The final answer follows OBSERVATION → EVIDENCE → POSSIBLE CAUSES →
   CONTEXT → CONFIDENCE → RECOMMENDATION.
6. Message persisted; request and provider-reported token usage are recorded.

## Feature flags

`src/lib/config/features.ts` gates Meta, billing, MCP, agency, and controlled
actions. Controlled actions are explicitly owner-approved, manually executed,
and currently limited to Google campaign pause/enable.

## Scaling notes / known TODOs

- Sync jobs run in-process; move to Supabase Edge Functions + pg_cron or a queue.
- Sync jobs still run in-process; move them to a durable queue for production scale.
- External APM and alert delivery require a separately configured provider.
- Microsoft Ads currently syncs campaign metadata and daily performance; ad groups/ads remain unsupported.
- Email notification delivery, authenticated MCP transport, and agency client-consent workflows remain unimplemented.
- `src/types/database.ts` should be regenerated from the live schema.
- MCP (Module 39) is an optional adapter over the same application API.
