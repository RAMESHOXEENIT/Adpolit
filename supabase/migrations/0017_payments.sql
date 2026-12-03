-- Migration 0017 — Payments (Modules 35)
-- Individual payment transactions per workspace, recorded when a checkout
-- is confirmed (or simulated in development). Service-role writes only.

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

alter table public.payments enable row level security;

-- Workspace owners can read their own organization's payments.
create policy "payments_select_owner" on public.payments
  for select using (has_org_role(organization_id, 'owner'));

-- Inserts go through the service role (server API routes) only.
create policy "payments_insert_service_role" on public.payments
  for insert with check (false);
