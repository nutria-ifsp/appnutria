-- ============================================================================
-- supabase/migrations/20260820000000_meal_analyses_owner_only.sql
--
-- Restringe a leitura da tabela meal_analyses ao DONO da análise.
--
-- Por quê: calorias e macros de uma pessoa são dados sensíveis (LGPD), e o
-- pedido original do projeto é que a análise seja vista só pelo próprio
-- usuário. A migration anterior (20260819000001) deixava QUALQUER usuário
-- logado ler a análise de qualquer post; esta migration corrige isso.
--
-- O que muda na prática:
--   - Antes: select liberado para todo usuário autenticado.
--   - Depois: select, insert, update e delete só nas linhas onde
--     user_id = auth.uid() (o usuário que fez a requisição).
--
-- É seguro rodar mais de uma vez: "drop policy if exists" não dá erro quando
-- a regra já foi removida.
-- ============================================================================

-- 1) Remove a regra antiga, que liberava leitura para todos os logados.
drop policy if exists "Qualquer usuário autenticado pode ler análises de refeição"
  on public.meal_analyses;

-- 2) Recria a regra do dono com um nome mais claro (a antiga é removida
--    para não ficar duplicada).
drop policy if exists "Usuários só inserem/alteram suas próprias análises"
  on public.meal_analyses;

create policy "Somente o dono lê e altera suas análises de refeição"
  on public.meal_analyses
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
