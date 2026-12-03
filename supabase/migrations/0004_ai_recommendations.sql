-- ============================================================
-- Migration 0004 — AI & Recommendations (Modules 23-26)
-- Conversations, messages, recommendations.
-- ============================================================

create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_conv_org_user on public.ai_conversations(organization_id, user_id);

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  role text not null check (role in ('user','assistant','tool')),
  content text not null,
  structured jsonb,                           -- Module 24 explanation parts
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_messages_conv on public.ai_messages(conversation_id, created_at);

-- ---------- Module 25/26: Recommendations ----------

create table public.recommendations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  anomaly_id uuid references public.anomalies(id) on delete set null,
  title text not null,
  problem text not null,
  evidence jsonb not null default '[]'::jsonb,
  possible_cause text not null,
  recommendation text not null,
  risk text not null default 'info' check (risk in ('info','warning','critical')),
  confidence text not null default 'medium' check (confidence in ('high','medium','low')),
  status text not null default 'open'
    check (status in ('open','accepted','rejected','dismissed','completed')),
  decided_by uuid references auth.users(id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_rec_org_status on public.recommendations(organization_id, status);
