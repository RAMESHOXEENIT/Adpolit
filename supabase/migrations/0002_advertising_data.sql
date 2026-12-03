-- ============================================================
-- Migration 0002 — Advertising data (Modules 07-11)
-- Connections, campaigns, ad groups, ads, performance.
-- ============================================================

-- ---------- Module 07/08: Ad connections ----------

create table public.ad_connections (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  provider text not null check (provider in ('google','meta')),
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
  provider text not null check (provider in ('google','meta')),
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
  provider text not null check (provider in ('google','meta')),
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
  provider text not null check (provider in ('google','meta')),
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
  provider text not null check (provider in ('google','meta')),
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
