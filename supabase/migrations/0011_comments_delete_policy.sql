-- 0011_comments_delete_policy.sql
--
-- Cole e rode isto no SQL Editor do Supabase.
--
-- Excluir comentário: cada usuário pode apagar os PRÓPRIOS comentários.
--
-- Por que existe: a RLS de public.comments foi criada à mão no painel e nunca entrou
-- numa migration. Na prática, o DELETE do autor era barrado em silêncio (0 linhas
-- apagadas, sem erro), e o app só tirava o comentário da tela — ele voltava ao
-- recarregar. O app agora confere quantas linhas foram apagadas e avisa se falhar.
--
-- Políticas do Postgres são somadas (OR): criar esta não tira nenhuma permissão que já
-- exista. Apagar um comentário raiz continua apagando as respostas dele (ON DELETE
-- CASCADE do parent_id), e as curtidas dos comentários (comment_likes) idem.
--
-- Só mexe na exclusão: leitura e inserção de comentários seguem como já estão.

alter table public.comments enable row level security;

drop policy if exists "comments_delete_own" on public.comments;
create policy "comments_delete_own" on public.comments
  for delete to authenticated
  using (auth.uid() = user_id);
