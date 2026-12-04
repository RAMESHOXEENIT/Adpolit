create table public.platform_ai_credentials (
  provider text primary key check (provider in ('openai')),
  api_key_encrypted text not null,
  updated_at timestamptz not null default now()
);

alter table public.platform_ai_credentials enable row level security;

create policy "platform_ai_credentials_service_role_only"
  on public.platform_ai_credentials
  for all
  using (false)
  with check (false);

revoke all on public.platform_ai_credentials from anon, authenticated;
grant all on public.platform_ai_credentials to service_role;
