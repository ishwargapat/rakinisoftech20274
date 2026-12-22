create table if not exists public.classroom_hand_queue (
  id bigint generated always as identity primary key,
  meeting_id uuid not null references public.classroom_sessions (id) on delete cascade,
  student_user_id uuid not null references auth.users (id) on delete cascade,
  raised_at timestamptz not null default now(),
  constraint classroom_hand_queue_student_unique unique (meeting_id, student_user_id)
);

create index if not exists classroom_hand_queue_order_idx
  on public.classroom_hand_queue (meeting_id, id);

create table if not exists public.classroom_speaker_state (
  meeting_id uuid primary key references public.classroom_sessions (id) on delete cascade,
  active_student_id uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.classroom_hand_queue enable row level security;
alter table public.classroom_speaker_state enable row level security;
revoke all on public.classroom_hand_queue from anon, authenticated;
revoke all on public.classroom_speaker_state from anon, authenticated;

create or replace function public.raise_classroom_hand(p_meeting_id uuid, p_student_id uuid)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  queue_id bigint;
begin
  insert into public.classroom_hand_queue (meeting_id, student_user_id)
  values (p_meeting_id, p_student_id)
  on conflict (meeting_id, student_user_id) do nothing;

  select id into queue_id
  from public.classroom_hand_queue
  where meeting_id = p_meeting_id and student_user_id = p_student_id;

  return queue_id;
end;
$$;

create or replace function public.lower_classroom_hand(p_meeting_id uuid, p_student_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  was_speaking boolean := false;
begin
  delete from public.classroom_hand_queue
  where meeting_id = p_meeting_id and student_user_id = p_student_id;

  update public.classroom_speaker_state
  set active_student_id = null, updated_at = now()
  where meeting_id = p_meeting_id and active_student_id = p_student_id
  returning true into was_speaking;

  return coalesce(was_speaking, false);
end;
$$;

create or replace function public.grant_classroom_speaker(p_meeting_id uuid, p_student_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  current_speaker uuid;
  first_student uuid;
begin
  insert into public.classroom_speaker_state (meeting_id)
  values (p_meeting_id)
  on conflict (meeting_id) do nothing;

  select active_student_id into current_speaker
  from public.classroom_speaker_state
  where meeting_id = p_meeting_id
  for update;

  if current_speaker is not null then
    raise exception 'A student is already speaking.';
  end if;

  select student_user_id into first_student
  from public.classroom_hand_queue
  where meeting_id = p_meeting_id
  order by id
  limit 1;

  if first_student is distinct from p_student_id then
    raise exception 'Only the first student in the raised-hand queue can be approved.';
  end if;

  delete from public.classroom_hand_queue
  where meeting_id = p_meeting_id and student_user_id = p_student_id;

  update public.classroom_speaker_state
  set active_student_id = p_student_id, updated_at = now()
  where meeting_id = p_meeting_id;

  return null;
end;
$$;

revoke all on function public.raise_classroom_hand(uuid, uuid) from public, anon, authenticated;
revoke all on function public.lower_classroom_hand(uuid, uuid) from public, anon, authenticated;
revoke all on function public.grant_classroom_speaker(uuid, uuid) from public, anon, authenticated;
grant execute on function public.raise_classroom_hand(uuid, uuid) to service_role;
grant execute on function public.lower_classroom_hand(uuid, uuid) to service_role;
grant execute on function public.grant_classroom_speaker(uuid, uuid) to service_role;
