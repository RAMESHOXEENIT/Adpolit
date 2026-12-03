alter table public.platform_plan_configuration
  add column if not exists visibility_audits_per_month integer not null default 0 check (visibility_audits_per_month >= 0),
  add column if not exists visibility_audit_ai_per_month integer not null default 0 check (visibility_audit_ai_per_month >= 0);

update public.platform_plan_configuration
set
  visibility_audits_per_month = case plan
    when 'free' then 5
    when 'pro' then 50
    when 'agency' then 200
  end,
  visibility_audit_ai_per_month = case plan
    when 'free' then 3
    when 'pro' then 20
    when 'agency' then 100
  end
where plan in ('free', 'pro', 'agency');
