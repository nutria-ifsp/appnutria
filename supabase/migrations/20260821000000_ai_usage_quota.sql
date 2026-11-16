-- ============================================================================
-- supabase/migrations/20260821000000_ai_usage_quota.sql
--
-- Limite diário de uso dos recursos de IA, por usuário e por função.
-- Serve para controlar o custo: cada chamada ao Gemini (ou ao banco de imagens)
-- gasta cota, e as Edge Functions recusam novas chamadas quando o limite do dia
-- é atingido.
--
-- Como funciona:
--   1. A tabela ai_usage guarda quantas chamadas cada pessoa já fez, por dia e
--      por função (ex.: 'analyze-meal').
--   2. A função consume_ai_quota() é chamada pela Edge Function ANTES de usar a
--      IA. Ela soma 1 ao contador se ainda houver cota, e responde se pode ou não.
--   3. O "dia" respeita o fuso da pessoa (profiles.timezone): a cota zera na
--      meia-noite DELA, não na do servidor.
--
-- Segurança:
--   - A função usa auth.uid() (o usuário que fez a requisição) — quem chama NÃO
--     consegue gastar ou limpar a cota de outra pessoa.
--   - A tabela só deixa o dono LER o próprio uso. Ninguém escreve nela direto:
--     só a função (security definer) altera o contador.
--
-- ATENÇÃO À ORDEM: aplique esta migration ANTES de publicar as Edge Functions
-- atualizadas, senão elas respondem erro por não encontrarem consume_ai_quota().
-- ============================================================================

create table if not exists public.ai_usage (
  user_id       uuid    not null references auth.users(id) on delete cascade,
  day           date    not null,
  function_name text    not null,
  count         integer not null default 0,
  primary key (user_id, day, function_name)
);

alter table public.ai_usage enable row level security;

-- Cada pessoa pode ler o próprio uso (útil para mostrar "restam X análises hoje").
-- Não há policy de insert/update/delete: só a função abaixo altera a tabela.
drop policy if exists "Dono lê seu próprio uso de IA" on public.ai_usage;
create policy "Dono lê seu próprio uso de IA"
  on public.ai_usage
  for select
  using (auth.uid() = user_id);

-- Tenta consumir 1 chamada da cota do dia.
-- Parâmetros: p_function = nome da função ('analyze-meal'...), p_limit = máximo por dia.
-- Retorna uma linha: allowed (pôde?), used (quanto já usou hoje), remaining (quanto resta).
create or replace function public.consume_ai_quota(p_function text, p_limit integer)
returns table (allowed boolean, used integer, remaining integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid   uuid := auth.uid();
  v_tz    text;
  v_day   date;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'Usuário não autenticado';
  end if;

  -- Fuso da pessoa (padrão: horário de Brasília)
  select p.timezone into v_tz from public.profiles p where p.id = v_uid;
  v_tz  := coalesce(v_tz, 'America/Sao_Paulo');
  v_day := (now() at time zone v_tz)::date;

  -- Garante que existe a linha de hoje (começa em 0)
  insert into public.ai_usage (user_id, day, function_name, count)
  values (v_uid, v_day, p_function, 0)
  on conflict (user_id, day, function_name) do nothing;

  -- Soma 1 SOMENTE se ainda está abaixo do limite. Por ser um único UPDATE,
  -- duas chamadas simultâneas não conseguem furar o limite.
  update public.ai_usage u
     set count = u.count + 1
   where u.user_id = v_uid
     and u.day = v_day
     and u.function_name = p_function
     and u.count < p_limit
  returning u.count into v_count;

  if v_count is null then
    -- Limite atingido: devolve quanto já foi usado, sem somar.
    select u.count into v_count
      from public.ai_usage u
     where u.user_id = v_uid and u.day = v_day and u.function_name = p_function;
    return query select false, coalesce(v_count, 0), 0;
  else
    return query select true, v_count, p_limit - v_count;
  end if;
end;
$$;

-- Só usuários logados podem chamar a função.
revoke all on function public.consume_ai_quota(text, integer) from public;
grant execute on function public.consume_ai_quota(text, integer) to authenticated;
