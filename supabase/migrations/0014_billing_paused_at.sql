-- 0014_billing_paused_at.sql
-- Track Stripe pause_collection state per workspace so the platform admin
-- subscriptions page can show and manage paused subscriptions.

alter table public.billing_customers
  add column if not exists paused_at timestamptz;
