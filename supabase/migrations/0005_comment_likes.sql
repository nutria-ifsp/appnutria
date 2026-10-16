-- 0005_comment_likes.sql
--
-- Cole e rode isto no SQL Editor do Supabase.
--
-- Curtidas em comentários:
--   * Tabela comment_likes (uma linha por curtida; chave composta impede curtir
--     duas vezes). A contagem é feita contando as linhas — não há contador
--     denormalizado no comments.
--   * RLS: qualquer usuário logado lê; cada um só cria/remove a própria curtida.
--   * Trigger de push (usa public.handle_push_notification_trigger, da 0001)
--     para avisar o autor do comentário.
--
-- Pré-requisito para o push: redeployar a Edge Function send-push-notification
-- com o código novo (supabase/functions/send-push-notification/index.ts).

create table if not exists public.comment_likes (
  comment_id uuid        not null references public.comments(id) on delete cascade,
  user_id    uuid        not null references auth.users(id)      on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);

create index if not exists comment_likes_user_id_idx on public.comment_likes (user_id);

alter table public.comment_likes enable row level security;

drop policy if exists "comment_likes_select" on public.comment_likes;
create policy "comment_likes_select" on public.comment_likes
  for select to authenticated using (true);

drop policy if exists "comment_likes_insert_own" on public.comment_likes;
create policy "comment_likes_insert_own" on public.comment_likes
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "comment_likes_delete_own" on public.comment_likes;
create policy "comment_likes_delete_own" on public.comment_likes
  for delete to authenticated using (auth.uid() = user_id);

drop trigger if exists "comment_likes_notify_push" on public.comment_likes;
create trigger "comment_likes_notify_push"
  after insert on public.comment_likes
  for each row execute function public.handle_push_notification_trigger();
