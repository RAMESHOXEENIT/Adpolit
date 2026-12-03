# Next Enhancement Roadmap

## Current State

The application has completed the core product workflows:

- Authentication and organization management
- Google, Meta, and Microsoft Ads connections
- Advertising data sync and normalized analytics
- Anomaly detection and campaign change tracking
- AI chat, explanations, and recommendations
- Reports and notifications
- Stripe billing and gateway configuration
- Platform superadmin tools
- Visibility audits
- Row-level security and audited server operations

The current production build and TypeScript typecheck pass. The remaining work
is primarily production hardening, integration completion, and automated
verification.

## Detailed Delivery Plan

### 1. Production migration and end-to-end validation

**Priority:** Critical  
**Primary deliverables:** deployment runbook, migration evidence, smoke-test
report, rollback record, and production configuration checklist.

Before deployment:

- Back up the production database and record the current migration revision.
- Diff migrations `0016` through `0021` against the deployed schema. Resolve
  duplicate or already-applied migration effects before running `db push`.
- Apply migrations in release order and confirm migration history, table,
  index, function, trigger, and policy inventory.
- Create a pre-release `.env` inventory. Validate `CREDENTIALS_ENCRYPTION_KEY`,
  Supabase keys, app URL, provider callback URLs, Stripe credentials/webhook
  secrets, AI credentials, and public callback reachability.
- Confirm credential and gateway values are real secrets only in server-side
  configuration. Never write them to logs or browser-visible responses.

Execute the following production or approved-staging flows:

- Register and confirm a user, recover/reset a password, sign out, and start a
  new session.
- Create an organization, switch workspaces, add/remove members, and verify
  viewer/member/admin/owner behavior.
- Complete Google, Meta, and Microsoft OAuth callbacks. Test account selection,
  expired credentials, reconnection, and denied consent.
- Run initial, manual, and historical syncs for a supported account in each
  provider. Compare provider totals with imported campaign and
  `performance_data` totals.
- Start Stripe checkout, return to the confirmation route, receive the webhook,
  and verify duplicate events remain idempotent.
- Test activation, invoice updates, payment failure, past due, cancellation,
  pause/resume, plan changes, and gateway configuration.
- Exercise the visibility-audit, report, recommendation, notification, usage,
  billing-limit, agency, and controlled-action paths.

Release gates:

- No migration leaves RLS disabled on an organization-scoped table.
- No service-role key is available to client bundles.
- No cross-tenant read/write succeeds with a second test account.
- Owner-only billing and ad-action operations reject lower roles.
- A stable encryption key decrypts existing credentials.
- The application passes build, typecheck, route smoke tests, and provider
  reconciliation checks.

**Rollback:** stop new deployments, disable affected write features if needed,
restore the prior application revision, and restore database backup only for
destructive schema failures. Document every manual recovery action.

### 2. Authorization, RLS, billing, and sync test coverage

**Priority:** Critical  
**Primary deliverables:** CI test suite, test Supabase project or local stack,
test fixtures, tenant matrix, and merge gates.

Implement test categories as follows:

- **Authorization matrix:** cover all permissions for viewer, member, admin,
  owner, superadmin, and unauthenticated users. Test UI routes, server actions,
  API routes, and direct RLS access separately.
- **RLS isolation:** create two organizations and users. Attempt reads, inserts,
  updates, and deletes across the tenant boundary for connections, campaigns,
  performance, reports, recommendations, conversations, audit logs, billing,
  notifications, agencies, and actions.
- **Billing:** verify owner-only checkout and configuration, plan limit
  enforcement, webhook signature rejection, replay protection, out-of-order
  events, checkout confirmation fallback, cancellation, and gateway precedence.
- **AI and MCP:** verify the fixed tool whitelist, organization argument
  override, usage limits, audit records, and denial of raw credential access.
- **OAuth:** verify signed state/nonce, callback-domain and organization binding,
  account ownership, replay rejection, credential encryption, and reconnection.
- **Sync:** cover success, zero-result, provider pagination, partial failure,
  malformed provider data, timeout, retry, stale job, duplicate trigger,
  reconnection, and cross-provider isolation.
- **Controlled actions:** cover proposal, owner approval, rejection, execution
  claim, state change, permission revalidation, provider mismatch, duplicate
  execution, and provider failure rollback state.

CI should run typecheck and focused tests on every merge request, build on
release branches, and execute provider or Stripe integration suites only against
explicitly provisioned sandbox credentials. Integration secrets must be
environment-scoped and never printed.

**Completion criteria:** Critical authorization and workflow failures block
merges; the suite proves that one tenant cannot access or mutate another.

### 3. Durable sync processing

**Priority:** High  
**Primary deliverables:** durable job queue, worker, retries, stale recovery,
provider checkpoints, and admin observability.

Move creation and execution apart. The API route should validate the request,
deduplicate/constrain the connection, insert or enqueue a `sync_jobs` row, and
return immediately. A worker must own provider fetch, normalization, writes,
post-sync analysis, credential refresh, and final job status.

Required job behavior:

- Persist `queued`, `running`, `completed`, `partial`, `failed`, and
  terminal/dead-letter states.
- Use exponential backoff with jitter and bounded retries.
- Add provider, worker, and database timeout budgets.
- Record `started_at`, `heartbeat_at`, `finished_at`, attempt count, records
  per stage, pagination progress, and final error code without secrets.
- Claim jobs atomically and mark stale jobs failed/retryable after a heartbeat
  timeout.
- Prevent duplicate concurrent jobs for one connection using an atomic database
  constraint or job claim; manual retries of terminal jobs remain explicit.
- Persist provider continuation tokens/checkpoints for resumable pagination.
- On partial failure, preserve successfully imported records and retry only
  failed entities/pages where practical.

Implementation options include Supabase Edge Functions plus `pg_cron`,
database-backed queue workers, or a managed queue. The selected worker must
have access to the service role only server-side, while the browser continues
to poll an RLS-scoped status endpoint.

**Completion criteria:** An application restart does not lose queued work,
duplicate triggers create at most one active run, stale work recovers, and final
states are deterministic.

### 4. Notification delivery and external monitoring

**Priority:** High  
**Primary deliverables:** email templates and delivery ledger, channel
preferences, APM integration, uptime checks, alerts, dashboards, and incident
runbooks.

Create a durable notification event ledger with at least:

- Organization, recipient, channel, event type, provider message ID, payload
  reference, attempt count, next attempt, status, error code, timestamps, and
  idempotency key.
- In-app notification creation and email delivery as separate operations.
- Retry with backoff and dead-letter handling. Subscriber, provider, and team
  events should be retryable without duplicate sends.
- Recipient consent and organization notification preferences. Respect required
  security/billing messages while allowing optional report/anomaly preferences.

Notify for reports, anomalies, recommendations, sync failures, team changes,
billing activation, payment failure, past due, cancellation, and plan changes.
Subscription templates already exist; general-purpose templates must be added
for the remaining event families.

Monitoring must cover public routes, API health, database reachability, queue
lag, worker heartbeat, sync age/failure rate, provider/API error rate, Stripe
webhook failures, email delivery failures, and AI failure/latency. Add external
APM/error reporting and uptime probes for public and critical API routes.

Alerts should include organization, connection/provider, job/event ID, route,
environment, correlation ID, and safe remediation context. Separately document
backups, restore testing, incident ownership, escalation, and deployment
rollback.

**Completion criteria:** Notifications have measurable delivery status and
retries, while actionable alerts are generated before or immediately after
production-impacting failures.

### 5. Microsoft Ads performance depth

**Priority:** High  
**Primary deliverables:** ad-group/ad inventory, hierarchy-safe normalized
identities, and campaign/ad-group/ad performance reconciliation.

Extend the existing Microsoft campaign sync:

- Fetch and normalize ad groups and ads under their campaign hierarchy.
- Preserve stable provider IDs and parent relationships in `campaigns`,
  `ad_groups`, and `ads`.
- Add supported entity-level performance payloads with date, spend,
  impressions, clicks, conversions, conversion value, and provider fields.
- Store entity-level rows without weakening existing unique keys or
  campaign-level partial-unique reconciliation.
- Add pagination, date-window chunking, API throttling, partial failure, and
  retry behavior to the Microsoft client.
- Reconcile campaign totals against ad-group and ad totals. Record or surface
  provider attribution differences rather than silently recomputing them.
- Update dashboards, period comparisons, and provider filtering to distinguish
  available entity coverage from unsupported metrics.

Use the Microsoft API's documented reporting model and quotas. Do not assume
every entity supports every metric. Mark unsupported dimensions in the
normalized result and tests.

**Completion criteria:** Microsoft dashboards show complete supported
campaign/ad-group/ad hierarchy and reconcile to validated provider totals.

### 6. Agency and authenticated MCP workflows

**Priority:** Medium  
**Primary deliverables:** agency lifecycle workflows, consent and billing
rules, dedicated agency UX, MCP authentication/transport, audit/rate limiting,
and setup documentation.

Agency implementation:

- Define explicit agency roles and a client invitation/accept/decline/revoke
  lifecycle. Store consent, grant scope, grantor, and expiry.
- Keep client data isolated by organization and grant access only through the
  existing role/RLS model.
- Define agency-level, client-level, and member-level billing/usage precedence.
  Prevent usage or plan limits from leaking across workspaces.
- Add agency overview, client switching, portfolio KPI view, client reports,
  branding settings, and client-portal states.
- Add lifecycle audit events and owner/admin authorization checks.

MCP implementation:

- Replace standalone or development transport assumptions with authenticated
  HTTP MCP sessions. Issue sessions only after Supabase authentication.
- Require an organization-selection/authorization step. Never accept
  `organizationId` from MCP tool arguments.
- Dispatch all tools through `executeAiTool` or the existing approved application
  registry. Apply role, AI scope, usage limits, data-history limits, and audit
  logging to each call.
- Add transport authentication, origin/CSRF or bearer/session policy, rate
  limits, request IDs, payload limits, timeout handling, and transport audit
  events.
- Document supported MCP clients and include setup, token/session configuration,
  organization selection, permissions, and revocation.

**Completion criteria:** Agency users can only access consented client
workspaces; MCP callers are authenticated, tenant-scoped, usage-limited,
audited, and unable to execute privileged tools without permission.

### 7. Expanded controlled actions

**Priority:** Medium  
**Primary deliverables:** action capability registry, previews, expiration,
revalidation, richer audit, verification, rollback/remediation states.

Expand only where provider APIs support a well-defined mutation. Candidate
actions include budget changes, bid changes, targeting changes, status changes,
and approved scheduling. Every action must remain proposal-only until
separate human approval and execution.

For every action:

- Use an action-specific schema and server-side validation.
- Calculate impact preview and worst-case spend/risk constraints.
- Revalidate owner permission, organization, connection health, provider
  account ownership, provider permission, campaign/ad identity, and payload
  match immediately before execution.
- Add optional approval/execution expiration and atomic execution claiming.
- Re-read provider state before mutation and verify it after mutation.
- Persist desired state, previous state, actual state, provider response/error,
  actor, timestamps, and human approval evidence.
- Return rollback instructions or an executable inverse action where provider
  capabilities and data allow it.

Keep `pause_campaign` and `enable_campaign` as reference implementations for
Google and Meta. Microsoft remains disabled until a documented mutation
implementation and test matrix exist.

**Completion criteria:** No non-pause/enable action executes unless it has
provider support, explicit approval, server validation, current authorization,
post-execution verification, and durable audit evidence.

### 8. Type and documentation regeneration

**Priority:** Medium  
**Primary deliverables:** regenerated database types, migration guide,
synchronized environment/provider/billing docs, and module status updates.

- Link the Supabase CLI or run the Supabase type generator against the exact
  deployment project to regenerate `src/types/database.ts`.
- Review generated enum/table/view/function types. Remove stale manual types
  only after confirming every query and UI contract.
- Replace the placeholder `db:types` script with a real local/project generation
  command and document required project linkage.
- Create migration notes for `0016` through `0021`, including purpose,
  dependencies, destructive behavior, RLS implications, backfill requirements,
  and rollback considerations.
- Update module documentation for visibility audits, platform plan
  configuration, payment gateways, usage ledger, agency, MCP, and controlled
  actions.
- Keep `.env.example`, environment validation, README setup, architecture,
  database schema, provider setup, Stripe setup, and deployment runbooks
  synchronized.
- Add a documentation check to CI for broken internal links or stale required
  environment variables where practical.

**Completion criteria:** Generated types compile without manual drift, deployed
schema and documentation describe the same objects, and setup instructions
match a clean validation run.
