-- 0015_weekly_goal_type.sql
--
-- Cole e rode isto no SQL Editor do Supabase.
--
-- Tipos de meta semanal: cada pessoa escolhe qual meta quer acompanhar na semana e pode trocar
-- quando quiser (o progresso é calculado a partir dos posts e interações da semana, então trocar
-- no meio da semana não perde nada).
--
--   * variety     — variedade no prato: os 5 grupos alimentares (a meta que já existia, padrão)
--   * consistency — constância: postar em 5 dias diferentes
--   * full_day    — dia completo: café da manhã, almoço, lanche e jantar
--   * encourage   — incentivar: reagir, curtir ou comentar em 5 posts de outras pessoas
--
-- profiles.weekly_goal guarda a escolha. Quem já usava a meta de variedade continua nela.
--
-- ORDEM: faça o deploy da Edge Function send-push-notification ANTES de rodar este arquivo
-- (ela passa a avaliar a meta escolhida ao concluir a semana).

alter table public.profiles add column if not exists weekly_goal text not null default 'variety';

alter table public.profiles drop constraint if exists profiles_weekly_goal_check;
alter table public.profiles
  add constraint profiles_weekly_goal_check
  check (weekly_goal in ('variety', 'consistency', 'full_day', 'encourage'));
