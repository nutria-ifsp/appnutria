-- 0006_notifications.sql
--
-- Cole e rode isto no SQL Editor do Supabase.
--
-- Tela de notificações: guarda cada notificação em uma tabela, além do push.
--   * O registro é criado pela Edge Function send-push-notification (service
--     role, que ignora RLS) sempre que a preferência do tipo está ligada —
--     mesmo que a pessoa não tenha push_token.
--   * RLS: cada usuário lê, marca como lida e apaga só as próprias; ninguém
--     insere pelo app.
--   * post_id e comment_id NÃO têm foreign key de propósito: se o post/comentário
--     for excluído a notificação continua na lista, e o app avisa "esse conteúdo
--     não está mais disponível" ao tocar. group_id tem FK (apagar o grupo apaga
--     as notificações dele).
--   * Entra na publicação supabase_realtime para a lista atualizar ao vivo.
--
-- Pré-requisito: redeployar a Edge Function send-push-notification com o código
-- novo (supabase/functions/send-push-notification/index.ts).

create table if not exists public.notifications (
  id         uuid        primary key default gen_random_uuid(),
  user_id    uuid        not null references auth.users(id)     on delete cascade,  -- destinatário
  actor_id   uuid        references public.profiles(id)         on delete cascade,  -- quem gerou a ação
  type       text        not null check (type in ('like', 'comment_like', 'comment', 'mention', 'follow', 'group_message')),
  post_id    integer,
  comment_id uuid,
  group_id   uuid        references public.groups(id)           on delete cascade,
  content    text,
  read       boolean     not null default false,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

create index if not exists notifications_user_unread_idx
  on public.notifications (user_id) where read = false;

alter table public.notifications enable row level security;

drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own" on public.notifications
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own" on public.notifications
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "notifications_delete_own" on public.notifications;
create policy "notifications_delete_own" on public.notifications
  for delete to authenticated using (auth.uid() = user_id);

-- Realtime (idempotente)
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
