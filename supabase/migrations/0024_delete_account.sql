-- 0024_delete_account.sql
--
-- Cole e rode isto no SQL Editor do Supabase (depois de implantar as Edge Functions
-- delete-account e cleanup-post-images; veja supabase/README.md).
--
-- Exclusão de conta e limpeza de imagens:
--   * reports: a denúncia sobrevive à exclusão de quem denunciou (reporter_id e resolved_by passam a
--     ficar nulos em vez de apagar a denúncia ou travar a exclusão) e guarda o nome de quem denunciou
--     (reporter_username), como já guarda o do autor do post (post_author_username).
--   * prepare_account_deletion(): antes de apagar a conta, passa os grupos criados pela pessoa para outro
--     membro (ou apaga o grupo se ela era a única) e impede apagar a última pessoa admin do app.
--     Só a Edge Function (service role) consegue chamá-la.
--   * Imagens: ao apagar um post (pela pessoa, pela moderação ou pela exclusão da conta), um trigger
--     chama a Edge Function cleanup-post-images, que remove os arquivos do Storage.
--
-- O resto (perfil, posts, comentários, curtidas, follows, mensagens de grupo, notificações etc.) já
-- apaga em cascata quando o usuário é removido da autenticação.

-- ── Denúncias ─────────────────────────────────────────────────────────────
alter table public.reports add column if not exists reporter_username text;

update public.reports r
set reporter_username = p.username
from public.profiles p
where p.id = r.reporter_id and r.reporter_username is null;

-- Daqui para frente o nome vem do banco, sem depender do app
create or replace function public.set_report_reporter_username()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.reporter_id is not null and new.reporter_username is null then
    select username into new.reporter_username from public.profiles where id = new.reporter_id;
  end if;
  return new;
end;
$$;

drop trigger if exists reports_set_reporter_username on public.reports;
create trigger reports_set_reporter_username
  before insert on public.reports
  for each row execute function public.set_report_reporter_username();

alter table public.reports alter column reporter_id drop not null;

alter table public.reports drop constraint if exists reports_reporter_id_fkey;
alter table public.reports
  add constraint reports_reporter_id_fkey
  foreign key (reporter_id) references public.profiles(id) on delete set null;

alter table public.reports drop constraint if exists reports_resolved_by_fkey;
alter table public.reports
  add constraint reports_resolved_by_fkey
  foreign key (resolved_by) references public.profiles(id) on delete set null;

-- ── Antes de apagar a conta ───────────────────────────────────────────────
create or replace function public.prepare_account_deletion(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  g         record;
  v_new     uuid;
  v_admins  integer;
begin
  -- A última pessoa admin do app não pode sumir (a Central de Denúncias ficaria sem ninguém)
  if exists (select 1 from public.admins where user_id = p_user) then
    select count(*) into v_admins from public.admins;
    if v_admins <= 1 then
      raise exception 'last_admin';
    end if;
  end if;

  -- Grupos em que a pessoa é criadora ou admin
  for g in
    select id, created_by, admin_id from public.groups
    where created_by = p_user or admin_id = p_user
  loop
    -- Outro admin do grupo; se não houver, qualquer outro membro aprovado
    select user_id into v_new
    from public.group_members
    where group_id = g.id and status = 'approved' and user_id <> p_user
    order by (role = 'admin') desc, user_id
    limit 1;

    if v_new is null then
      -- Só ela estava no grupo: o grupo some junto (mensagens e pedidos em cascata)
      delete from public.groups where id = g.id;
    else
      update public.group_members set role = 'admin' where group_id = g.id and user_id = v_new;
      update public.groups
      set admin_id   = v_new,
          created_by = case when created_by = p_user then v_new else created_by end
      where id = g.id;
    end if;
  end loop;
end;
$$;

revoke all on function public.prepare_account_deletion(uuid) from public, anon, authenticated;

-- ── Imagens dos posts apagados ────────────────────────────────────────────
-- A Edge Function cleanup-post-images remove do Storage os arquivos que nenhum post usa mais.
create or replace function public.handle_post_images_cleanup()
returns trigger
language plpgsql
security definer
as $$
begin
  perform net.http_post(
    url := 'https://egoceniricvxorzeqihu.supabase.co/functions/v1/cleanup-post-images',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := jsonb_build_object('record', jsonb_build_object('id', OLD.id, 'image_url', OLD.image_url, 'image_urls', OLD.image_urls))
  );
  return OLD;
end;
$$;

drop trigger if exists "posts_cleanup_images" on public.posts;
create trigger "posts_cleanup_images"
  after delete on public.posts
  for each row execute function public.handle_post_images_cleanup();
