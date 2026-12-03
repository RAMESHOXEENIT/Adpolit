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
