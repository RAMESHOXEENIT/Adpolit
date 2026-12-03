alter table public.platform_plan_prices
  alter column stripe_price_id drop not null,
  add column monthly_price_inr integer check (monthly_price_inr between 1 and 10000000);

create table public.platform_payment_gateways (
  gateway text primary key check (
    gateway in ('stripe', 'razorpay', 'paypal', 'cashfree', 'payu')
  ),
  enabled boolean not null default false,
  environment text not null default 'test' check (environment in ('test', 'live')),
  credentials_encrypted text not null,
  updated_at timestamptz not null default now()
);

alter table public.platform_payment_gateways enable row level security;

alter table public.billing_customers
  add column payment_gateway text check (
    payment_gateway is null or
    payment_gateway in ('stripe', 'razorpay', 'paypal', 'cashfree', 'payu')
  ),
  add column provider_subscription_id text,
  add column currency text check (currency is null or currency in ('usd', 'inr'));
