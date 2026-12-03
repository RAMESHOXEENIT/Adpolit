# Database Schema

All tables live in `supabase/migrations/` (applied in order) and every
organization-scoped table has RLS enabled (`0007a/b/c`).

## Tables by module

### Foundations (0001)

| Table               | Purpose |
| ------------------- | ------- |
| `organizations`     | Workspaces; all customer data hangs off this |
| `organization_users`| Membership + role (`owner/admin/member/viewer`) |
| `business_profiles` | Business context for the AI (Module 05) |
| `industry_configs`  | Seeded industry reference data (Module 06) |
| `sync_jobs`         | Sync runs: pending/running/completed/partial/failed |
| `audit_logs`        | Security + action trail (Module 37) |
| `usage_events`      | AI requests, tokens, reports, sync runs (Module 36) |

### Advertising data (0002)

| Table             | Purpose |
| ----------------- | ------- |
| `ad_connections`  | OAuth connection per provider; **encrypted** `credentials` jsonb |
| `campaigns`       | Normalized campaigns (Google, Meta, and Microsoft share this shape) |
| `ad_groups`       | Normalized ad groups / ad sets |
| `ads`             | Normalized ads |
| `performance_data`| Daily (hourly optional) spend/impressions/clicks/leads/conversions |

Unique keys: `(connection_id, external_id)` on campaigns, `(campaign_id, external_id)`
on ad groups, `(campaign_id, date)` partial unique index on performance.

### Intelligence (0003)

| Table            | Purpose |
| ---------------- | ------- |
| `campaign_changes` | Detected budget/status/targeting changes (Module 15) |
| `anomalies`      | Metric anomalies with severity (Module 17) |
| `business_events`| User-recorded context (Module 18) |

### AI & recommendations (0004)

| Table              | Purpose |
| ------------------ | ------- |
| `ai_conversations` | Chat sessions (RLS: own conversations) |
| `ai_messages`      | User/assistant/tool messages + structured explanation |
| `recommendations`  | Structured recommendations with status workflow (Module 26) |

### Reports / notifications / billing (0005)

| Table                | Purpose |
| -------------------- | ------- |
| `reports`            | Generated reports + JSON content |
| `notifications`      | In-app notifications (Module 32) |
| `billing_customers`  | Stripe customer/subscription/plan (Module 35) |
| `payments`           | Individual payment transactions per workspace (Module 35) |

### Agency & actions (0006)

| Table           | Purpose |
| --------------- | ------- |
| `agencies`      | Agency profile + white-label settings (Module 40) |
| `agency_clients`| Agency ↔ client organization links |
| `ad_actions`    | Proposed/approved/executed ad changes (Module 41) |

### Monitoring (0009)

| Table | Purpose |
| ----- | ------- |
| `system_metrics` | Durable operational metric events; service-role writes and reads only |

## RLS pattern (0007a/b/c)

```sql
create policy "X_select_member" on public.X
  for select using (is_org_member(organization_id));

create policy "X_insert_member" on public.X
  for insert with check (has_org_role(organization_id, 'member'));
```

Special cases:

- `ad_connections`: admin-only policies + `ad_connections_safe` view (no credentials)
  + `revoke all ... from anon`.
- `audit_logs`: insert via **service role only**; admin select.
- `ai_conversations`: own-row access (`user_id = auth.uid()`).
- `billing_customers`: owner-only.
- `ad_actions`: approval updates restricted to owner.

## Type generation

`src/types/database.ts` is a hand-written mirror. Regenerate from the live DB:

```bash
npx supabase gen types typescript --project-id <ref> > src/types/database.ts
```
