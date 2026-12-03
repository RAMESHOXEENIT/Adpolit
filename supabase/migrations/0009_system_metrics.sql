-- Persist system-level metrics for platform-superadmin diagnostics.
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
