-- 0001_push_notifications_setup.sql
--
-- Cole e rode isto no SQL Editor do Supabase (projeto egoceniricvxorzeqihu).
--
-- O que faz:
--   1. Adiciona push_token e notification_prefs ao profiles
--   2. Habilita pg_net e cria uma função de trigger que chama a Edge Function
--      send-push-notification via HTTP
--   3. Cria 4 triggers (likes, comments, follows, group_messages) usando essa função
--
-- Pré-requisito: a Edge Function send-push-notification já deployada com
-- "Verify JWT" DESLIGADO (ver supabase/README.md) — sem isso o pg_net recebe 401.

-- ── Colunas novas no profiles ─────────────────────────────────────────────
alter table public.profiles
  add column if not exists push_token text,
  add column if not exists notification_prefs jsonb not null default '{
    "likes": true,
    "comments": true,
    "follows": true,
    "group_messages": true,
    "streak_reminder": true
  }'::jsonb;

-- ── pg_net — permite chamar HTTP a partir de um trigger ────────────────────
create extension if not exists pg_net;

-- ── Função de trigger genérica — dispara a Edge Function em qualquer tabela ─
create or replace function public.handle_push_notification_trigger()
returns trigger
language plpgsql
security definer
as $$
begin
  perform net.http_post(
    url := 'https://egoceniricvxorzeqihu.supabase.co/functions/v1/send-push-notification',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := jsonb_build_object('table', TG_TABLE_NAME, 'record', row_to_json(NEW))
  );
  return NEW;
end;
$$;

-- ── Triggers ─────────────────────────────────────────────────────────────
drop trigger if exists "likes_notify_push" on public.likes;
create trigger "likes_notify_push"
  after insert on public.likes
  for each row execute function public.handle_push_notification_trigger();

drop trigger if exists "comments_notify_push" on public.comments;
create trigger "comments_notify_push"
  after insert on public.comments
  for each row execute function public.handle_push_notification_trigger();

drop trigger if exists "follows_notify_push" on public.follows;
create trigger "follows_notify_push"
  after insert on public.follows
  for each row execute function public.handle_push_notification_trigger();

drop trigger if exists "group_messages_notify_push" on public.group_messages;
create trigger "group_messages_notify_push"
  after insert on public.group_messages
  for each row execute function public.handle_push_notification_trigger();
