create table if not exists public.classroom_camera_permissions (
  meeting_id uuid not null references public.classroom_sessions (id) on delete cascade,
  student_user_id uuid not null references auth.users (id) on delete cascade,
  camera_enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (meeting_id, student_user_id)
);

alter table public.classroom_camera_permissions enable row level security;
revoke all on public.classroom_camera_permissions from anon, authenticated;
