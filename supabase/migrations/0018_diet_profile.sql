-- 0018_diet_profile.sql
--
-- Cole e rode isto no SQL Editor do Supabase.
--
-- Perfil alimentar: dietas e restrições da pessoa, alergias e as dietas que cada refeição atende.
--
--   * profiles.diets: dietas e restrições que a pessoa escolhe (aparecem como selos no perfil
--     público): vegana, vegetariana, sem_gluten, sem_lactose, baixo_sodio (hipertensão) e
--     baixo_acucar (diabetes).
--   * profile_health: ALERGIAS, em tabela própria e privada. A tabela profiles é legível por
--     todos os usuários; alergias são dado de saúde (dado pessoal sensível na LGPD) e por isso ficam
--     fora dela, com RLS que só deixa a própria pessoa ler, gravar e apagar.
--   * posts.diets: dietas que a refeição atende (declaração do autor; o app não garante).
--
-- Não há Edge Function nova.

-- Dietas válidas (sem repetir)
create or replace function public.is_valid_diets(list text[])
returns boolean
language sql
immutable
as $$
  select list is null
      or (
        list <@ array['vegana', 'vegetariana', 'sem_gluten', 'sem_lactose', 'baixo_sodio', 'baixo_acucar']::text[]
        and cardinality(list) = (select count(distinct d) from unnest(list) as d)
      );
$$;

-- Alergias: lista curta de textos curtos (a pessoa escreve livremente)
create or replace function public.is_valid_allergies(list text[])
returns boolean
language sql
immutable
as $$
  select list is not null
     and cardinality(list) <= 20
     and not exists (select 1 from unnest(list) as a where char_length(trim(a)) = 0 or char_length(a) > 40);
$$;

-- Dietas no perfil
alter table public.profiles add column if not exists diets text[] not null default '{}';
alter table public.profiles drop constraint if exists profiles_diets_check;
alter table public.profiles
  add constraint profiles_diets_check check (public.is_valid_diets(diets));

-- Dietas que o post atende (nulo = sem marcação, como os posts antigos)
alter table public.posts add column if not exists diets text[];
alter table public.posts drop constraint if exists posts_diets_check;
alter table public.posts
  add constraint posts_diets_check check (public.is_valid_diets(diets));
create index if not exists posts_diets_idx on public.posts using gin (diets);

-- Alergias: privadas
create table if not exists public.profile_health (
  user_id    uuid        primary key references auth.users(id) on delete cascade,
  allergies  text[]      not null default '{}',
  updated_at timestamptz not null default now(),
  constraint profile_health_allergies_check check (public.is_valid_allergies(allergies))
);

alter table public.profile_health enable row level security;

drop policy if exists "profile_health_select_own" on public.profile_health;
create policy "profile_health_select_own" on public.profile_health
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "profile_health_insert_own" on public.profile_health;
create policy "profile_health_insert_own" on public.profile_health
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "profile_health_update_own" on public.profile_health;
create policy "profile_health_update_own" on public.profile_health
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "profile_health_delete_own" on public.profile_health;
create policy "profile_health_delete_own" on public.profile_health
  for delete to authenticated using (auth.uid() = user_id);
