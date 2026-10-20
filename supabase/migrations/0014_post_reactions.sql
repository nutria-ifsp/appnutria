-- 0014_post_reactions.sql
--
-- Cole e rode isto no SQL Editor do Supabase.
--
-- Reações com significado: além do coração, "boa escolha", "quero a receita" e "me inspirou".
-- A tabela likes ganha o tipo da reação; as curtidas que já existem viram o coração (padrão).
-- Cada pessoa continua com no máximo uma linha por post (trocar a reação = atualizar a linha).
--
--   * likes.reaction: heart | boa_escolha | quero_receita | me_inspirou.
--   * likes_update_own: política que deixa a pessoa trocar a PRÓPRIA reação (sem ela o UPDATE
--     seria barrado em silêncio, como aconteceu com a exclusão de comentários).
--   * posts.reactions: resumo { "heart": 3, "me_inspirou": 1 } mantido por trigger, para os feeds
--     mostrarem os ícones mais usados sem consultar todas as curtidas.
--   * O push passa a disparar também quando a reação muda (a função atualiza o texto do aviso
--     já existente, sem enviar outro push).
--
-- ORDEM: faça o deploy da Edge Function send-push-notification ANTES de rodar este arquivo.

-- Tipo da reação
alter table public.likes add column if not exists reaction text not null default 'heart';

alter table public.likes drop constraint if exists likes_reaction_check;
alter table public.likes
  add constraint likes_reaction_check
  check (reaction in ('heart', 'boa_escolha', 'quero_receita', 'me_inspirou'));

-- Trocar a própria reação
drop policy if exists "likes_update_own" on public.likes;
create policy "likes_update_own" on public.likes
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Resumo por post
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
       from (select reaction, count(*) as c from public.likes where post_id = p_post_id group by reaction) t),
    '{}'::jsonb)
  where id = p_post_id;
$$;

create or replace function public.likes_refresh_reactions()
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

drop trigger if exists likes_refresh_reactions on public.likes;
create trigger likes_refresh_reactions
  after insert or update of reaction or delete on public.likes
  for each row execute function public.likes_refresh_reactions();

-- Posts que já têm curtidas: o resumo começa com os corações
update public.posts p
set reactions = coalesce(
  (select jsonb_object_agg(reaction, c)
     from (select reaction, count(*) as c from public.likes l where l.post_id = p.id group by reaction) t),
  '{}'::jsonb)
where exists (select 1 from public.likes l where l.post_id = p.id);

-- Push quando a reação muda (a Edge Function só atualiza o aviso existente)
drop trigger if exists "likes_reaction_notify_push" on public.likes;
create trigger "likes_reaction_notify_push"
  after update of reaction on public.likes
  for each row
  when (new.reaction is distinct from old.reaction)
  execute function public.handle_push_notification_trigger();
