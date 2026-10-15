-- 0003_post_image_urls.sql
--
-- Cole e rode no SQL Editor do Supabase ANTES de usar a versão do app com
-- carrossel de fotos (o feed passa a selecionar esta coluna).
--
-- posts.image_url continua existindo como foto de capa (grids de perfil,
-- Central de Denúncias, posts antigos). posts.image_urls guarda todas as
-- fotos em ordem — fica nulo em posts de uma foto só, o app trata isso.
--
-- Não precisa de RLS nova: a coluna herda as policies da tabela posts.

alter table public.posts
  add column if not exists image_urls text[];
