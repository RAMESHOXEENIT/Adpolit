-- SQL Editor bootstrap for the AdPilot AI Supabase schema.
-- Generated from supabase/migrations/*.sql in migration order.
-- Run once on a new/empty Supabase project using SQL Editor role `postgres`.
-- This script cannot elevate an `authenticated` role or grant it schema-owner privileges.
-- Existing databases should use `npx supabase db push`; this does not include supabase/seed.sql.

DO $schema_role_check$
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'AdPilot schema requires SQL Editor role postgres; current role is %. Select postgres in the SQL Editor role selector, or use Supabase CLI migrations.', current_user;
  END IF;
END
$schema_role_check$;
-- ============================================================
-- Migration 0001 — Foundations (Modules 01-06)
-- Organizations, membership, business profiles, industry config,
-- sync jobs, audit logs, usage events.
-- ============================================================

create extension if not exists "pgcrypto";

-- ---------- Module 04: Organization / Workspace ----------

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  industry text,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.organization_users (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','admin','member','viewer')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create index idx_org_users_user on public.organization_users(user_id);

-- Helpers are defined after organization_users because SQL-language
-- functions resolve referenced relations when they are created.
create or replace function public.is_org_member(target_org uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.organization_users
    where organization_id = target_org
      and user_id = auth.uid()
  );
$$;

-- owner > admin > member > viewer
create or replace function public.has_org_role(target_org uuid, min_role text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.organization_users
    where organization_id = target_org
      and user_id = auth.uid()
      and case min_role
        when 'viewer' then role in ('viewer','member','admin','owner')
        when 'member' then role in ('member','admin','owner')
        when 'admin'  then role in ('admin','owner')
        when 'owner'  then role = 'owner'
        else false
      end
  );
$$;

-- ---------- Module 05: Business Profile ----------

create table public.business_profiles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations(id) on delete cascade,
  business_name text not null,
  website text,
  phone text,
  address text,
  services text[] not null default '{}',
  service_area text,
  business_hours jsonb,
  industry text not null default 'chiropractic',
  target_audience text,
  monthly_ad_budget numeric(12,2),
  primary_goal text,
  primary_conversion text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- Module 06: Industry configurations ----------

create table public.industry_configs (
  id text primary key, -- e.g. 'chiropractic'
  label text not null,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- Module 09: Sync jobs ----------

create table public.sync_jobs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  connection_id uuid not null, -- FK added in migration 0002
  type text not null check (type in ('initial','scheduled','manual','historical')),
  status text not null default 'pending' check (status in ('pending','running','completed','partial','failed')),
  started_at timestamptz,
  finished_at timestamptz,
  records_synced integer not null default 0,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_sync_jobs_org_status on public.sync_jobs(organization_id, status);

-- ---------- Module 37: Audit logs ----------

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade,
  actor_user_id uuid,
  action text not null,
  entity_type text,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  ip_address text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_audit_org_time on public.audit_logs(organization_id, created_at desc);

-- ---------- Module 36: Usage events ----------

create table public.usage_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  metric text not null, -- ai_request | ai_tokens | report_generated | sync_run | visibility_audit | visibility_audit_ai
  value integer not null default 1,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_usage_org_metric_time on public.usage_events(organization_id, metric, occurred_at);


-- ============================================================
-- Migration 0002 — Advertising data (Modules 07-11)
-- Connections, campaigns, ad groups, ads, performance.
-- ============================================================

-- ---------- Module 07/08: Ad connections ----------

create table public.ad_connections (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  provider text not null check (provider in ('google','meta','microsoft')),
  provider_account_id text not null,        -- customer id / act_xxx
  account_label text,
  status text not null default 'connected' check (status in ('connected','expired','disconnected')),
  credentials jsonb not null default '{}'::jsonb, -- ENCRYPTED at rest (AES-256-GCM), never sent to client
  connected_by uuid references auth.users(id),
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, provider, provider_account_id)
);

alter table public.sync_jobs
  add constraint sync_jobs_connection_fk
  foreign key (connection_id) references public.ad_connections(id) on delete cascade;

-- ---------- Module 10: Normalized hierarchy ----------

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  connection_id uuid not null references public.ad_connections(id) on delete cascade,
  provider text not null check (provider in ('google','meta','microsoft')),
  external_id text not null,
  name text not null,
  status text not null default 'paused' check (status in ('enabled','paused','removed','archived')),
  objective text,
  budget numeric(12,2),
  currency text not null default 'USD',
  start_date date,
  end_date date,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (connection_id, external_id)
);

create index idx_campaigns_org on public.campaigns(organization_id);

create table public.ad_groups (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  provider text not null check (provider in ('google','meta','microsoft')),
  external_id text not null,
  name text not null,
  status text not null default 'enabled',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (campaign_id, external_id)
);

create table public.ads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  ad_group_id uuid not null references public.ad_groups(id) on delete cascade,
  provider text not null check (provider in ('google','meta','microsoft')),
  external_id text not null,
  name text not null,
  status text not null default 'enabled',
  type text,
  headlines text[] not null default '{}',
  descriptions text[] not null default '{}',
  final_url text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (ad_group_id, external_id)
);

-- ---------- Module 11: Performance data ----------

create table public.performance_data (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  entity_type text not null default 'campaign' check (entity_type in ('campaign','ad_group','ad')),
  campaign_id uuid references public.campaigns(id) on delete cascade,
  ad_group_id uuid references public.ad_groups(id) on delete cascade,
  ad_id uuid references public.ads(id) on delete cascade,
  provider text not null check (provider in ('google','meta','microsoft')),
  date date not null,
  hour smallint,
  spend numeric(12,2) not null default 0,
  impressions bigint not null default 0,
  clicks bigint not null default 0,
  leads integer not null default 0,
  conversions numeric(10,2) not null default 0,
  conversion_value numeric(14,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index uniq_perf_campaign_date
  on public.performance_data(campaign_id, date)
  where campaign_id is not null and hour is null;

create index idx_perf_org_date on public.performance_data(organization_id, date);


-- ============================================================
-- Migration 0003 — Intelligence (Modules 15-19)
-- Campaign changes, anomalies, business events.
-- ============================================================

-- ---------- Module 15: Campaign change tracking ----------

create table public.campaign_changes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  provider text not null check (provider in ('google','meta','microsoft')),
  field text not null,                       -- budget | status | objective | start_date | ...
  old_value jsonb,
  new_value jsonb,
  change_type text not null,                 -- increased | decreased | set | removed | changed
  changed_by text,
  detected_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_changes_org_time on public.campaign_changes(organization_id, detected_at desc);

-- ---------- Module 17: Anomalies ----------

create table public.anomalies (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  entity_type text not null default 'account',
  entity_id uuid,
  metric text not null,                       -- cpl | leads | spend | ctr | cpc | cpa | conversions
  current_value double precision not null,
  previous_value double precision not null,
  percentage_change double precision not null,
  severity text not null default 'info' check (severity in ('info','warning','critical')),
  detected_at timestamptz not null default now(),
  acknowledged_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_anomalies_org_time on public.anomalies(organization_id, detected_at desc);

-- ---------- Module 18: Business events ----------

create table public.business_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  title text not null,
  description text,
  event_type text not null,                   -- closure | vacation | holiday_hours | promotion | ...
  start_date date not null,
  end_date date,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_events_org_range on public.business_events(organization_id, start_date);


-- ============================================================
-- Migration 0004 — AI & Recommendations (Modules 23-26)
-- Conversations, messages, recommendations.
-- ============================================================

create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_conv_org_user on public.ai_conversations(organization_id, user_id);

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  role text not null check (role in ('user','assistant','tool')),
  content text not null,
  structured jsonb,                           -- Module 24 explanation parts
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_messages_conv on public.ai_messages(conversation_id, created_at);

-- ---------- Module 25/26: Recommendations ----------

create table public.recommendations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  anomaly_id uuid references public.anomalies(id) on delete set null,
  title text not null,
  problem text not null,
  evidence jsonb not null default '[]'::jsonb,
  possible_cause text not null,
  recommendation text not null,
  risk text not null default 'info' check (risk in ('info','warning','critical')),
  confidence text not null default 'medium' check (confidence in ('high','medium','low')),
  status text not null default 'open'
    check (status in ('open','accepted','rejected','dismissed','completed')),
  decided_by uuid references auth.users(id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_rec_org_status on public.recommendations(organization_id, status);


-- ============================================================
-- Migration 0005 — Reports, notifications, billing (Modules 30-36)
-- ============================================================

-- ---------- Module 30/31: Reports ----------

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  type text not null default 'weekly'
    check (type in ('weekly','monthly','campaign','lead_generation','executive','custom')),
  title text not null,
  period_start date not null,
  period_end date not null,
  status text not null default 'generating' check (status in ('generating','ready','failed')),
  content jsonb,
  generated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_reports_org on public.reports(organization_id, created_at desc);

-- ---------- Module 32: Notifications ----------

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_notif_org_unread on public.notifications(organization_id, read_at);

-- ---------- Module 33: Roles already in organization_users ----------
-- (permission checks live in src/lib/auth/guards.ts)

-- ---------- Module 35: Billing ----------

create table public.billing_customers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations(id) on delete cascade,
  stripe_customer_id text unique,
  stripe_subscription_id text,
  plan text not null default 'free' check (plan in ('free','pro','agency')),
  status text not null default 'trialing'
    check (status in ('trialing','active','past_due','canceled','incomplete')),
  current_period_end timestamptz,
  paused_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.platform_plan_prices (
  plan text primary key check (plan in ('pro', 'agency')),
  monthly_price_usd integer not null check (monthly_price_usd between 1 and 100000),
  stripe_price_id text unique,
  monthly_price_inr integer check (monthly_price_inr between 1 and 10000000),
  updated_at timestamptz not null default now()
);
alter table public.platform_plan_prices enable row level security;

create table public.platform_payment_gateways (
  gateway text primary key check (
    gateway in ('stripe', 'razorpay', 'paypal', 'cashfree', 'payu')
  ),
  enabled boolean not null default false,
  environment text not null default 'test' check (environment in ('test', 'live')),
  credentials_encrypted text not null,
  updated_at timestamptz not null default now()
);
alter table public.platform_payment_gateways enable row level security;

alter table public.billing_customers
  add column payment_gateway text check (
    payment_gateway is null or
    payment_gateway in ('stripe', 'razorpay', 'paypal', 'cashfree', 'payu')
  ),
  add column provider_subscription_id text,
  add column currency text check (currency is null or currency in ('usd', 'inr'));

-- ---------- Module 35: Payments ----------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  amount integer not null, -- cents
  currency text not null default 'usd' check (currency in ('usd', 'inr')),
  status text not null default 'paid' check (status in ('paid', 'failed', 'refunded')),
  gateway text not null check (gateway in ('stripe', 'razorpay', 'paypal', 'cashfree', 'payu')),
  provider_payment_id text,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_payments_org_time on public.payments(organization_id, created_at desc);
create index idx_payments_user on public.payments(user_id);

create table public.user_microsoft_ads_credentials (
  user_id uuid primary key references auth.users(id) on delete cascade,
  credentials_encrypted text not null,
  updated_at timestamptz not null default now()
);
alter table public.user_microsoft_ads_credentials enable row level security;

create table public.user_google_ads_credentials (
  user_id uuid primary key references auth.users(id) on delete cascade,
  credentials_encrypted text not null,
  updated_at timestamptz not null default now()
);
alter table public.user_google_ads_credentials enable row level security;

create table public.user_meta_ads_credentials (
  user_id uuid primary key references auth.users(id) on delete cascade,
  credentials_encrypted text not null,
  updated_at timestamptz not null default now()
);
alter table public.user_meta_ads_credentials enable row level security;


-- ============================================================
-- Migration 0006 — Agency & controlled actions (Modules 40-41)
-- ============================================================

-- ---------- Module 40: Agency management ----------

create table public.agencies (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations(id) on delete cascade,
  name text not null,
  white_label jsonb not null default '{}'::jsonb, -- logo, brand color, portal name
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.agency_clients (
  id uuid primary key default gen_random_uuid(),
  agency_organization_id uuid not null references public.organizations(id) on delete cascade,
  client_organization_id uuid not null references public.organizations(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','admin','member','viewer')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (agency_organization_id, client_organization_id)
);

-- ---------- Module 41: Controlled advertising actions ----------

create table public.ad_actions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  connection_id uuid not null references public.ad_connections(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  action_type text not null
    check (action_type in ('pause_campaign','enable_campaign','change_budget','change_bid','modify_targeting')),
  payload jsonb not null default '{}'::jsonb,
  risk text not null default 'info' check (risk in ('info','warning','critical')),
  status text not null default 'proposed'
    check (status in ('proposed','pending_approval','approved','rejected','executing','verified','failed')),
  requested_by uuid not null references auth.users(id),
  approved_by uuid references auth.users(id),
  executed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_actions_org_status on public.ad_actions(organization_id, status);


-- ============================================================
-- Migration 0007 — Row Level Security, part 1 (Module 02 / Section 3)
-- Company A can access only Company A data; Company B only Company B.
-- Pattern: SELECT requires is_org_member(org); writes require has_org_role.
-- ============================================================

alter table public.organizations enable row level security;
alter table public.organization_users enable row level security;
alter table public.business_profiles enable row level security;
alter table public.industry_configs enable row level security;
alter table public.ad_connections enable row level security;
alter table public.campaigns enable row level security;
alter table public.ad_groups enable row level security;
alter table public.ads enable row level security;
alter table public.performance_data enable row level security;
alter table public.sync_jobs enable row level security;
alter table public.campaign_changes enable row level security;
alter table public.anomalies enable row level security;
alter table public.business_events enable row level security;
alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.recommendations enable row level security;
alter table public.reports enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;
alter table public.usage_events enable row level security;
alter table public.billing_customers enable row level security;
alter table public.payments enable row level security;
alter table public.agencies enable row level security;
alter table public.agency_clients enable row level security;
alter table public.ad_actions enable row level security;

-- ---------- organizations ----------

create policy "org_select_member" on public.organizations
  for select using (is_org_member(id));

create policy "org_insert_own" on public.organizations
  for insert with check (auth.uid() is not null);

create policy "org_update_admin" on public.organizations
  for update using (has_org_role(id, 'admin'));

-- ---------- organization_users ----------

create policy "org_users_select_self" on public.organization_users
  for select using (user_id = auth.uid() or is_org_member(organization_id));

create policy "org_users_insert_admin" on public.organization_users
  for insert with check (has_org_role(organization_id, 'admin') or user_id = auth.uid());

create policy "org_users_update_admin" on public.organization_users
  for update using (has_org_role(organization_id, 'admin'));

create policy "org_users_delete_admin" on public.organization_users
  for delete using (has_org_role(organization_id, 'admin'));

-- ---------- business_profiles ----------

create policy "bp_select_member" on public.business_profiles
  for select using (is_org_member(organization_id));

create policy "bp_insert_admin" on public.business_profiles
  for insert with check (has_org_role(organization_id, 'admin'));

create policy "bp_update_admin" on public.business_profiles
  for update using (has_org_role(organization_id, 'admin'));

-- ---------- industry_configs (read-only reference data) ----------

create policy "industry_select_authenticated" on public.industry_configs
  for select using (auth.uid() is not null);

-- ---------- ad_connections: credentials never leave the server ----------

revoke all on public.ad_connections from anon;

create policy "conn_select_admin" on public.ad_connections
  for select using (has_org_role(organization_id, 'admin'));
create policy "conn_insert_admin" on public.ad_connections
  for insert with check (has_org_role(organization_id, 'admin'));
create policy "conn_update_admin" on public.ad_connections
  for update using (has_org_role(organization_id, 'admin'));
create policy "conn_delete_admin" on public.ad_connections
  for delete using (has_org_role(organization_id, 'admin'));

create view public.ad_connections_safe as
  select id, organization_id, provider, provider_account_id, account_label,
         status, connected_by, last_synced_at, created_at, updated_at
  from public.ad_connections;

grant select on public.ad_connections_safe to authenticated;


-- ============================================================
-- Migration 0007b — Row Level Security, part 2
-- Data + intelligence + AI + ops tables.
-- ============================================================

create policy "campaigns_select_member" on public.campaigns
  for select using (is_org_member(organization_id));
create policy "campaigns_insert_member" on public.campaigns
  for insert with check (has_org_role(organization_id, 'member'));
create policy "campaigns_update_member" on public.campaigns
  for update using (has_org_role(organization_id, 'member'));
create policy "campaigns_delete_member" on public.campaigns
  for delete using (has_org_role(organization_id, 'member'));

create policy "adgroups_select_member" on public.ad_groups
  for select using (is_org_member(organization_id));
create policy "adgroups_insert_member" on public.ad_groups
  for insert with check (has_org_role(organization_id, 'member'));
create policy "adgroups_update_member" on public.ad_groups
  for update using (has_org_role(organization_id, 'member'));

create policy "ads_select_member" on public.ads
  for select using (is_org_member(organization_id));
create policy "ads_insert_member" on public.ads
  for insert with check (has_org_role(organization_id, 'member'));
create policy "ads_update_member" on public.ads
  for update using (has_org_role(organization_id, 'member'));

create or replace function public.organization_performance_history_days(target_org uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select case
    when exists (
      select 1
      from public.billing_customers
      where organization_id = target_org
        and plan in ('pro', 'agency')
        and status in ('active', 'trialing', 'past_due')
    ) then 730
    else 30
  end;
$$;

revoke all on function public.organization_performance_history_days(uuid) from public;
grant execute on function public.organization_performance_history_days(uuid) to authenticated;

create policy "perf_select_member" on public.performance_data
  for select using (
    is_org_member(organization_id)
    and date >= current_date - (organization_performance_history_days(organization_id) - 1)
  );
create policy "perf_insert_member" on public.performance_data
  for insert with check (has_org_role(organization_id, 'member'));
create policy "perf_update_member" on public.performance_data
  for update using (has_org_role(organization_id, 'member'));

create policy "sync_select_member" on public.sync_jobs
  for select using (is_org_member(organization_id));
create policy "sync_insert_admin" on public.sync_jobs
  for insert with check (has_org_role(organization_id, 'admin'));

create policy "changes_select_member" on public.campaign_changes
  for select using (is_org_member(organization_id));
create policy "changes_insert_member" on public.campaign_changes
  for insert with check (has_org_role(organization_id, 'member'));

create policy "anomalies_select_member" on public.anomalies
  for select using (is_org_member(organization_id));
create policy "anomalies_insert_member" on public.anomalies
  for insert with check (has_org_role(organization_id, 'member'));
create policy "anomalies_update_member" on public.anomalies
  for update using (has_org_role(organization_id, 'member'));

create policy "events_select_member" on public.business_events
  for select using (is_org_member(organization_id));
create policy "events_insert_member" on public.business_events
  for insert with check (has_org_role(organization_id, 'member'));
create policy "events_update_member" on public.business_events
  for update using (has_org_role(organization_id, 'member'));
create policy "events_delete_member" on public.business_events
  for delete using (has_org_role(organization_id, 'member'));


-- ============================================================
-- Migration 0007c — Row Level Security, part 3
-- AI, recommendations, reports, notifications, audit, billing,
-- agency, ad actions.
-- ============================================================

create policy "conv_select_own" on public.ai_conversations
  for select using (is_org_member(organization_id) and user_id = auth.uid());
create policy "conv_insert_own" on public.ai_conversations
  for insert with check (is_org_member(organization_id) and user_id = auth.uid());
create policy "conv_update_own" on public.ai_conversations
  for update using (is_org_member(organization_id) and user_id = auth.uid());

create policy "msg_select_member" on public.ai_messages
  for select using (is_org_member(organization_id));
create policy "msg_insert_member" on public.ai_messages
  for insert with check (is_org_member(organization_id));

create policy "rec_select_member" on public.recommendations
  for select using (is_org_member(organization_id));
create policy "rec_insert_member" on public.recommendations
  for insert with check (has_org_role(organization_id, 'member'));
create policy "rec_update_member" on public.recommendations
  for update using (has_org_role(organization_id, 'member'));

create policy "reports_select_member" on public.reports
  for select using (is_org_member(organization_id));
create policy "reports_insert_member" on public.reports
  for insert with check (has_org_role(organization_id, 'member'));

create policy "notif_select_member" on public.notifications
  for select using (is_org_member(organization_id));
create policy "notif_insert_member" on public.notifications
  for insert with check (is_org_member(organization_id));
create policy "notif_update_member" on public.notifications
  for update using (is_org_member(organization_id));

create policy "usage_select_admin" on public.usage_events
  for select using (has_org_role(organization_id, 'admin'));
create policy "usage_insert_member" on public.usage_events
  for insert with check (is_org_member(organization_id));

-- audit_logs: admins read; writes go through service role only.
create policy "audit_select_admin" on public.audit_logs
  for select using (organization_id is not null and has_org_role(organization_id, 'admin'));

create policy "billing_select_owner" on public.billing_customers
  for select using (has_org_role(organization_id, 'owner'));
create policy "billing_write_owner" on public.billing_customers
  for insert with check (has_org_role(organization_id, 'owner'));
create policy "billing_update_owner" on public.billing_customers
  for update using (has_org_role(organization_id, 'owner'));

create policy "payments_select_owner" on public.payments
  for select using (has_org_role(organization_id, 'owner'));
create policy "payments_insert_service_role" on public.payments
  for insert with check (false);

create policy "agency_select_member" on public.agencies
  for select using (is_org_member(organization_id));
create policy "agency_clients_select" on public.agency_clients
  for select using (is_org_member(agency_organization_id) or is_org_member(client_organization_id));
create policy "agency_clients_insert_admin" on public.agency_clients
  for insert with check (has_org_role(agency_organization_id, 'admin'));

create policy "actions_select_member" on public.ad_actions
  for select using (is_org_member(organization_id));
create policy "actions_insert_member" on public.ad_actions
  for insert with check (has_org_role(organization_id, 'member'));
create policy "actions_update_owner" on public.ad_actions
  for update using (has_org_role(organization_id, 'owner'));

-- ---------- Module 38: Durable system metrics (0009) ----------

create table public.system_metrics (
  id bigint generated always as identity primary key,
  metric text not null,
  value double precision not null default 1,
  recorded_at timestamptz not null default now()
);

create index idx_system_metrics_recorded_at
  on public.system_metrics(recorded_at desc);

alter table public.system_metrics enable row level security;
revoke all on public.system_metrics from anon, authenticated;
grant all on public.system_metrics to service_role;

-- ---------- Module 39: Website Visibility Audits ----------

create table public.visibility_audits (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  url text not null,
  status text not null default 'pending' check (status in ('pending','completed','failed')),
  overall_score integer not null default 0 check (overall_score >= 0 and overall_score <= 100),
  category_scores jsonb not null default '{}'::jsonb,
  findings jsonb not null default '[]'::jsonb,
  recommendations jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_visibility_audits_org on public.visibility_audits(organization_id);
create index idx_visibility_audits_status on public.visibility_audits(status);

create or replace function public.record_visibility_audit_usage()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.usage_events (organization_id, metric, value, occurred_at)
  values (new.organization_id, 'visibility_audit', 1, new.created_at);
  return new;
end;
$$;

create trigger visibility_audit_usage_after_insert
  after insert on public.visibility_audits
  for each row execute function public.record_visibility_audit_usage();

revoke all on function public.record_visibility_audit_usage() from public;

alter table public.visibility_audits enable row level security;

-- ---------- Module 40: Platform AI credentials ----------

create table public.platform_ai_credentials (
  provider text primary key check (provider in ('openai')),
  api_key_encrypted text not null,
  updated_at timestamptz not null default now()
);

alter table public.platform_ai_credentials enable row level security;

create policy "platform_ai_credentials_service_role_only"
  on public.platform_ai_credentials
  for all
  using (false)
  with check (false);

revoke all on public.platform_ai_credentials from anon, authenticated;
grant all on public.platform_ai_credentials to service_role;

create policy "visibility_audits_select_member" on public.visibility_audits
  for select using (is_org_member(organization_id));
create policy "visibility_audits_insert_member" on public.visibility_audits
  for insert with check (has_org_role(organization_id, 'member'));
create policy "visibility_audits_update_owner" on public.visibility_audits
  for update using (has_org_role(organization_id, 'owner'));
create policy "visibility_audits_delete_member" on public.visibility_audits
  for delete using (has_org_role(organization_id, 'member'));
