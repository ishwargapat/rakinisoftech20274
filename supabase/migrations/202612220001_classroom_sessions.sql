create table if not exists public.classroom_sessions (
  id uuid primary key,
  host_user_id uuid not null references auth.users (id) on delete cascade,
  class_id text not null,
  class_name text not null,
  subject text not null,
  livekit_room_name text not null unique,
  status text not null check (status in ('scheduled', 'live', 'ended')),
  scheduled_at timestamptz,
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  constraint classroom_schedule_state check (
    (status <> 'scheduled' or scheduled_at is not null)
  )
);

create index if not exists classroom_sessions_class_status_created_idx
  on public.classroom_sessions (class_id, status, created_at desc);

create index if not exists classroom_sessions_host_created_idx
  on public.classroom_sessions (host_user_id, created_at desc);

alter table public.classroom_sessions enable row level security;
revoke all on public.classroom_sessions from anon, authenticated;
