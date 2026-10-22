-- 0026_cheers.sql
--
-- Cole e rode isto no SQL Editor do Supabase (depois de implantar a Edge Function
-- send-push-notification atualizada; veja supabase/README.md).
--
-- Torcida (incentivo rápido): uma pessoa manda uma mensagem curta de apoio para alguém que ela segue
-- ou que está num grupo em comum. Regras no banco (trigger check_cheer):
--   * não dá para torcer por si mesma;
--   * só por quem a pessoa segue ou por quem está num grupo em comum;
--   * no máximo 1 torcida por dia para a mesma pessoa e 10 por dia no total (dia no fuso de quem manda);
--   * quem desligou "Torcidas" nas notificações (notification_prefs.cheers = false) não recebe.
-- A notificação "@fulano mandou uma torcida pra você" é criada pela Edge Function send-push-notification.
--
-- Pessoas bloqueadas não poderão mandar torcida: o app ainda não tem bloqueio de usuários. Quando a issue
-- de bloqueio existir, a checagem entra em check_cheer (ponto marcado abaixo).

create table if not exists public.cheers (
  id           bigint generated always as identity primary key,
  sender_id    uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  message      text not null,
  created_at   timestamptz not null default now(),
  constraint cheers_message_check check (message in ('bora', 'voce_consegue', 'estou_com_voce', 'um_dia_de_cada_vez', 'orgulho')),
  constraint cheers_not_self_check check (sender_id <> recipient_id)
);

create index if not exists cheers_recipient_idx on public.cheers (recipient_id, created_at desc);
create index if not exists cheers_sender_idx on public.cheers (sender_id, created_at desc);

alter table public.cheers enable row level security;

-- Quem mandou e quem recebeu enxergam a torcida; só dá para mandar em nome próprio
drop policy if exists "cheers_select_own" on public.cheers;
create policy "cheers_select_own" on public.cheers
  for select to authenticated using (auth.uid() = sender_id or auth.uid() = recipient_id);

drop policy if exists "cheers_insert_own" on public.cheers;
create policy "cheers_insert_own" on public.cheers
  for insert to authenticated with check (auth.uid() = sender_id);

-- ── Regras da torcida ─────────────────────────────────────────────────────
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

  -- PONTO DE ENTRADA DO BLOQUEIO DE USUÁRIOS (issue de bloqueio): se new.recipient_id bloqueou
  -- new.sender_id (ou o contrário), fazer: raise exception 'cheer_blocked';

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

drop trigger if exists cheers_check on public.cheers;
create trigger cheers_check
  before insert on public.cheers
  for each row execute function public.check_cheer();

-- ── Notificação ───────────────────────────────────────────────────────────
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications
  add constraint notifications_type_check
  check (type in ('like', 'comment_like', 'comment', 'mention', 'follow', 'group_message', 'reply', 'goal_completed', 'reaction', 'recipe_made', 'streak_milestone', 'cheer'));

drop trigger if exists "cheers_notify_push" on public.cheers;
create trigger "cheers_notify_push"
  after insert on public.cheers
  for each row execute function public.handle_push_notification_trigger();
