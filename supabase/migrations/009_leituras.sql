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
