-- Flick: sessões do cronômetro (pomodoro). Rode no Supabase → SQL Editor.
create table if not exists public.study_sessions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  item_id    uuid references public.items(id) on delete set null,
  course     text,
  started_at timestamptz not null,
  minutes    integer not null check (minutes > 0),
  created_at timestamptz not null default now()
);
create index if not exists study_sessions_user_time on public.study_sessions (user_id, started_at);
alter table public.study_sessions enable row level security;
create policy "sessões: dono" on public.study_sessions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
