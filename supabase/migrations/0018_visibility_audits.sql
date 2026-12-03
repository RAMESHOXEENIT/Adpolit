create table public.visibility_audits (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  url text not null,
  status text not null default 'pending' check (status in ('pending','completed','failed')),
  overall_score integer not null default 0 check (overall_score >= 0 and overall_score <= 100),
  category_scores jsonb not null default '{}'::jsonb,
  findings jsonb not null default '[]'::jsonb,
  recommendations jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_visibility_audits_org on public.visibility_audits(organization_id);
create index idx_visibility_audits_status on public.visibility_audits(status);

alter table public.visibility_audits enable row level security;

create policy "visibility_audits_select_member" on public.visibility_audits
  for select using (is_org_member(organization_id));
create policy "visibility_audits_insert_member" on public.visibility_audits
  for insert with check (has_org_role(organization_id, 'member'));
create policy "visibility_audits_update_owner" on public.visibility_audits
  for update using (has_org_role(organization_id, 'owner'));