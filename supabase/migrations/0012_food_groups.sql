-- 0012_food_groups.sql
--
-- Cole e rode isto no SQL Editor do Supabase.
--
-- Prato equilibrado: grupos alimentares que a pessoa marca ao postar.
--   * posts.food_groups: lista dos grupos presentes no prato, ou nulo (posts antigos e
--     posts sem marcação continuam funcionando).
--   * Valores aceitos: vegetais, frutas, proteina, carboidrato, gordura_boa,
--     ultraprocessado, sem repetir. A validação fica numa função porque um CHECK do
--     Postgres não aceita subconsulta diretamente.
--
-- A meta da semana ("variedade no prato") é calculada pelo app a partir dos posts do
-- próprio usuário; não há tabela de progresso.

create or replace function public.is_valid_food_groups(groups text[])
returns boolean
language sql
immutable
as $$
  select groups is null
      or (
        groups <@ array['vegetais', 'frutas', 'proteina', 'carboidrato', 'gordura_boa', 'ultraprocessado']::text[]
        and cardinality(groups) = (select count(distinct g) from unnest(groups) as g)
      );
$$;

alter table public.posts add column if not exists food_groups text[];

-- Recria o check sempre: se a coluna já existisse (criada à mão), o "add column if not
-- exists" não traria o check novo.
alter table public.posts drop constraint if exists posts_food_groups_check;
alter table public.posts
  add constraint posts_food_groups_check
  check (public.is_valid_food_groups(food_groups));
