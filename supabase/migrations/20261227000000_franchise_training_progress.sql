-- Franchise partner linear training progress & exam attempts schema
-- Follows Supabase Postgres best practices: bigint identity PKs, timestamptz,
-- strict RLS enabled & forced, zero anon/authenticated access (server-side service_role only).

create table if not exists public.franchise_learner_progress (
  id bigint generated always as identity primary key,
  learner_key text not null unique check (learner_key ~ '^[A-Z0-9]{4,24}$'),
  partner_code text not null default '',
  phone text not null default '',
  learner_name text not null default '',
  store_address text not null default '',
  dataset_version text not null default 'franchise-v2.0',
  phase text not null default 'study' check (phase in ('study', 'exam_ready', 'exam', 'remediation', 'certified')),
  study_mastered_ids jsonb not null default '[]'::jsonb,
  study_retry_queue jsonb not null default '[]'::jsonb,
  study_chunk_index integer not null default 0 check (study_chunk_index >= 0),
  active_exam_state jsonb,
  latest_attempt_id text,
  latest_score integer check (latest_score is null or (latest_score >= 0 and latest_score <= 30)),
  certified_at timestamptz,
  certificate_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.franchise_exam_attempts (
  id bigint generated always as identity primary key,
  attempt_id text not null unique,
  learner_key text not null references public.franchise_learner_progress(learner_key) on delete cascade,
  learner_name text not null,
  store_address text not null default '',
  dataset_version text not null default 'franchise-v2.0',
  question_ids jsonb not null,
  answers jsonb not null,
  wrong_ids jsonb not null default '[]'::jsonb,
  score integer not null check (score >= 0 and score <= 30),
  total integer not null default 30,
  threshold integer not null default 20,
  passed_floor boolean not null,
  remediation_completed boolean not null default false,
  remediation_completed_at timestamptz,
  certified boolean not null default false,
  started_at timestamptz not null,
  submitted_at timestamptz not null,
  duration_seconds integer not null check (duration_seconds >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_franchise_exam_attempts_learner_created
  on public.franchise_exam_attempts (learner_key, created_at desc);

create index if not exists idx_franchise_learner_progress_certified
  on public.franchise_learner_progress (certified_at desc)
  where certified_at is not null;

create or replace function public.set_franchise_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

drop trigger if exists trg_franchise_learner_progress_updated_at on public.franchise_learner_progress;
create trigger trg_franchise_learner_progress_updated_at
  before update on public.franchise_learner_progress
  for each row
  execute function public.set_franchise_updated_at();

alter table public.franchise_learner_progress enable row level security;
alter table public.franchise_learner_progress force row level security;

alter table public.franchise_exam_attempts enable row level security;
alter table public.franchise_exam_attempts force row level security;

revoke all on table public.franchise_learner_progress from public, anon, authenticated;
revoke all on table public.franchise_exam_attempts from public, anon, authenticated;
revoke all on function public.set_franchise_updated_at() from public, anon, authenticated;

grant usage on schema public to service_role;
grant select, insert, update, delete on table public.franchise_learner_progress to service_role;
grant select, insert, update, delete on table public.franchise_exam_attempts to service_role;
grant usage, select on all sequences in schema public to service_role;
