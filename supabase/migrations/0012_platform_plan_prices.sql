create table public.platform_plan_prices (
  plan text primary key check (plan in ('pro', 'agency')),
  monthly_price_usd integer not null check (monthly_price_usd between 1 and 100000),
  stripe_price_id text not null unique,
  updated_at timestamptz not null default now()
);

alter table public.platform_plan_prices enable row level security;
