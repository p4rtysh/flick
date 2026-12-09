-- Flick: tudo o que o banco precisa, num arquivo só.
-- Supabase → SQL Editor → New query → cole este arquivo inteiro → Run. (Rode uma vez, num projeto novo.)
-- Gerado a partir de supabase/migrations (001 a 009). Para quem já usa o Flick, as migrações novas saem separadas.

-- ===== 001_init.sql =====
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

-- ===== 002_nao_consegui.sql =====
-- "Não consegui" + justificativa. Só precisa rodar se você já tinha rodado o 001 antes desta versão.
alter table public.items drop constraint if exists items_status_check;
alter table public.items add constraint items_status_check check (status in ('pendente','feito','perdido','ignorado'));
alter table public.items add column if not exists missed_reason text;
alter table public.items add column if not exists justification text;

-- ===== 003_aula.sql =====
-- Flick: novo tipo "aula". Rode no Supabase → SQL Editor.
alter table public.items drop constraint if exists items_type_check;
alter table public.items add constraint items_type_check
  check (type in ('prova','atividade','assessment','evento','aula','outro'));

-- ===== 004_aniversario.sql =====
-- Flick: tipo "aniversário" (inclui "aula", caso a 003 não tenha rodado). Rode no Supabase → SQL Editor.
alter table public.items drop constraint if exists items_type_check;
alter table public.items add constraint items_type_check
  check (type in ('prova','atividade','assessment','evento','aula','aniversario','outro'));

-- ===== 005_entrevista.sql =====
-- Flick: tipo "entrevista" (inclui aula e aniversário, caso as anteriores não tenham rodado). Rode no Supabase → SQL Editor.
alter table public.items drop constraint if exists items_type_check;
alter table public.items add constraint items_type_check
  check (type in ('prova','atividade','assessment','evento','entrevista','aula','aniversario','outro'));

-- ===== 006_estudos.sql =====
-- Flick: aba Estudos (curso de cada prazo + horário marcado para fazer). Rode no Supabase → SQL Editor.
alter table public.items add column if not exists course text;
alter table public.items add column if not exists planned_at timestamptz;

-- ===== 007_cronometro.sql =====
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

-- ===== 008_origens.sql =====
-- Flick: origens livres. Conexões personalizadas usam o próprio id como origem do prazo
-- (ex.: 'portal-da-faculdade'). Rode no Supabase → SQL Editor.
alter table public.items drop constraint if exists items_source_check;
alter table public.items add constraint items_source_check check (length(source) between 1 and 60);

-- ===== 009_leituras.sql =====
-- Flick: laboratório de leituras (livros + páginas lidas por dia). Rode no Supabase → SQL Editor.
create table if not exists public.books (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title        text not null,
  author       text,
  pages        integer check (pages is null or pages > 0),
  cover_url    text,
  status       text not null default 'quero' check (status in ('lendo','quero','lido','abandonado')),
  current_page integer not null default 0,
  started_at   date,
  finished_at  date,
  rating       smallint check (rating is null or rating between 1 and 5),
  review       text,
  quotes       jsonb not null default '[]'::jsonb,
  due_at       timestamptz,
  item_id      uuid references public.items(id) on delete set null,
  created_at   timestamptz not null default now()
);
create table if not exists public.reading_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  book_id    uuid not null references public.books(id) on delete cascade,
  day        date not null,
  pages      integer not null check (pages > 0),
  minutes    integer,
  created_at timestamptz not null default now()
);
create index if not exists reading_logs_user_day on public.reading_logs (user_id, day);
alter table public.books enable row level security;
alter table public.reading_logs enable row level security;
create policy "livros: dono" on public.books for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "leituras: dono" on public.reading_logs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
