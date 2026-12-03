-- ============================================================
-- Migration 0003 — Intelligence (Modules 15-19)
-- Campaign changes, anomalies, business events.
-- ============================================================

-- ---------- Module 15: Campaign change tracking ----------

create table public.campaign_changes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  provider text not null check (provider in ('google','meta')),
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
