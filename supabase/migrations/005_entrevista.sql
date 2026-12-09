-- Flick: tipo "entrevista" (inclui aula e aniversário, caso as anteriores não tenham rodado). Rode no Supabase → SQL Editor.
alter table public.items drop constraint if exists items_type_check;
alter table public.items add constraint items_type_check
  check (type in ('prova','atividade','assessment','evento','entrevista','aula','aniversario','outro'));
