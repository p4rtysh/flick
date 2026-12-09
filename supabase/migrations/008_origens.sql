-- Flick: origens livres. Conexões personalizadas usam o próprio id como origem do prazo
-- (ex.: 'portal-da-faculdade'). Rode no Supabase → SQL Editor.
alter table public.items drop constraint if exists items_source_check;
alter table public.items add constraint items_source_check check (length(source) between 1 and 60);
