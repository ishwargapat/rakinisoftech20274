create table if not exists public.compiler_projects (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  language text not null,
  class_name text not null default '',
  subject text not null default '',
  files jsonb not null check (jsonb_typeof(files) = 'array'),
  status text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  current_revision integer not null default 1 check (current_revision > 0),
  byte_size bigint not null default 0 check (byte_size >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists compiler_projects_user_updated_idx
  on public.compiler_projects (user_id, updated_at desc);

create table if not exists public.compiler_project_versions (
  project_id uuid not null references public.compiler_projects (id) on delete cascade,
  revision integer not null check (revision > 0),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  byte_size bigint not null check (byte_size >= 0),
  created_at timestamptz not null default now(),
  primary key (project_id, revision)
);

alter table public.compiler_projects enable row level security;
alter table public.compiler_project_versions enable row level security;
revoke all on public.compiler_projects from anon, authenticated;
revoke all on public.compiler_project_versions from anon, authenticated;

create or replace function public.create_compiler_project(
  p_id uuid,
  p_user_id uuid,
  p_name text,
  p_language text,
  p_class_name text,
  p_subject text,
  p_files jsonb,
  p_status text,
  p_byte_size bigint
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.compiler_projects (
    id, user_id, name, language, class_name, subject, files, status, current_revision, byte_size
  ) values (
    p_id, p_user_id, p_name, p_language, p_class_name, p_subject, p_files, p_status, 1, p_byte_size
  );

  insert into public.compiler_project_versions (project_id, revision, snapshot, byte_size)
  values (p_id, 1, jsonb_build_object(
    'name', p_name,
    'language', p_language,
    'className', p_class_name,
    'subject', p_subject,
    'files', p_files,
    'status', p_status
  ), p_byte_size);
end;
$$;

create or replace function public.save_compiler_project(
  p_project_id uuid,
  p_user_id uuid,
  p_expected_revision integer,
  p_name text,
  p_language text,
  p_class_name text,
  p_subject text,
  p_files jsonb,
  p_status text,
  p_byte_size bigint
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  project public.compiler_projects%rowtype;
  next_revision integer;
begin
  select * into project
  from public.compiler_projects
  where id = p_project_id and user_id = p_user_id
  for update;

  if not found or project.current_revision <> p_expected_revision then
    return false;
  end if;

  if project.name = p_name
    and project.language = p_language
    and project.class_name = p_class_name
    and project.subject = p_subject
    and project.files = p_files
    and project.status = p_status
    and project.byte_size = p_byte_size then
    return true;
  end if;

  next_revision := project.current_revision + 1;
  update public.compiler_projects
  set name = p_name,
      language = p_language,
      class_name = p_class_name,
      subject = p_subject,
      files = p_files,
      status = p_status,
      current_revision = next_revision,
      byte_size = p_byte_size,
      updated_at = now()
  where id = p_project_id and user_id = p_user_id;

  insert into public.compiler_project_versions (project_id, revision, snapshot, byte_size)
  values (p_project_id, next_revision, jsonb_build_object(
    'name', p_name,
    'language', p_language,
    'className', p_class_name,
    'subject', p_subject,
    'files', p_files,
    'status', p_status
  ), p_byte_size);

  return true;
end;
$$;

revoke all on function public.create_compiler_project(uuid, uuid, text, text, text, text, jsonb, text, bigint) from public, anon, authenticated;
revoke all on function public.save_compiler_project(uuid, uuid, integer, text, text, text, text, jsonb, text, bigint) from public, anon, authenticated;
grant execute on function public.create_compiler_project(uuid, uuid, text, text, text, text, jsonb, text, bigint) to service_role;
grant execute on function public.save_compiler_project(uuid, uuid, integer, text, text, text, text, jsonb, text, bigint) to service_role;
