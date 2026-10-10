-- 0002_streak_reminder_cron.sql
--
-- Agenda a Edge Function streak-reminder para rodar 1x/dia.
-- Rode isto DEPOIS de deployar a function streak-reminder com --no-verify-jwt
-- (ver supabase/README.md).

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 20:00 UTC ≈ 17:00 no horário de Brasília (UTC-3). Ajuste o horário no cron
-- abaixo se quiser outro horário de envio.
select cron.schedule(
  'streak-reminder-daily',
  '0 20 * * *',
  $$
  select net.http_post(
    url := 'https://egoceniricvxorzeqihu.supabase.co/functions/v1/streak-reminder',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := '{}'::jsonb
  );
  $$
);

-- Para remover o agendamento no futuro, se precisar:
-- select cron.unschedule('streak-reminder-daily');
