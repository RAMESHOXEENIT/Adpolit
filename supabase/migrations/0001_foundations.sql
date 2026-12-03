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
  metric text not null, -- ai_request | ai_tokens | report_generated | sync_run
  value integer not null default 1,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_usage_org_metric_time on public.usage_events(organization_id, metric, occurred_at);
