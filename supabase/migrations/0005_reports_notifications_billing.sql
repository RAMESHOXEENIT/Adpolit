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
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
