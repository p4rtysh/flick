-- "Não consegui" + justificativa. Só precisa rodar se você já tinha rodado o 001 antes desta versão.
alter table public.items drop constraint if exists items_status_check;
alter table public.items add constraint items_status_check check (status in ('pendente','feito','perdido','ignorado'));
alter table public.items add column if not exists missed_reason text;
alter table public.items add column if not exists justification text;
