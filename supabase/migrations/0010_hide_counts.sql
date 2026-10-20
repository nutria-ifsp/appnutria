-- 0010_hide_counts.sql
--
-- Cole e rode isto no SQL Editor do Supabase.
--
-- Ocultar contagens (curtidas, comentários e seguidores):
--   * profiles.hide_counts     — "Ocultar contagens": esconde os números para MIM, em
--                                 todo o app.
--   * profiles.hide_my_counts  — "Ocultar minhas contagens": esconde para os OUTROS os
--                                 números dos meus posts (curtidas e comentários) e do
--                                 meu perfil (seguidores e seguindo).
--
-- É uma preferência de exibição, aplicada pelo app: o banco continua guardando e
-- calculando as contagens (curtir, seguir e as notificações funcionam normalmente).
-- Quem curtiu e quem comentou continua visível — só o número some.

alter table public.profiles
  add column if not exists hide_counts    boolean not null default false,
  add column if not exists hide_my_counts boolean not null default false;
