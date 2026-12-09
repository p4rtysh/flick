-- Flick: tabelas principais. Rode no Supabase → SQL Editor.

create table if not exists public.items (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users(id) on delete cascade,
  source             text not null default 'manual' check (source in ('gmail','gcal','notion','manual')),
  external_id        text,
  account            text,
  title              text not null,
  subtitle           text,
  type               text not null default 'outro' check (type in ('prova','atividade','assessment','evento','outro')),
  due_at             timestamptz not null,
  duration_min       integer not null default 60 check (duration_min > 0),
  status             text not null default 'pendente' check (status in ('pendente','feito','perdido','ignorado')),
  priority           smallint not null default 2 check (priority between 1 and 3),
  link               text,
  notes              text,
  needs_confirmation boolean not null default false,
  completed_at       timestamptz,
  missed_reason      text,
  justification      text,
  created_at         timestamptz not null default now(),
  unique (user_id, source, external_id)
);
create index if not exists items_user_due on public.items (user_id, due_at);

create table if not exists public.settings (
  user_id    uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.items enable row level security;
alter table public.settings enable row level security;

create policy "itens: dono" on public.items for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "ajustes: dono" on public.settings for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
