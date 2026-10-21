-- 0020_recipe_link.sql
--
-- Cole e rode isto no SQL Editor do Supabase.
--
-- Ligar uma refeição a uma receita (opcional): "Feito com a receita X de @autor".
--
--   * posts.recipe_post_id: a receita (um post do tipo 'recipe') com que a refeição foi feita. Só
--     refeições podem ter vínculo, e o alvo precisa ser uma receita (um trigger confere, porque um
--     CHECK não consulta outra linha).
--   * posts.recipe_removed: vira true quando a receita é apagada (a refeição continua existindo e
--     mostra "receita removida"; recipe_post_id volta a nulo por causa do ON DELETE SET NULL).
--   * notifications.type aceita 'recipe_made': o autor da receita é avisado quando alguém liga uma
--     refeição à receita dele (o aviso respeita a preferência "recipes" e vem da Edge Function).
--   * Gatilho de push também na edição do vínculo (ligar depois de publicar).
--
-- ORDEM: faça o deploy da Edge Function send-push-notification ANTES de rodar este arquivo.

alter table public.posts add column if not exists recipe_post_id bigint references public.posts(id) on delete set null;
alter table public.posts add column if not exists recipe_removed boolean not null default false;

-- Só refeições têm vínculo
alter table public.posts drop constraint if exists posts_recipe_link_check;
alter table public.posts
  add constraint posts_recipe_link_check
  check (recipe_post_id is null or post_type = 'meal');

-- O alvo precisa ser uma receita (e não o próprio post)
create or replace function public.check_recipe_link()
returns trigger
language plpgsql
as $$
begin
  if new.recipe_post_id is not null then
    if new.recipe_post_id = new.id then
      raise exception 'Uma refeição não pode ser ligada a ela mesma.';
    end if;
    if not exists (select 1 from public.posts p where p.id = new.recipe_post_id and p.post_type = 'recipe') then
      raise exception 'O post ligado precisa ser uma receita.';
    end if;
    new.recipe_removed := false;
  end if;
  return new;
end;
$$;

drop trigger if exists posts_check_recipe_link on public.posts;
create trigger posts_check_recipe_link
  before insert or update of recipe_post_id on public.posts
  for each row execute function public.check_recipe_link();

-- Receita apagada: as refeições feitas com ela ficam marcadas como "receita removida"
create or replace function public.mark_recipe_removed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.post_type = 'recipe' then
    update public.posts set recipe_removed = true where recipe_post_id = old.id;
  end if;
  return old;
end;
$$;

drop trigger if exists posts_mark_recipe_removed on public.posts;
create trigger posts_mark_recipe_removed
  before delete on public.posts
  for each row execute function public.mark_recipe_removed();

create index if not exists posts_recipe_post_idx on public.posts (recipe_post_id) where recipe_post_id is not null;

-- Notificação
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications
  add constraint notifications_type_check
  check (type in ('like', 'comment_like', 'comment', 'mention', 'follow', 'group_message', 'reply', 'goal_completed', 'reaction', 'recipe_made'));

-- Vínculo ligado depois de publicar (editando a refeição)
drop trigger if exists "posts_recipe_link_notify_push" on public.posts;
create trigger "posts_recipe_link_notify_push"
  after update of recipe_post_id on public.posts
  for each row
  when (new.recipe_post_id is not null and new.recipe_post_id is distinct from old.recipe_post_id)
  execute function public.handle_push_notification_trigger();
