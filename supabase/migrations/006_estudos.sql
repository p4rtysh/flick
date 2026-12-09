-- Flick: aba Estudos (curso de cada prazo + horário marcado para fazer). Rode no Supabase → SQL Editor.
alter table public.items add column if not exists course text;
alter table public.items add column if not exists planned_at timestamptz;
