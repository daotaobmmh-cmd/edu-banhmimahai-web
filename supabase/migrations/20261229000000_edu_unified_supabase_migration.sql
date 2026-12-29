-- Unified Supabase migration replacing all legacy Notion quiz result & feedback databases.
-- Follows Supabase Postgres best practices: bigint identity PKs, timestamptz,
-- strict CHECK constraints, targeted partial/composite indexes, forced RLS,
-- and zero anon/authenticated access (server-side service_role only).

create table if not exists public.edu_quiz_attempts (
  id bigint generated always as identity primary key,
  attempt_id text not null unique,
  portal text not null check (portal in ('hoinhap', 'kynangsale', 'nhuongquyen')),
  learner_name text not null,
  unit text not null default '',
  contact_identifier text not null default '',
  store_address text not null default '',
  score integer not null check (score >= 0 and score <= total),
  total integer not null check (total > 0),
  threshold integer not null check (threshold >= 0 and threshold <= total),
  passed boolean not null,
  wrong integer not null default 0 check (wrong >= 0),
  unanswered integer not null default 0 check (unanswered >= 0),
  mode text not null default 'Thi chính thức',
  dataset_version text not null default '',
  page_url text,
  question_ids jsonb not null default '[]'::jsonb,
  answers jsonb not null default '{}'::jsonb,
  started_at timestamptz,
  submitted_at timestamptz not null default now(),
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  duration_minutes numeric(8,2) not null default 0 check (duration_minutes >= 0),
  legacy_notion_page_id text unique,
  created_at timestamptz not null default now()
);

create index if not exists idx_edu_quiz_attempts_portal_submitted
  on public.edu_quiz_attempts (portal, submitted_at desc);

create index if not exists idx_edu_quiz_attempts_unit_submitted
  on public.edu_quiz_attempts (unit, submitted_at desc)
  where unit <> '';

create index if not exists idx_edu_quiz_attempts_learner_lower
  on public.edu_quiz_attempts (lower(learner_name));

create table if not exists public.edu_question_feedbacks (
  id bigint generated always as identity primary key,
  portal text not null check (portal in ('hoinhap', 'kynangsale', 'nhuongquyen')),
  status text not null default 'Mới' check (status in ('Mới', 'Đang xử lý', 'Đã xử lý', 'Đóng')),
  feedback_text text not null check (char_length(feedback_text) between 1 and 1000),
  learner_name text not null,
  learner_meta text not null default '',
  stable_id text not null,
  display_number integer not null default 0,
  section_no integer not null default 0,
  section_name text not null default '',
  question_text text not null,
  selected_answer text not null default '',
  correct_answer text not null default '',
  mode text not null default 'Luyện tập' check (mode in ('Thi', 'Luyện tập')),
  page_url text,
  submitted_at timestamptz not null default now(),
  legacy_notion_page_id text unique,
  created_at timestamptz not null default now()
);

create index if not exists idx_edu_question_feedbacks_portal_submitted
  on public.edu_question_feedbacks (portal, submitted_at desc);

create index if not exists idx_edu_question_feedbacks_stable_submitted
  on public.edu_question_feedbacks (stable_id, submitted_at desc);

create index if not exists idx_edu_question_feedbacks_open
  on public.edu_question_feedbacks (submitted_at desc)
  where status = 'Mới';

create table if not exists public.edu_prompt_feedbacks (
  id bigint generated always as identity primary key,
  title text not null,
  prompt_id text not null check (prompt_id ~ '^[a-zA-Z0-9_-]{1,40}$'),
  prompt_title text not null,
  category text not null check (category in ('Hệ thống', 'Lõi', 'Tình huống')),
  feedback text not null check (char_length(feedback) between 5 and 1500),
  contributor text not null default 'Đồng nghiệp Nhà Má Hải',
  status text not null default 'Mới' check (status in ('Mới', 'Đang xử lý', 'Đã xử lý', 'Đóng')),
  source_url text,
  submitted_at timestamptz not null default now(),
  legacy_notion_page_id text unique,
  created_at timestamptz not null default now()
);

create index if not exists idx_edu_prompt_feedbacks_prompt_created
  on public.edu_prompt_feedbacks (prompt_id, created_at desc);

create index if not exists idx_edu_prompt_feedbacks_open
  on public.edu_prompt_feedbacks (created_at desc)
  where status = 'Mới';

alter table public.edu_quiz_attempts enable row level security;
alter table public.edu_quiz_attempts force row level security;
revoke all on table public.edu_quiz_attempts from public, anon, authenticated;

alter table public.edu_question_feedbacks enable row level security;
alter table public.edu_question_feedbacks force row level security;
revoke all on table public.edu_question_feedbacks from public, anon, authenticated;

alter table public.edu_prompt_feedbacks enable row level security;
alter table public.edu_prompt_feedbacks force row level security;
revoke all on table public.edu_prompt_feedbacks from public, anon, authenticated;

grant usage on schema public to service_role;
grant select, insert, update, delete on table public.edu_quiz_attempts to service_role;
grant select, insert, update, delete on table public.edu_question_feedbacks to service_role;
grant select, insert, update, delete on table public.edu_prompt_feedbacks to service_role;
grant usage, select on all sequences in schema public to service_role;
