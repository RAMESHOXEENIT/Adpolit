create table public.platform_plan_configuration (
  plan text primary key check (plan in ('free', 'pro', 'agency')),
  ai_tokens_per_month bigint not null check (ai_tokens_per_month >= 0),
  connected_accounts integer not null check (connected_accounts >= 0),
  reports_per_month integer not null check (reports_per_month >= 0),
  data_history_days integer not null check (data_history_days >= 1),
  visibility_audits_per_month integer not null default 0 check (visibility_audits_per_month >= 0),
  visibility_audit_ai_per_month integer not null default 0 check (visibility_audit_ai_per_month >= 0),
  updated_at timestamptz not null default now()
);

insert into public.platform_plan_configuration
  (plan, ai_tokens_per_month, connected_accounts, reports_per_month, data_history_days, visibility_audits_per_month, visibility_audit_ai_per_month)
values
  ('free', 100000, 1, 4, 30, 5, 3),
  ('pro', 2000000, 5, 60, 730, 50, 20),
  ('agency', 10000000, 25, 300, 730, 200, 100)
on conflict (plan) do nothing;

alter table public.platform_plan_configuration enable row level security;
