-- ============================================================
-- Migration 0007c — Row Level Security, part 3
-- AI, recommendations, reports, notifications, audit, billing,
-- agency, ad actions.
-- ============================================================

create policy "conv_select_own" on public.ai_conversations
  for select using (is_org_member(organization_id) and user_id = auth.uid());
create policy "conv_insert_own" on public.ai_conversations
  for insert with check (is_org_member(organization_id) and user_id = auth.uid());
create policy "conv_update_own" on public.ai_conversations
  for update using (is_org_member(organization_id) and user_id = auth.uid());

create policy "msg_select_member" on public.ai_messages
  for select using (is_org_member(organization_id));
create policy "msg_insert_member" on public.ai_messages
  for insert with check (is_org_member(organization_id));

create policy "rec_select_member" on public.recommendations
  for select using (is_org_member(organization_id));
create policy "rec_insert_member" on public.recommendations
  for insert with check (has_org_role(organization_id, 'member'));
create policy "rec_update_member" on public.recommendations
  for update using (has_org_role(organization_id, 'member'));

create policy "reports_select_member" on public.reports
  for select using (is_org_member(organization_id));
create policy "reports_insert_member" on public.reports
  for insert with check (has_org_role(organization_id, 'member'));

create policy "notif_select_member" on public.notifications
  for select using (is_org_member(organization_id));
create policy "notif_insert_member" on public.notifications
  for insert with check (is_org_member(organization_id));
create policy "notif_update_member" on public.notifications
  for update using (is_org_member(organization_id));

create policy "usage_select_admin" on public.usage_events
  for select using (has_org_role(organization_id, 'admin'));
create policy "usage_insert_member" on public.usage_events
  for insert with check (is_org_member(organization_id));

-- audit_logs: admins read; writes go through service role only.
create policy "audit_select_admin" on public.audit_logs
  for select using (organization_id is not null and has_org_role(organization_id, 'admin'));

create policy "billing_select_owner" on public.billing_customers
  for select using (has_org_role(organization_id, 'owner'));
create policy "billing_write_owner" on public.billing_customers
  for insert with check (has_org_role(organization_id, 'owner'));
create policy "billing_update_owner" on public.billing_customers
  for update using (has_org_role(organization_id, 'owner'));

create policy "agency_select_member" on public.agencies
  for select using (is_org_member(organization_id));
create policy "agency_clients_select" on public.agency_clients
  for select using (is_org_member(agency_organization_id) or is_org_member(client_organization_id));
create policy "agency_clients_insert_admin" on public.agency_clients
  for insert with check (has_org_role(agency_organization_id, 'admin'));

create policy "actions_select_member" on public.ad_actions
  for select using (is_org_member(organization_id));
create policy "actions_insert_member" on public.ad_actions
  for insert with check (has_org_role(organization_id, 'member'));
create policy "actions_update_owner" on public.ad_actions
  for update using (has_org_role(organization_id, 'owner'));
