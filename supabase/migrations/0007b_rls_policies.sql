-- ============================================================
-- Migration 0007b — Row Level Security, part 2
-- Data + intelligence + AI + ops tables.
-- ============================================================

create policy "campaigns_select_member" on public.campaigns
  for select using (is_org_member(organization_id));
create policy "campaigns_insert_member" on public.campaigns
  for insert with check (has_org_role(organization_id, 'member'));
create policy "campaigns_update_member" on public.campaigns
  for update using (has_org_role(organization_id, 'member'));
create policy "campaigns_delete_member" on public.campaigns
  for delete using (has_org_role(organization_id, 'member'));

create policy "adgroups_select_member" on public.ad_groups
  for select using (is_org_member(organization_id));
create policy "adgroups_insert_member" on public.ad_groups
  for insert with check (has_org_role(organization_id, 'member'));
create policy "adgroups_update_member" on public.ad_groups
  for update using (has_org_role(organization_id, 'member'));

create policy "ads_select_member" on public.ads
  for select using (is_org_member(organization_id));
create policy "ads_insert_member" on public.ads
  for insert with check (has_org_role(organization_id, 'member'));
create policy "ads_update_member" on public.ads
  for update using (has_org_role(organization_id, 'member'));

create policy "perf_select_member" on public.performance_data
  for select using (is_org_member(organization_id));
create policy "perf_insert_member" on public.performance_data
  for insert with check (has_org_role(organization_id, 'member'));
create policy "perf_update_member" on public.performance_data
  for update using (has_org_role(organization_id, 'member'));

create policy "sync_select_member" on public.sync_jobs
  for select using (is_org_member(organization_id));
create policy "sync_insert_admin" on public.sync_jobs
  for insert with check (has_org_role(organization_id, 'admin'));

create policy "changes_select_member" on public.campaign_changes
  for select using (is_org_member(organization_id));
create policy "changes_insert_member" on public.campaign_changes
  for insert with check (has_org_role(organization_id, 'member'));

create policy "anomalies_select_member" on public.anomalies
  for select using (is_org_member(organization_id));
create policy "anomalies_insert_member" on public.anomalies
  for insert with check (has_org_role(organization_id, 'member'));
create policy "anomalies_update_member" on public.anomalies
  for update using (has_org_role(organization_id, 'member'));

create policy "events_select_member" on public.business_events
  for select using (is_org_member(organization_id));
create policy "events_insert_member" on public.business_events
  for insert with check (has_org_role(organization_id, 'member'));
create policy "events_update_member" on public.business_events
  for update using (has_org_role(organization_id, 'member'));
create policy "events_delete_member" on public.business_events
  for delete using (has_org_role(organization_id, 'member'));
