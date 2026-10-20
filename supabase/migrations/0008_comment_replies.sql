-- 0008_comment_replies.sql
--
-- Cole e rode isto no SQL Editor do Supabase.
--
-- Respostas em comentários (um único nível):
--   * comments.parent_id: comentário "raiz" ao qual a resposta pertence. Apagar o
--     comentário raiz apaga as respostas junto (ON DELETE CASCADE).
--   * comments.reply_to_user_id: quem foi respondido (o autor do comentário que a
--     pessoa tocou em "Responder"). Ao responder uma RESPOSTA, parent_id continua
--     sendo a raiz (mesmo nível) e reply_to_user_id é o autor da resposta — é ele
--     quem recebe a notificação "respondeu seu comentário".
--   * Trigger que garante a regra de um nível e que a resposta é do mesmo post do
--     comentário respondido, mesmo que o app esteja desatualizado.
--   * notifications.type passa a aceitar 'reply'.
--
-- Pré-requisito para o push: redeployar a Edge Function send-push-notification com
-- o código novo (supabase/functions/send-push-notification/index.ts).

alter table public.comments
  add column if not exists parent_id uuid references public.comments(id) on delete cascade,
  add column if not exists reply_to_user_id uuid references public.profiles(id) on delete set null;

create index if not exists comments_parent_id_idx
  on public.comments (parent_id) where parent_id is not null;

-- Só um nível de respostas, e no mesmo post
create or replace function public.enforce_single_level_replies()
returns trigger
language plpgsql
as $$
declare
  parent_row record;
begin
  if new.parent_id is null then
    return new;
  end if;

  select post_id, parent_id into parent_row from public.comments where id = new.parent_id;

  if not found then
    raise exception 'Comentário respondido não encontrado';
  end if;
  if parent_row.parent_id is not null then
    raise exception 'Respostas só podem ter um nível: responda ao comentário raiz';
  end if;
  if parent_row.post_id <> new.post_id then
    raise exception 'A resposta precisa ser no mesmo post do comentário respondido';
  end if;

  return new;
end;
$$;

drop trigger if exists "comments_single_level_replies" on public.comments;
create trigger "comments_single_level_replies"
  before insert on public.comments
  for each row execute function public.enforce_single_level_replies();

-- Tipo de notificação novo: 'reply' (recria o check mantendo os tipos anteriores)
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications
  add constraint notifications_type_check
  check (type in ('like', 'comment_like', 'comment', 'mention', 'follow', 'group_message', 'reply'));
