-- 0017_no_numbers_mode.sql
--
-- Cole e rode isto no SQL Editor do Supabase.
--
-- "Modo sem números": preferência da pessoa para o app esconder, só para ela, calorias, dias de
-- sequência, contagens e números de progresso das metas. É apenas exibição: o app continua
-- calculando e salvando tudo normalmente, e nada muda para os outros usuários.
--
-- Não há Edge Function nova.

alter table public.profiles add column if not exists no_numbers_mode boolean not null default false;
