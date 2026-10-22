-- 0022_achievement_posts.sql
--
-- Cole e rode isto no SQL Editor do Supabase.
--
-- Postar uma conquista (badge) no feed:
--   * posts.post_type ganha o valor 'achievement'; posts.achievement (jsonb) guarda
--     { goal, week_start } da badge. A foto do post é a imagem do cartão da badge.
--   * Só dá para postar uma conquista que a pessoa realmente tem (linha em weekly_goal_results).
--   * No máximo um post por conquista (semana) e por pessoa.
--   * Post de conquista NÃO conta para a ofensiva (apply_streak_on_post_insert ignora) nem para as
--     metas semanais (o app e a Edge Function já contam só post_type = 'meal').

alter table public.posts add column if not exists achievement jsonb;

alter table public.posts drop constraint if exists posts_type_check;
alter table public.posts
  add constraint posts_type_check
  check (
    (post_type = 'meal'   and recipe is null and achievement is null)
    or
    (post_type = 'recipe' and public.is_valid_recipe(recipe) and achievement is null)
    or
    (post_type = 'achievement'
      and recipe is null
      and achievement is not null
      and achievement->>'goal' in ('variety', 'consistency', 'full_day', 'encourage')
      and achievement->>'week_start' ~ '^\d{4}-\d{2}-\d{2}$')
  );

-- Um post por conquista
create unique index if not exists posts_achievement_unique_idx
  on public.posts (user_id, (achievement->>'week_start'))
  where post_type = 'achievement';

-- A conquista precisa existir para quem posta
create or replace function public.check_achievement_post()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.post_type = 'achievement' then
    if not exists (
      select 1 from public.weekly_goal_results r
      where r.user_id = new.user_id
        and r.week_start = (new.achievement->>'week_start')::date
        and r.goal = new.achievement->>'goal'
    ) then
      raise exception 'Você só pode postar uma conquista que já ganhou.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists posts_check_achievement on public.posts;
create trigger posts_check_achievement
  before insert or update of post_type, achievement on public.posts
  for each row execute function public.check_achievement_post();

-- Ofensiva: post de conquista não conta
create or replace function public.apply_streak_on_post_insert()
returns trigger
language plpgsql
as $function$
declare
  v_streak integer;
  v_last_update date;
  v_today date := current_date;
begin
  if new.post_type = 'achievement' then
    return new;
  end if;

  select p.streak, p.last_streak_update
    into v_streak, v_last_update
  from public.profiles p
  where p.id = new.user_id
  for update;

  if not found then
    return new;
  end if;

  update public.profiles
  set
    streak = case
      when v_last_update is null then 1
      when v_last_update = v_today then greatest(coalesce(v_streak, 1), 1)
      when v_last_update = v_today - 1 then greatest(coalesce(v_streak, 0) + 1, 1)
      else 1
    end,
    last_streak_update = v_today,
    streak_reset_pending = false
  where id = new.user_id;

  return new;
end;
$function$;
