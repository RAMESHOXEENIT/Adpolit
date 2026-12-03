-- ============================================================
-- Migration 0016 — Payment Gateway RLS Policies (Module 35)
-- platform_payment_gateways RLS was enabled in 0013 but no
-- policies were created. Add policies so the table is protected
-- even when accessed without the service-role key.
-- ============================================================

-- Only service-role (server) can read/write gateway settings.
-- Authenticated users cannot read credentials_encrypted at all.
create policy "pg_select_service_role" on public.platform_payment_gateways
  for select using (false);

create policy "pg_insert_service_role" on public.platform_payment_gateways
  for insert with check (false);

create policy "pg_update_service_role" on public.platform_payment_gateways
  for update using (false);

create policy "pg_delete_service_role" on public.platform_payment_gateways
  for delete using (false);

-- Revoke all default access; service-role bypasses RLS by design.
revoke all on public.platform_payment_gateways from anon, authenticated;
grant all on public.platform_payment_gateways to service_role;
