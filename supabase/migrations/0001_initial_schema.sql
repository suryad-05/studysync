-- StudySync initial database schema (PostgreSQL 15+ / Supabase)
-- Run this migration once in the Supabase SQL Editor or via `supabase db push`.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Helper: updated_at trigger
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------------

-- User profiles (1:1 with auth.users)
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  avatar_url text,
  timezone text not null default 'UTC',
  bio text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- User settings & preferences (1:1 with auth.users)
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  daily_goal_minutes int not null default 120 check (daily_goal_minutes between 1 and 1440),
  default_focus_minutes int not null default 25 check (default_focus_minutes between 1 and 720),
  short_break_minutes int not null default 5 check (short_break_minutes between 1 and 120),
  long_break_minutes int not null default 15 check (long_break_minutes between 1 and 180),
  long_break_interval int not null default 4 check (long_break_interval between 2 and 12),
  auto_start_breaks boolean not null default false,
  auto_start_focus boolean not null default false,
  sound_enabled boolean not null default true,
  notifications_enabled boolean not null default true,
  grace_days_enabled boolean not null default false,
  grace_days_per_week int not null default 0 check (grace_days_per_week between 0 and 2),
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  updated_at timestamptz not null default now()
);

-- Subjects
create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  color text not null default '#4f46e5' check (color ~ '^#[0-9a-fA-F]{6}$'),
  description text not null default '',
  goal_hours_per_week numeric(5, 1) not null default 5.0 check (goal_hours_per_week between 0 and 168),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create unique index if not exists idx_subjects_user_name_ci
  on public.subjects (user_id, lower(trim(name)));

-- Major tasks
create table if not exists public.major_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  subject_id uuid,
  title text not null check (length(trim(title)) between 1 and 200),
  description text not null default '',
  category text not null default 'General' check (length(trim(category)) between 1 and 60),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  due_date date,
  status text not null default 'pending' check (status in ('pending', 'in_progress', 'completed')),
  completed_at timestamptz,
  completed_day date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (subject_id, user_id)
    references public.subjects(id, user_id)
    on delete set null (subject_id)
);

create index if not exists idx_major_tasks_user_due on public.major_tasks (user_id, status, due_date);

-- Minor tasks
create table if not exists public.minor_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  subject_id uuid,
  title text not null check (length(trim(title)) between 1 and 200),
  notes text not null default '',
  due_date date,
  reminder_at timestamptz,
  completed boolean not null default false,
  completed_at timestamptz,
  completed_day date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (subject_id, user_id)
    references public.subjects(id, user_id)
    on delete set null (subject_id)
);

create index if not exists idx_minor_tasks_user_due on public.minor_tasks (user_id, completed, due_date);

-- Focus sessions (id is client-generated UUID for idempotent duplicate prevention)
create table if not exists public.focus_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  subject_id uuid,
  major_task_id uuid,
  minor_task_id uuid,
  mode text not null default 'focus' check (mode in ('focus', 'short_break', 'long_break')),
  planned_seconds int not null check (planned_seconds between 60 and 43200),
  actual_seconds int not null check (actual_seconds between 1 and 43200),
  completed boolean not null default true,
  study_day date not null,
  timezone text not null default 'UTC',
  started_at timestamptz not null default now(),
  ended_at timestamptz not null default now(),
  note text not null default '',
  created_at timestamptz not null default now(),
  foreign key (subject_id, user_id)
    references public.subjects(id, user_id)
    on delete set null (subject_id),
  foreign key (major_task_id, user_id)
    references public.major_tasks(id, user_id)
    on delete set null (major_task_id),
  foreign key (minor_task_id, user_id)
    references public.minor_tasks(id, user_id)
    on delete set null (minor_task_id)
);

create index if not exists idx_focus_sessions_user_day on public.focus_sessions (user_id, study_day desc);
create index if not exists idx_focus_sessions_user_subject on public.focus_sessions (user_id, subject_id);

-- Daily study records (automatically maintained from focus_sessions where mode='focus')
create table if not exists public.study_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  study_day date not null,
  total_seconds int not null default 0 check (total_seconds >= 0),
  session_count int not null default 0 check (session_count >= 0),
  goal_minutes_snapshot int not null default 120 check (goal_minutes_snapshot between 1 and 1440),
  goal_met boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (user_id, study_day)
);

create index if not exists idx_study_records_user_day on public.study_records (user_id, study_day desc);

-- Daily streaks (automatically maintained from study_records + grace-day settings)
create table if not exists public.daily_streaks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  study_day date not null,
  goal_met boolean not null default false,
  is_grace_day boolean not null default false,
  streak_count int not null default 0 check (streak_count >= 0),
  updated_at timestamptz not null default now(),
  unique (user_id, study_day)
);

create index if not exists idx_daily_streaks_user_day on public.daily_streaks (user_id, study_day desc);

-- ---------------------------------------------------------------------------
-- 3. updated_at triggers
-- ---------------------------------------------------------------------------
drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_user_settings_updated_at on public.user_settings;
create trigger trg_user_settings_updated_at before update on public.user_settings
  for each row execute function public.set_updated_at();

drop trigger if exists trg_subjects_updated_at on public.subjects;
create trigger trg_subjects_updated_at before update on public.subjects
  for each row execute function public.set_updated_at();

drop trigger if exists trg_major_tasks_updated_at on public.major_tasks;
create trigger trg_major_tasks_updated_at before update on public.major_tasks
  for each row execute function public.set_updated_at();

drop trigger if exists trg_minor_tasks_updated_at on public.minor_tasks;
create trigger trg_minor_tasks_updated_at before update on public.minor_tasks
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. Automatic aggregation functions (study_records & daily_streaks)
-- ---------------------------------------------------------------------------
create or replace function public.recompute_study_day(p_user_id uuid, p_day date)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total int;
  v_count int;
  v_goal int;
begin
  if p_user_id is null or p_day is null then
    return;
  end if;

  select coalesce(daily_goal_minutes, 120)
    into v_goal
    from public.user_settings
   where user_id = p_user_id;
  v_goal := coalesce(v_goal, 120);

  select coalesce(sum(actual_seconds), 0)::int, count(*)::int
    into v_total, v_count
    from public.focus_sessions
   where user_id = p_user_id
     and study_day = p_day
     and mode = 'focus';

  if v_count = 0 or v_total = 0 then
    delete from public.study_records
     where user_id = p_user_id and study_day = p_day;
  else
    insert into public.study_records (
      user_id, study_day, total_seconds, session_count, goal_minutes_snapshot, goal_met, updated_at
    )
    values (
      p_user_id, p_day, v_total, v_count, v_goal, (v_total >= v_goal * 60), now()
    )
    on conflict (user_id, study_day) do update
      set total_seconds = excluded.total_seconds,
          session_count = excluded.session_count,
          goal_minutes_snapshot = excluded.goal_minutes_snapshot,
          goal_met = excluded.goal_met,
          updated_at = now();
  end if;
end;
$$;

create or replace function public.recompute_user_streaks(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_grace_enabled boolean := false;
  v_grace_per_week int := 0;
  v_min_day date;
  v_max_day date;
  v_d date;
  v_met boolean;
  v_run int := 0;
  v_week date;
  v_cur_week date := null;
  v_grace_used int := 0;
begin
  if p_user_id is null then
    return;
  end if;

  select coalesce(grace_days_enabled, false), coalesce(grace_days_per_week, 0)
    into v_grace_enabled, v_grace_per_week
    from public.user_settings
   where user_id = p_user_id;

  delete from public.daily_streaks where user_id = p_user_id;

  select min(study_day), max(study_day)
    into v_min_day, v_max_day
    from public.study_records
   where user_id = p_user_id
     and goal_met = true;

  if v_min_day is null then
    return;
  end if;

  for v_d in
    select gs::date
      from generate_series(v_min_day, v_max_day, interval '1 day') as gs
     order by gs
  loop
    v_week := date_trunc('week', v_d)::date;
    if v_cur_week is distinct from v_week then
      v_cur_week := v_week;
      v_grace_used := 0;
    end if;

    select coalesce(goal_met, false)
      into v_met
      from public.study_records
     where user_id = p_user_id and study_day = v_d;
    v_met := coalesce(v_met, false);

    if v_met then
      v_run := v_run + 1;
      insert into public.daily_streaks (user_id, study_day, goal_met, is_grace_day, streak_count, updated_at)
      values (p_user_id, v_d, true, false, v_run, now());
    elsif v_grace_enabled and v_grace_per_week > 0 and v_run > 0 and v_grace_used < v_grace_per_week then
      v_grace_used := v_grace_used + 1;
      insert into public.daily_streaks (user_id, study_day, goal_met, is_grace_day, streak_count, updated_at)
      values (p_user_id, v_d, false, true, v_run, now());
    else
      v_run := 0;
    end if;
  end loop;
end;
$$;

-- Trigger on focus_sessions
create or replace function public.trg_fn_focus_session_sync()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.recompute_study_day(old.user_id, old.study_day);
    perform public.recompute_user_streaks(old.user_id);
    return old;
  elsif tg_op = 'UPDATE' then
    perform public.recompute_study_day(old.user_id, old.study_day);
    if new.user_id <> old.user_id or new.study_day <> old.study_day then
      perform public.recompute_study_day(new.user_id, new.study_day);
    end if;
    perform public.recompute_user_streaks(new.user_id);
    if new.user_id <> old.user_id then
      perform public.recompute_user_streaks(old.user_id);
    end if;
    return new;
  else
    perform public.recompute_study_day(new.user_id, new.study_day);
    perform public.recompute_user_streaks(new.user_id);
    return new;
  end if;
end;
$$;

drop trigger if exists trg_focus_sessions_sync on public.focus_sessions;
create trigger trg_focus_sessions_sync
  after insert or update or delete on public.focus_sessions
  for each row execute function public.trg_fn_focus_session_sync();

-- Trigger on user_settings when goal or grace-day settings change
create or replace function public.trg_fn_settings_recompute()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.study_records
     set goal_minutes_snapshot = new.daily_goal_minutes,
         goal_met = (total_seconds >= new.daily_goal_minutes * 60),
         updated_at = now()
   where user_id = new.user_id;

  perform public.recompute_user_streaks(new.user_id);
  return new;
end;
$$;

drop trigger if exists trg_settings_recompute on public.user_settings;
create trigger trg_settings_recompute
  after update of daily_goal_minutes, grace_days_enabled, grace_days_per_week on public.user_settings
  for each row execute function public.trg_fn_settings_recompute();

-- Restrict internal trigger helpers from direct client invocation
revoke all on function public.recompute_study_day(uuid, date) from public, anon, authenticated;
revoke all on function public.recompute_user_streaks(uuid) from public, anon, authenticated;
revoke all on function public.trg_fn_focus_session_sync() from public, anon, authenticated;
revoke all on function public.trg_fn_settings_recompute() from public, anon, authenticated;

-- Safe RPC for authenticated users to refresh their own streaks if needed
create or replace function public.refresh_my_streaks()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  perform public.recompute_user_streaks(auth.uid());
end;
$$;

revoke all on function public.refresh_my_streaks() from public, anon;
grant execute on function public.refresh_my_streaks() to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Signup trigger: auto-create profile + default settings
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (user_id, full_name, email, timezone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''),
    coalesce(new.email, ''),
    coalesce(nullif(new.raw_user_meta_data->>'timezone', ''), 'UTC')
  )
  on conflict (user_id) do nothing;

  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 6. Security Invoker View for subject-wise totals
-- ---------------------------------------------------------------------------
create or replace view public.subject_study_totals
with (security_invoker = true) as
select
  fs.user_id,
  fs.subject_id,
  coalesce(s.name, 'Unassigned') as subject_name,
  coalesce(s.color, '#64748b') as subject_color,
  sum(fs.actual_seconds)::int as total_seconds,
  count(*)::int as session_count
from public.focus_sessions fs
left join public.subjects s
  on s.id = fs.subject_id and s.user_id = fs.user_id
where fs.mode = 'focus'
group by fs.user_id, fs.subject_id, s.name, s.color;

-- ---------------------------------------------------------------------------
-- 7. Row Level Security (RLS)
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.subjects enable row level security;
alter table public.major_tasks enable row level security;
alter table public.minor_tasks enable row level security;
alter table public.focus_sessions enable row level security;
alter table public.study_records enable row level security;
alter table public.daily_streaks enable row level security;

-- Profiles
drop policy if exists profiles_own_select on public.profiles;
drop policy if exists profiles_own_insert on public.profiles;
drop policy if exists profiles_own_update on public.profiles;
create policy profiles_own_select on public.profiles for select to authenticated using (auth.uid() = user_id);
create policy profiles_own_insert on public.profiles for insert to authenticated with check (auth.uid() = user_id);
create policy profiles_own_update on public.profiles for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- User Settings
drop policy if exists user_settings_own_select on public.user_settings;
drop policy if exists user_settings_own_insert on public.user_settings;
drop policy if exists user_settings_own_update on public.user_settings;
create policy user_settings_own_select on public.user_settings for select to authenticated using (auth.uid() = user_id);
create policy user_settings_own_insert on public.user_settings for insert to authenticated with check (auth.uid() = user_id);
create policy user_settings_own_update on public.user_settings for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Full CRUD own policies for user-editable tables
do $$
declare
  t text;
begin
  foreach t in array array['subjects', 'major_tasks', 'minor_tasks', 'focus_sessions'] loop
    execute format('drop policy if exists %I_own_all on public.%I', t, t);
    execute format(
      'create policy %I_own_all on public.%I for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)',
      t, t
    );
  end loop;
end $$;

-- Read-only own policies for trigger-maintained aggregate tables (prevents spoofing)
drop policy if exists study_records_own_select on public.study_records;
create policy study_records_own_select on public.study_records for select to authenticated using (auth.uid() = user_id);

drop policy if exists daily_streaks_own_select on public.daily_streaks;
create policy daily_streaks_own_select on public.daily_streaks for select to authenticated using (auth.uid() = user_id);
