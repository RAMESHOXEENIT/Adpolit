insert into public.usage_events (organization_id, metric, value, occurred_at)
select audits.organization_id, 'visibility_audit', 1, audits.created_at
from public.visibility_audits as audits
where not exists (
  select 1
  from public.usage_events as usage
  where usage.organization_id = audits.organization_id
    and usage.metric = 'visibility_audit'
    and usage.occurred_at = audits.created_at
);

create or replace function public.record_visibility_audit_usage()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.usage_events (organization_id, metric, value, occurred_at)
  values (new.organization_id, 'visibility_audit', 1, new.created_at);
  return new;
end;
$$;

drop trigger if exists visibility_audit_usage_after_insert on public.visibility_audits;
create trigger visibility_audit_usage_after_insert
  after insert on public.visibility_audits
  for each row execute function public.record_visibility_audit_usage();

revoke all on function public.record_visibility_audit_usage() from public;

comment on column public.usage_events.metric is
  'ai_request | ai_tokens | report_generated | sync_run | visibility_audit | visibility_audit_ai';
