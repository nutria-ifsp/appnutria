-- 0009_saved_posts.sql
--
-- Cole e rode isto no SQL Editor do Supabase.
--
-- Posts salvos (privados):
--   * saved_posts: uma linha por (usuário, post); a chave composta impede salvar
--     duas vezes. Apagar o post apaga os salvos dele (ON DELETE CASCADE), então a
--     área "Salvos" nunca mostra post excluído.
--   * RLS: cada usuário lê, cria e apaga SÓ os próprios salvos. Ninguém vê o que os
--     outros salvaram, e não há contador público nem notificação.

create table if not exists public.saved_posts (
  user_id    uuid        not null references auth.users(id)   on delete cascade,
  post_id    bigint      not null references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

-- Área "Salvos": do mais recente para o mais antigo, com paginação
create index if not exists saved_posts_user_created_idx
  on public.saved_posts (user_id, created_at desc);

alter table public.saved_posts enable row level security;

drop policy if exists "saved_posts_select_own" on public.saved_posts;
create policy "saved_posts_select_own" on public.saved_posts
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "saved_posts_insert_own" on public.saved_posts;
create policy "saved_posts_insert_own" on public.saved_posts
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "saved_posts_delete_own" on public.saved_posts;
create policy "saved_posts_delete_own" on public.saved_posts
  for delete to authenticated using (auth.uid() = user_id);
