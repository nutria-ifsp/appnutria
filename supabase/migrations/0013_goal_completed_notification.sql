-- 0013_goal_completed_notification.sql
--
-- Cole e rode isto no SQL Editor do Supabase.
--
-- Notificação "Meta da semana concluída": quando os posts da semana juntam os 5 grupos
-- alimentares da meta, a pessoa recebe um aviso (item na tela de notificações + push).
--
--   * notifications.type passa a aceitar 'goal_completed'.
--   * O push dos posts agora também dispara quando os grupos de um post EXISTENTE mudam
--     (editar o post e marcar os grupos que faltam pode concluir a meta).
--   * A função do trigger passa a mandar a operação (INSERT ou UPDATE) para a Edge Function,
--     para ela não repetir os avisos de menção a cada edição de post.
--
-- ORDEM: faça o deploy da Edge Function send-push-notification ANTES de rodar este arquivo.
-- Com a função antiga, uma edição de grupos reenviaria o aviso de menção da legenda.

-- Tipo novo de notificação (recria o check mantendo os anteriores)
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications
  add constraint notifications_type_check
  check (type in ('like', 'comment_like', 'comment', 'mention', 'follow', 'group_message', 'reply', 'goal_completed'));

-- Mesma função de sempre, agora também enviando a operação (campo "op")
create or replace function public.handle_push_notification_trigger()
returns trigger
language plpgsql
security definer
as $$
begin
  perform net.http_post(
    url := 'https://egoceniricvxorzeqihu.supabase.co/functions/v1/send-push-notification',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := jsonb_build_object('table', TG_TABLE_NAME, 'op', TG_OP, 'record', row_to_json(NEW))
  );
  return NEW;
end;
$$;

-- Só quando os grupos mudam e ficam preenchidos
drop trigger if exists "posts_food_groups_notify_push" on public.posts;
create trigger "posts_food_groups_notify_push"
  after update of food_groups on public.posts
  for each row
  when (new.food_groups is not null and new.food_groups is distinct from old.food_groups)
  execute function public.handle_push_notification_trigger();
