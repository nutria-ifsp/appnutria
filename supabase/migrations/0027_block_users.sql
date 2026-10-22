-- 0027_block_users.sql
--
-- Cole e rode isto no SQL Editor do Supabase (depois de implantar a Edge Function
-- send-push-notification atualizada; veja supabase/README.md).
--
-- Bloquear usuários:
--   * blocks: quem bloqueou quem (cada pessoa só enxerga os bloqueios que fez).
--   * block_user(): bloqueia e já desfaz o follow nos dois sentidos. O bloqueio é silencioso: nenhuma
--     notificação, e quem foi bloqueado não consegue ver que existe um bloqueio.
--   * Políticas RESTRITIVAS de leitura (valem em cima das que já existem, nos dois sentidos): posts,
--     perfis, comentários, curtidas, reações, notificações, mensagens e membros de grupo de quem tem
--     bloqueio com a pessoa somem do feed, da busca, dos rankings e dos perfis. Pessoas admin continuam
--     vendo tudo (a moderação precisa).
--   * Triggers: quem foi bloqueado não consegue comentar, curtir, reagir nem seguir, e a torcida também
--     é recusada.
--   * get_blocked_users(): lista de bloqueados para a tela "Usuários bloqueados" (o perfil de quem foi
--     bloqueado fica oculto pelas políticas, então a lista vem por esta função).
--
-- ATENÇÃO — RLS de posts e profiles: estas duas tabelas estavam com o RLS DESLIGADO (qualquer pessoa com
-- a chave pública do app podia ler e, em tese, alterar ou apagar posts e perfis de qualquer conta). Esta
-- migration LIGA o RLS nelas, com políticas que mantêm o comportamento atual do app:
--   * posts: quem está logado lê todos; cada pessoa cria, edita e apaga só os próprios (as políticas de
--     apagar, inclusive a de admin, já existiam) — e as funções do banco que mexem em posts de outras
--     pessoas (curtidas, reações) rodam como dono;
--   * profiles: quem está logado lê todos; cada pessoa edita só o próprio (política que já existia). As
--     colunas que só o servidor decide (ofensiva, congelamentos, aceite dos termos) ficam protegidas contra
--     edição direta pelo app.
-- As políticas restritivas do bloqueio só funcionam com o RLS ligado: por isso ele é ligado primeiro.
--
-- Para desfazer só o RLS (se algo no app quebrar), rode:
--   alter table public.posts disable row level security;
--   alter table public.profiles disable row level security;

-- ── RLS de posts e profiles ───────────────────────────────────────────────
-- Funções do banco que o app chama (ou que rodam em cadastro) e mexem em linhas de outras pessoas
-- precisam rodar como dono, senão o RLS as bloquearia
do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as fn
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('increment_likes', 'decrement_likes', 'handle_new_user')
  loop
    execute format('alter function %s security definer set search_path = public', r.fn);
  end loop;
end $$;

alter table public.posts enable row level security;

drop policy if exists "posts_select_authenticated" on public.posts;
create policy "posts_select_authenticated" on public.posts
  for select to authenticated using (true);

drop policy if exists "posts_insert_own" on public.posts;
create policy "posts_insert_own" on public.posts
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "posts_update_own" on public.posts;
create policy "posts_update_own" on public.posts
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_authenticated" on public.profiles;
create policy "profiles_select_authenticated" on public.profiles
  for select to authenticated using (true);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check (auth.uid() = id);

-- Colunas que só o servidor decide: pedidos vindos do app (papéis authenticated/anon) não as alteram;
-- funções do banco (que rodam como dono) continuam alterando
create or replace function public.protect_profile_server_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.streak := old.streak;
    new.last_streak_update := old.last_streak_update;
    new.longest_streak := old.longest_streak;
    new.streak_freezes := old.streak_freezes;
    new.freezes_week := old.freezes_week;
    new.terms_version := old.terms_version;
    new.terms_accepted_at := old.terms_accepted_at;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_server_columns on public.profiles;
create trigger profiles_protect_server_columns
  before update on public.profiles
  for each row execute function public.protect_profile_server_columns();

-- Confere que as tabelas das políticas restritivas do bloqueio estão com RLS ligado
do $$
declare
  v_missing text;
begin
  select string_agg(c.relname, ', ') into v_missing
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relname in ('posts', 'profiles', 'comments', 'likes', 'post_reactions', 'notifications', 'group_messages', 'group_members')
    and not c.relrowsecurity;
  if v_missing is not null then
    raise exception 'RLS desligado em: %. Ligue o RLS (e confira as políticas) antes de rodar esta migration.', v_missing;
  end if;
end $$;

-- ── Bloqueios ─────────────────────────────────────────────────────────────
create table if not exists public.blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint blocks_not_self_check check (blocker_id <> blocked_id)
);

create index if not exists blocks_blocked_idx on public.blocks (blocked_id);

alter table public.blocks enable row level security;

drop policy if exists "blocks_select_own" on public.blocks;
create policy "blocks_select_own" on public.blocks
  for select to authenticated using (auth.uid() = blocker_id);

drop policy if exists "blocks_delete_own" on public.blocks;
create policy "blocks_delete_own" on public.blocks
  for delete to authenticated using (auth.uid() = blocker_id);
-- Inserir só pela função block_user (que também desfaz os follows)

-- ── Ajudantes ─────────────────────────────────────────────────────────────
-- Existe bloqueio entre as duas pessoas, em qualquer sentido?
create or replace function public.blocked_between(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;

create or replace function public.is_app_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ── Bloquear ──────────────────────────────────────────────────────────────
create or replace function public.block_user(p_target uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if p_target is null or p_target = auth.uid() then
    raise exception 'cannot_block_self';
  end if;

  insert into public.blocks (blocker_id, blocked_id) values (auth.uid(), p_target)
  on conflict do nothing;

  -- Deixa de seguir e deixa de ser seguida, nos dois sentidos
  delete from public.follows
  where (follower_id = auth.uid() and following_id = p_target)
     or (follower_id = p_target and following_id = auth.uid());
end;
$$;

revoke all on function public.block_user(uuid) from public, anon;
grant execute on function public.block_user(uuid) to authenticated;

-- Lista de bloqueados (o perfil deles fica oculto pelas políticas, por isso vem por aqui)
create or replace function public.get_blocked_users()
returns table (id uuid, username text, full_name text, avatar_url text, blocked_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.username, p.full_name, p.avatar_url, b.created_at
  from public.blocks b
  join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = auth.uid()
  order by b.created_at desc;
$$;

revoke all on function public.get_blocked_users() from public, anon;
grant execute on function public.get_blocked_users() to authenticated;

-- ── Leitura: some o conteúdo de quem tem bloqueio com a pessoa ────────────
drop policy if exists "blocks_hide_posts" on public.posts;
create policy "blocks_hide_posts" on public.posts
  as restrictive for select to authenticated
  using ((select public.is_app_admin()) or not public.blocked_between((select auth.uid()), user_id));

drop policy if exists "blocks_hide_profiles" on public.profiles;
create policy "blocks_hide_profiles" on public.profiles
  as restrictive for select to authenticated
  using ((select public.is_app_admin()) or not public.blocked_between((select auth.uid()), id));

drop policy if exists "blocks_hide_comments" on public.comments;
create policy "blocks_hide_comments" on public.comments
  as restrictive for select to authenticated
  using ((select public.is_app_admin()) or not public.blocked_between((select auth.uid()), user_id));

drop policy if exists "blocks_hide_likes" on public.likes;
create policy "blocks_hide_likes" on public.likes
  as restrictive for select to authenticated
  using ((select public.is_app_admin()) or not public.blocked_between((select auth.uid()), user_id));

drop policy if exists "blocks_hide_post_reactions" on public.post_reactions;
create policy "blocks_hide_post_reactions" on public.post_reactions
  as restrictive for select to authenticated
  using ((select public.is_app_admin()) or not public.blocked_between((select auth.uid()), user_id));

drop policy if exists "blocks_hide_notifications" on public.notifications;
create policy "blocks_hide_notifications" on public.notifications
  as restrictive for select to authenticated
  using ((select public.is_app_admin()) or not public.blocked_between((select auth.uid()), actor_id));

drop policy if exists "blocks_hide_group_messages" on public.group_messages;
create policy "blocks_hide_group_messages" on public.group_messages
  as restrictive for select to authenticated
  using ((select public.is_app_admin()) or not public.blocked_between((select auth.uid()), user_id));

drop policy if exists "blocks_hide_group_members" on public.group_members;
create policy "blocks_hide_group_members" on public.group_members
  as restrictive for select to authenticated
  using ((select public.is_app_admin()) or not public.blocked_between((select auth.uid()), user_id));

-- ── Escrita: quem foi bloqueado não interage ──────────────────────────────
-- Comentar, curtir e reagir em post de quem tem bloqueio com a pessoa
create or replace function public.check_block_on_post_interaction()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_author uuid;
begin
  select user_id into v_author from public.posts where id = new.post_id;
  if v_author is not null and public.blocked_between(new.user_id, v_author) then
    raise exception 'blocked';
  end if;
  return new;
end;
$$;

drop trigger if exists comments_check_block on public.comments;
create trigger comments_check_block
  before insert on public.comments
  for each row execute function public.check_block_on_post_interaction();

drop trigger if exists likes_check_block on public.likes;
create trigger likes_check_block
  before insert on public.likes
  for each row execute function public.check_block_on_post_interaction();

drop trigger if exists post_reactions_check_block on public.post_reactions;
create trigger post_reactions_check_block
  before insert on public.post_reactions
  for each row execute function public.check_block_on_post_interaction();

-- Curtir comentário de quem tem bloqueio com a pessoa
create or replace function public.check_block_on_comment_like()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_author uuid;
begin
  select user_id into v_author from public.comments where id = new.comment_id;
  if v_author is not null and public.blocked_between(new.user_id, v_author) then
    raise exception 'blocked';
  end if;
  return new;
end;
$$;

drop trigger if exists comment_likes_check_block on public.comment_likes;
create trigger comment_likes_check_block
  before insert on public.comment_likes
  for each row execute function public.check_block_on_comment_like();

-- Seguir
create or replace function public.check_block_on_follow()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.blocked_between(new.follower_id, new.following_id) then
    raise exception 'blocked';
  end if;
  return new;
end;
$$;

drop trigger if exists follows_check_block on public.follows;
create trigger follows_check_block
  before insert on public.follows
  for each row execute function public.check_block_on_follow();

-- ── Torcida (migration 0026): pessoas bloqueadas não conseguem torcer ─────
create or replace function public.check_cheer()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tz      text;
  v_today   date;
  v_same    integer;
  v_total   integer;
  v_pref    text;
begin
  -- Bloqueio em qualquer sentido (silencioso: o app mostra uma mensagem genérica)
  if public.blocked_between(new.sender_id, new.recipient_id) then
    raise exception 'cheer_blocked';
  end if;

  -- Segue a pessoa ou divide um grupo com ela
  if not exists (
    select 1 from public.follows where follower_id = new.sender_id and following_id = new.recipient_id
  ) and not exists (
    select 1
    from public.group_members a
    join public.group_members b on b.group_id = a.group_id
    where a.user_id = new.sender_id and a.status = 'approved'
      and b.user_id = new.recipient_id and b.status = 'approved'
  ) then
    raise exception 'cheer_not_allowed';
  end if;

  -- A pessoa desligou o recebimento de torcidas
  select notification_prefs ->> 'cheers' into v_pref from public.profiles where id = new.recipient_id;
  if v_pref = 'false' then
    raise exception 'cheer_off';
  end if;

  -- Limite diário, no dia de quem manda
  select coalesce(timezone, 'UTC') into v_tz from public.profiles where id = new.sender_id;
  v_today := public.user_today(new.sender_id);

  select count(*) into v_same
  from public.cheers
  where sender_id = new.sender_id and recipient_id = new.recipient_id
    and (created_at at time zone v_tz)::date = v_today;
  if v_same >= 1 then
    raise exception 'cheer_limit_recipient';
  end if;

  select count(*) into v_total
  from public.cheers
  where sender_id = new.sender_id and (created_at at time zone v_tz)::date = v_today;
  if v_total >= 10 then
    raise exception 'cheer_limit_total';
  end if;

  return new;
end;
$$;
