-- 0016_weekly_goal_results.sql
--
-- Cole e rode isto no SQL Editor do Supabase.
--
-- Estante de receitas: cada semana de meta concluída vira uma linha aqui e a receita daquela
-- semana fica guardada na estante (tela Metas). O app registra a conclusão quando a pessoa abre
-- a tela Metas com a meta da semana fechada. A receita é escolhida pelo app a partir da data da
-- semana; aqui só guardamos qual foi (recipe_id).
--
-- Cada pessoa só enxerga e grava as PRÓPRIAS linhas. Uma linha por semana (a segunda-feira dela).

create table if not exists public.weekly_goal_results (
  user_id      uuid        not null references auth.users(id) on delete cascade,
  week_start   date        not null,
  goal         text        not null,
  recipe_id    text        not null,
  completed_at timestamptz not null default now(),
  primary key (user_id, week_start),
  constraint weekly_goal_results_goal_check check (goal in ('variety', 'consistency', 'full_day', 'encourage'))
);

alter table public.weekly_goal_results enable row level security;

drop policy if exists "weekly_goal_results_select_own" on public.weekly_goal_results;
create policy "weekly_goal_results_select_own" on public.weekly_goal_results
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "weekly_goal_results_insert_own" on public.weekly_goal_results;
create policy "weekly_goal_results_insert_own" on public.weekly_goal_results
  for insert to authenticated with check (auth.uid() = user_id);
