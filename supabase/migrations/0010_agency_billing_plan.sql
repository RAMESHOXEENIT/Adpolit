alter table public.billing_customers
  drop constraint if exists billing_customers_plan_check;

alter table public.billing_customers
  add constraint billing_customers_plan_check
  check (plan in ('free', 'pro', 'agency'));
