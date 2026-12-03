create table public.user_google_ads_credentials (
  user_id uuid primary key references auth.users(id) on delete cascade,
  credentials_encrypted text not null,
  updated_at timestamptz not null default now()
);

create table public.user_meta_ads_credentials (
  user_id uuid primary key references auth.users(id) on delete cascade,
  credentials_encrypted text not null,
  updated_at timestamptz not null default now()
);

alter table public.user_google_ads_credentials enable row level security;
alter table public.user_meta_ads_credentials enable row level security;
