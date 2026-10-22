-- 0007_meal_types_hashtags.sql
--
-- Cole e rode isto no SQL Editor do Supabase.
--
-- Tipos de refeição e hashtags:
--   * posts.meal_type: café da manhã, almoço, lanche, jantar ou outro (opcional;
--     posts antigos ficam nulos e continuam funcionando).
--   * post_hashtags: uma linha por (post, hashtag), mantida AUTOMATICAMENTE por uma
--     trigger a partir da legenda — inserir ou editar a legenda reescreve as tags
--     do post. Só a legenda conta (hashtags em comentários são tocáveis no app,
--     mas não entram no índice).
--   * search_hashtags(prefix, max_results): sugestões/busca de hashtags com a
--     contagem de posts, para o autocomplete ao digitar "#" e a aba Hashtags.
--   * RLS: a leitura de post_hashtags segue a visibilidade do próprio post — se um
--     dia posts puderem ser privados, as hashtags deles somem junto, sem mudar nada.
--
-- Regra da hashtag (igual à do app, src/utils/mentions.js): "#" + 1 a 30 caracteres
-- entre letras (com acentos latinos), dígitos e "_"; não vale se vier colada em
-- outra palavra (ex.: "abc#tag") nem se for só número/underscore (ex.: "#1").

-- ── Tipo de refeição ───────────────────────────────────────────────────────
alter table public.posts add column if not exists meal_type text;

-- Recria o check sempre: se a coluna já existia (criada à mão no painel, com outra
-- lista de valores), o "add column if not exists" acima não traria o check novo.
alter table public.posts drop constraint if exists posts_meal_type_check;
alter table public.posts
  add constraint posts_meal_type_check
  check (meal_type in ('cafe_da_manha', 'almoco', 'lanche', 'jantar', 'outro'));

create index if not exists posts_meal_type_created_idx
  on public.posts (meal_type, created_at desc) where meal_type is not null;

-- ── Hashtags ───────────────────────────────────────────────────────────────
create table if not exists public.post_hashtags (
  post_id bigint not null references public.posts(id) on delete cascade,
  tag     text   not null,
  primary key (post_id, tag)
);

create index if not exists post_hashtags_tag_idx on public.post_hashtags (tag, post_id desc);

alter table public.post_hashtags enable row level security;

drop policy if exists "post_hashtags_select" on public.post_hashtags;
create policy "post_hashtags_select" on public.post_hashtags
  for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_hashtags.post_id));

-- Extrai as hashtags da legenda e regrava as linhas do post
create or replace function public.sync_post_hashtags()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.caption is not distinct from old.caption then
    return new;
  end if;

  delete from public.post_hashtags where post_id = new.id;

  if new.caption is not null then
    insert into public.post_hashtags (post_id, tag)
    select distinct new.id, lower(g[1])
    from regexp_matches(
      new.caption,
      '(?:^|[^A-Za-zÀ-ÖØ-öø-ÿ0-9_#])#([A-Za-zÀ-ÖØ-öø-ÿ0-9_]{1,30})',
      'g'
    ) as m(g)
    where g[1] !~ '^[0-9_]+$';
  end if;

  return new;
end;
$$;

drop trigger if exists "posts_sync_hashtags" on public.posts;
create trigger "posts_sync_hashtags"
  after insert or update of caption on public.posts
  for each row execute function public.sync_post_hashtags();

-- Posts que já existem: monta as hashtags das legendas atuais
insert into public.post_hashtags (post_id, tag)
select distinct p.id, lower(g[1])
from public.posts p,
     lateral regexp_matches(
       p.caption,
       '(?:^|[^A-Za-zÀ-ÖØ-öø-ÿ0-9_#])#([A-Za-zÀ-ÖØ-öø-ÿ0-9_]{1,30})',
       'g'
     ) as m(g)
where p.caption is not null and g[1] !~ '^[0-9_]+$'
on conflict do nothing;

-- ── Busca / autocomplete de hashtags ────────────────────────────────────────
-- Hashtags que começam com o prefixo, da mais usada para a menos usada.
-- Roda com as permissões de quem chama (respeita a RLS do post_hashtags).
create or replace function public.search_hashtags(prefix text default '', max_results integer default 5)
returns table (tag text, post_count bigint)
language sql
stable
security invoker
set search_path = public
as $$
  select h.tag, count(*) as post_count
  from public.post_hashtags h
  where h.tag like (
    replace(replace(replace(lower(coalesce(prefix, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%'
  )
  group by h.tag
  order by post_count desc, h.tag
  limit least(greatest(max_results, 1), 50);
$$;

grant execute on function public.search_hashtags(text, integer) to authenticated;
