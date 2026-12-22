create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  teacher_user_id uuid not null references auth.users (id) on delete cascade,
  class_id text not null,
  class_name text not null,
  subject text not null,
  title text not null,
  instructions text not null default '',
  due_at timestamptz,
  status text not null default 'draft' check (status in ('draft', 'published')),
  questions jsonb not null check (jsonb_typeof(questions) = 'array'),
  question_count integer not null check (question_count between 1 and 30),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists assignments_teacher_created_idx
  on public.assignments (teacher_user_id, created_at desc);
create index if not exists assignments_class_status_due_idx
  on public.assignments (class_id, status, due_at);

create table if not exists public.assignment_submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  student_user_id uuid not null references auth.users (id) on delete cascade,
  student_display_name text not null,
  answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object'),
  grades jsonb not null default '{}'::jsonb check (jsonb_typeof(grades) = 'object'),
  teacher_feedback text not null default '',
  score numeric(8, 2),
  status text not null default 'draft' check (status in ('draft', 'submitted', 'graded')),
  submitted_at timestamptz,
  graded_at timestamptz,
  results_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint assignment_submission_student_unique unique (assignment_id, student_user_id)
);

create index if not exists assignment_submissions_assignment_status_idx
  on public.assignment_submissions (assignment_id, status, submitted_at);
create index if not exists assignment_submissions_student_updated_idx
  on public.assignment_submissions (student_user_id, updated_at desc);

alter table public.assignments enable row level security;
alter table public.assignment_submissions enable row level security;
revoke all on public.assignments from anon, authenticated;
revoke all on public.assignment_submissions from anon, authenticated;

create or replace function public.save_assignment_answer(
  p_assignment_id uuid,
  p_student_user_id uuid,
  p_question_id text,
  p_answer jsonb
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.assignment_submissions
  set answers = jsonb_set(coalesce(answers, '{}'::jsonb), array[p_question_id], p_answer, true),
      updated_at = now()
  where assignment_id = p_assignment_id
    and student_user_id = p_student_user_id
    and status = 'draft';

  return found;
end;
$$;

revoke all on function public.save_assignment_answer(uuid, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.save_assignment_answer(uuid, uuid, text, jsonb) to service_role;
