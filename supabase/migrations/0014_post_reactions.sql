-- 0014_post_reactions.sql
--
-- Cole e rode isto no SQL Editor do Supabase.
--
-- Reações com significado, SEPARADAS da curtida: o coração (tabela likes) continua como está e
-- as reações "boa escolha 💪", "quero a receita 😋" e "me inspirou 🌱" ficam numa tabela própria.
-- Uma pessoa pode curtir E reagir ao mesmo post; reação, só uma por post (trocar = atualizar).
--
--   * post_reactions: uma linha por pessoa e post, com a reação (RLS: todos leem, cada um mexe
--     só nas próprias).
--   * posts.reactions: resumo { "boa_escolha": 2, "me_inspirou": 1 } mantido por trigger, para os
--     feeds mostrarem as reações mais usadas sem consultar a tabela inteira.
--   * notifications.type aceita 'reaction'; o push usa a preferência "Curtidas".
--
-- ORDEM: faça o deploy da Edge Function send-push-notification ANTES de rodar este arquivo.
--
-- Este arquivo também desfaz a primeira versão desta migration (reação dentro de likes), caso ela
-- já tenha sido rodada: pode rodar de qualquer jeito, nada se perde (likes volta a ser só curtida).

-- ── Limpeza da primeira versão (reação dentro de likes) ─────────────────────────────────────
drop trigger if exists "likes_reaction_notify_push" on public.likes;
drop trigger if exists likes_refresh_reactions on public.likes;
drop function if exists public.likes_refresh_reactions();
drop policy if exists "likes_update_own" on public.likes;
alter table public.likes drop constraint if exists likes_reaction_check;
alter table public.likes drop column if exists reaction;

-- ── Reações ──────────────────────────────────────────────────────────────────────────────────
create table if not exists public.post_reactions (
  post_id    bigint      not null references public.posts(id) on delete cascade,
  user_id    uuid        not null references auth.users(id)   on delete cascade,
  reaction   text        not null,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id),
  constraint post_reactions_reaction_check check (reaction in ('boa_escolha', 'quero_receita', 'me_inspirou'))
);

create index if not exists post_reactions_post_idx on public.post_reactions (post_id);

alter table public.post_reactions enable row level security;

drop policy if exists "post_reactions_select" on public.post_reactions;
create policy "post_reactions_select" on public.post_reactions
  for select to authenticated using (true);

drop policy if exists "post_reactions_insert_own" on public.post_reactions;
create policy "post_reactions_insert_own" on public.post_reactions
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "post_reactions_update_own" on public.post_reactions;
create policy "post_reactions_update_own" on public.post_reactions
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "post_reactions_delete_own" on public.post_reactions;
create policy "post_reactions_delete_own" on public.post_reactions
  for delete to authenticated using (auth.uid() = user_id);

-- ── Resumo por post ──────────────────────────────────────────────────────────────────────────
alter table public.posts add column if not exists reactions jsonb not null default '{}'::jsonb;

create or replace function public.refresh_post_reactions(p_post_id bigint)
returns void
language sql
security definer
set search_path = public
as $$
  update public.posts
  set reactions = coalesce(
    (select jsonb_object_agg(reaction, c)
       from (select reaction, count(*) as c from public.post_reactions where post_id = p_post_id group by reaction) t),
    '{}'::jsonb)
  where id = p_post_id;
$$;

create or replace function public.post_reactions_refresh()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    perform public.refresh_post_reactions(new.post_id);
  end if;
  if tg_op in ('DELETE', 'UPDATE') then
    perform public.refresh_post_reactions(old.post_id);
  end if;
  return null;
end;
$$;

drop trigger if exists post_reactions_refresh on public.post_reactions;
create trigger post_reactions_refresh
  after insert or update of reaction or delete on public.post_reactions
  for each row execute function public.post_reactions_refresh();

-- Zera o resumo deixado pela primeira versão (que contava corações)
update public.posts set reactions = '{}'::jsonb where reactions <> '{}'::jsonb;

-- ── Notificação ──────────────────────────────────────────────────────────────────────────────
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications
  add constraint notifications_type_check
  check (type in ('like', 'comment_like', 'comment', 'mention', 'follow', 'group_message', 'reply', 'goal_completed', 'reaction'));

-- Novo aviso quando alguém reage; na troca de reação a função só atualiza o aviso existente
drop trigger if exists "post_reactions_notify_push" on public.post_reactions;
create trigger "post_reactions_notify_push"
  after insert on public.post_reactions
  for each row execute function public.handle_push_notification_trigger();

drop trigger if exists "post_reactions_change_notify_push" on public.post_reactions;
create trigger "post_reactions_change_notify_push"
  after update of reaction on public.post_reactions
  for each row
  when (new.reaction is distinct from old.reaction)
  execute function public.handle_push_notification_trigger();
