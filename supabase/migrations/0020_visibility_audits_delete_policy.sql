create policy "visibility_audits_delete_member" on public.visibility_audits
  for delete using (has_org_role(organization_id, 'member'));
