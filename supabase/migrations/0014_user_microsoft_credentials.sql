create table public.user_microsoft_ads_credentials (
  user_id uuid primary key references auth.users(id) on delete cascade,
  credentials_encrypted text not null,
  updated_at timestamptz not null default now()
);

alter table public.user_microsoft_ads_credentials enable row level security;
