-- ============================================================
-- Migration 0007 — Row Level Security, part 1 (Module 02 / Section 3)
-- Company A can access only Company A data; Company B only Company B.
-- Pattern: SELECT requires is_org_member(org); writes require has_org_role.
-- ============================================================

alter table public.organizations enable row level security;
alter table public.organization_users enable row level security;
alter table public.business_profiles enable row level security;
alter table public.industry_configs enable row level security;
alter table public.ad_connections enable row level security;
alter table public.campaigns enable row level security;
alter table public.ad_groups enable row level security;
alter table public.ads enable row level security;
alter table public.performance_data enable row level security;
alter table public.sync_jobs enable row level security;
alter table public.campaign_changes enable row level security;
alter table public.anomalies enable row level security;
alter table public.business_events enable row level security;
alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.recommendations enable row level security;
alter table public.reports enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;
alter table public.usage_events enable row level security;
alter table public.billing_customers enable row level security;
alter table public.agencies enable row level security;
alter table public.agency_clients enable row level security;
alter table public.ad_actions enable row level security;

-- ---------- organizations ----------

create policy "org_select_member" on public.organizations
  for select using (is_org_member(id));

create policy "org_insert_own" on public.organizations
  for insert with check (auth.uid() is not null);

create policy "org_update_admin" on public.organizations
  for update using (has_org_role(id, 'admin'));

-- ---------- organization_users ----------

create policy "org_users_select_self" on public.organization_users
  for select using (user_id = auth.uid() or is_org_member(organization_id));

create policy "org_users_insert_admin" on public.organization_users
  for insert with check (has_org_role(organization_id, 'admin') or user_id = auth.uid());

create policy "org_users_update_admin" on public.organization_users
  for update using (has_org_role(organization_id, 'admin'));

create policy "org_users_delete_admin" on public.organization_users
  for delete using (has_org_role(organization_id, 'admin'));

-- ---------- business_profiles ----------

create policy "bp_select_member" on public.business_profiles
  for select using (is_org_member(organization_id));

create policy "bp_insert_admin" on public.business_profiles
  for insert with check (has_org_role(organization_id, 'admin'));

create policy "bp_update_admin" on public.business_profiles
  for update using (has_org_role(organization_id, 'admin'));

-- ---------- industry_configs (read-only reference data) ----------

create policy "industry_select_authenticated" on public.industry_configs
  for select using (auth.uid() is not null);

-- ---------- ad_connections: credentials never leave the server ----------

revoke all on public.ad_connections from anon;

create policy "conn_select_admin" on public.ad_connections
  for select using (has_org_role(organization_id, 'admin'));
create policy "conn_insert_admin" on public.ad_connections
  for insert with check (has_org_role(organization_id, 'admin'));
create policy "conn_update_admin" on public.ad_connections
  for update using (has_org_role(organization_id, 'admin'));
create policy "conn_delete_admin" on public.ad_connections
  for delete using (has_org_role(organization_id, 'admin'));

create view public.ad_connections_safe as
  select id, organization_id, provider, provider_account_id, account_label,
         status, connected_by, last_synced_at, created_at, updated_at
  from public.ad_connections;

grant select on public.ad_connections_safe to authenticated;
