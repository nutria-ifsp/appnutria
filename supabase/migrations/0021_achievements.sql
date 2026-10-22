-- 0021_achievements.sql
--
-- Cole e rode isto no SQL Editor do Supabase.
--
-- As conquistas (badges) deixam de carregar uma receita: weekly_goal_results.recipe_id passa a ser
-- opcional (o app não grava mais). A badge vem do tipo da meta (coluna goal).

alter table public.weekly_goal_results alter column recipe_id drop not null;
