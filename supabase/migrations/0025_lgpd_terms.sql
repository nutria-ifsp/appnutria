-- 0025_lgpd_terms.sql
--
-- Cole e rode isto no SQL Editor do Supabase (depois de implantar a Edge Function export-my-data;
-- veja supabase/README.md).
--
-- LGPD:
--   * profiles.terms_version / terms_accepted_at: versão e data do aceite dos Termos de Uso e da
--     Política de Privacidade. Quem já tem conta fica com terms_version nulo e é pedido para aceitar na
--     próxima abertura do app (e sempre que a versão em src/utils/terms.js mudar).
--   * accept_terms(versão): grava o aceite com a hora do servidor (o app não escolhe a data).

alter table public.profiles
  add column if not exists terms_version text,
  add column if not exists terms_accepted_at timestamptz;

create or replace function public.accept_terms(p_version text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  update public.profiles
  set terms_version = p_version,
      terms_accepted_at = now()
  where id = auth.uid();
end;
$$;

revoke all on function public.accept_terms(text) from public, anon;
grant execute on function public.accept_terms(text) to authenticated;
