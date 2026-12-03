create or replace function public.organization_performance_history_days(target_org uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select case
    when exists (
      select 1
      from public.billing_customers
      where organization_id = target_org
        and plan in ('pro', 'agency')
        and status in ('active', 'trialing', 'past_due')
    ) then 730
    else 30
  end;
$$;

revoke all on function public.organization_performance_history_days(uuid) from public;
grant execute on function public.organization_performance_history_days(uuid) to authenticated;

drop policy if exists "perf_select_member" on public.performance_data;
create policy "perf_select_member" on public.performance_data
  for select using (
    is_org_member(organization_id)
    and date >= current_date - (organization_performance_history_days(organization_id) - 1)
  );
