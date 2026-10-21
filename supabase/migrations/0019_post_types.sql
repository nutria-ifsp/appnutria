-- 0019_post_types.sql
--
-- Cole e rode isto no SQL Editor do Supabase.
--
-- Tipos de post: "meal" (refeição, o que já existia) e "recipe" (receita).
--
--   * posts.post_type: 'meal' (padrão, então todos os posts atuais continuam refeições) ou 'recipe'.
--   * posts.recipe: dados da receita em jsonb — { title, time_minutes?, servings?,
--     ingredients: [texto...], steps: [texto...] }. Refeição não tem receita (nulo); receita
--     precisa ter título, ao menos 1 ingrediente e ao menos 1 passo. A validação fica numa função
--     porque um CHECK do Postgres não aceita subconsulta diretamente.
--   * Índice por tipo e data, para o feed e a busca filtrarem por tipo depois.
--
-- Meta semanal, tipo de refeição e grupos alimentares valem só para refeições (o app e a Edge
-- Function ignoram receitas nessas contas). Não há Edge Function nova, mas faça também o deploy
-- da send-push-notification atualizada (ela passa a ignorar receitas na meta semanal).

create or replace function public.is_valid_recipe(r jsonb)
returns boolean
language plpgsql
immutable
as $$
begin
  if r is null or jsonb_typeof(r) <> 'object' then return false; end if;

  if coalesce(jsonb_typeof(r->'title'), '') <> 'string'
     or char_length(btrim(r->>'title')) not between 1 and 80 then return false; end if;

  if coalesce(jsonb_typeof(r->'ingredients'), '') <> 'array'
     or jsonb_array_length(r->'ingredients') not between 1 and 30 then return false; end if;
  if exists (
    select 1 from jsonb_array_elements(r->'ingredients') e
    where jsonb_typeof(e) <> 'string' or char_length(e #>> '{}') not between 1 and 120
  ) then return false; end if;

  if coalesce(jsonb_typeof(r->'steps'), '') <> 'array'
     or jsonb_array_length(r->'steps') not between 1 and 20 then return false; end if;
  if exists (
    select 1 from jsonb_array_elements(r->'steps') e
    where jsonb_typeof(e) <> 'string' or char_length(e #>> '{}') not between 1 and 500
  ) then return false; end if;

  -- tempo e porções são opcionais
  if r ? 'time_minutes' and jsonb_typeof(r->'time_minutes') <> 'null' then
    if jsonb_typeof(r->'time_minutes') <> 'number' or (r->>'time_minutes')::numeric not between 1 and 1440 then return false; end if;
  end if;
  if r ? 'servings' and jsonb_typeof(r->'servings') <> 'null' then
    if jsonb_typeof(r->'servings') <> 'number' or (r->>'servings')::numeric not between 1 and 100 then return false; end if;
  end if;

  return true;
end;
$$;

alter table public.posts add column if not exists post_type text not null default 'meal';
alter table public.posts add column if not exists recipe jsonb;

alter table public.posts drop constraint if exists posts_type_check;
alter table public.posts
  add constraint posts_type_check
  check (
    (post_type = 'meal'   and recipe is null)
    or
    (post_type = 'recipe' and public.is_valid_recipe(recipe))
  );

create index if not exists posts_type_created_idx on public.posts (post_type, created_at desc);
