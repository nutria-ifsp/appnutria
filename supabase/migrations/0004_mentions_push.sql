-- 0004_mentions_push.sql
--
-- Cole e rode isto no SQL Editor do Supabase.
--
-- Notificação push de menções ("@username" na legenda ou em comentários):
--   * Comentários já têm trigger (comments_notify_push, da migration 0001);
--     a Edge Function send-push-notification passou a tratar as menções nelas.
--   * Posts ainda não tinham trigger — este arquivo cria a de INSERT em posts
--     para notificar quem é mencionado na legenda.
--
-- Não precisa de coluna nova: notification_prefs.mentions é lido com "ativado"
-- como padrão quando a chave não existe.
--
-- Pré-requisito: redeployar a Edge Function send-push-notification com o
-- código novo (supabase/functions/send-push-notification/index.ts).

drop trigger if exists "posts_notify_push" on public.posts;
create trigger "posts_notify_push"
  after insert on public.posts
  for each row execute function public.handle_push_notification_trigger();
