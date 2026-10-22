-- 0023_streak_plus.sql
--
-- Cole e rode isto no SQL Editor do Supabase (depois de implantar a Edge Function
-- send-push-notification atualizada; veja supabase/README.md).
--
-- Ofensiva mais rica:
--   * Fuso do usuário: profiles.timezone (o app envia o fuso do celular). O "hoje" da ofensiva passa a
--     ser o dia no fuso da pessoa, não mais o dia em UTC.
--   * streak_days: um registro por dia com refeição postada ('post') ou dia salvo por congelamento
--     ('freeze'). Alimenta o calendário do perfil. É preenchida com os posts já existentes.
--   * Recorde: profiles.longest_streak. A ofensiva atual de quem já tem é mantida.
--   * Congelamento: 1 por semana (guarda até 2). Se falta exatamente 1 dia, é usado sozinho e o app avisa
--     (profiles.streak_freeze_pending). Faltando 2 dias ou mais, a sequência se perde.
--   * Marcos de 3, 7, 30 e 100 dias: streak_milestones (com popup no app e notificação).
--
-- A lógica fica em settle_streak(), usada tanto ao postar quanto na validação ao abrir o app
-- (get_corrected_streak). Posts do tipo 'achievement' continuam sem contar.

-- ── Colunas novas no perfil ───────────────────────────────────────────────
alter table public.profiles
  add column if not exists timezone text not null default 'America/Sao_Paulo',
  add column if not exists longest_streak integer not null default 0,
  add column if not exists streak_freezes integer not null default 1,
  add column if not exists freezes_week date,
  add column if not exists streak_freeze_pending boolean not null default false;

-- ── Dias da ofensiva ──────────────────────────────────────────────────────
create table if not exists public.streak_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  day     date not null,
  kind    text not null default 'post',
  primary key (user_id, day),
  constraint streak_days_kind_check check (kind in ('post', 'freeze'))
);

alter table public.streak_days enable row level security;

drop policy if exists "streak_days_select_own" on public.streak_days;
create policy "streak_days_select_own" on public.streak_days
  for select to authenticated using (auth.uid() = user_id);

-- ── Marcos de ofensiva ────────────────────────────────────────────────────
create table if not exists public.streak_milestones (
  user_id     uuid        not null references auth.users(id) on delete cascade,
  milestone   integer     not null,
  achieved_at timestamptz not null default now(),
  seen        boolean     not null default false,
  primary key (user_id, milestone),
  constraint streak_milestones_value_check check (milestone in (3, 7, 30, 100))
);

alter table public.streak_milestones enable row level security;

drop policy if exists "streak_milestones_select_own" on public.streak_milestones;
create policy "streak_milestones_select_own" on public.streak_milestones
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "streak_milestones_update_own" on public.streak_milestones;
create policy "streak_milestones_update_own" on public.streak_milestones
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ── Preenche com o que já existe ──────────────────────────────────────────
-- Dias com post (no fuso padrão, já que ninguém tinha fuso salvo)
insert into public.streak_days (user_id, day, kind)
select p.user_id, (p.created_at at time zone 'America/Sao_Paulo')::date, 'post'
from public.posts p
where coalesce(p.post_type, 'meal') <> 'achievement'
group by 1, 2
on conflict do nothing;

-- A sequência atual de cada pessoa fica toda marcada no calendário
insert into public.streak_days (user_id, day, kind)
select pr.id, d::date, 'post'
from public.profiles pr
cross join lateral generate_series(
  pr.last_streak_update - (pr.streak - 1), pr.last_streak_update, interval '1 day'
) as d
where pr.streak > 0 and pr.last_streak_update is not null
on conflict do nothing;

-- Recorde: a maior sequência já feita nos posts, ou a atual se for maior
with d as (
  select user_id, day, day - (row_number() over (partition by user_id order by day))::int as grp
  from public.streak_days
  where kind = 'post'
),
runs as (
  select user_id, count(*) as len from d group by user_id, grp
),
best as (
  select user_id, max(len) as len from runs group by user_id
)
update public.profiles p
set longest_streak = greatest(p.longest_streak, b.len::int, coalesce(p.streak, 0))
from best b
where b.user_id = p.id;

update public.profiles
set longest_streak = greatest(longest_streak, coalesce(streak, 0));

-- Marcos que a pessoa já passou: entram como vistos (sem popup nem notificação)
insert into public.streak_milestones (user_id, milestone, seen)
select p.id, m, true
from public.profiles p
cross join unnest(array[3, 7, 30, 100]) as m
where p.longest_streak >= m
on conflict do nothing;

-- ── "Hoje" no fuso da pessoa ──────────────────────────────────────────────
create or replace function public.user_today(p_user uuid)
returns date
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_tz text;
begin
  select timezone into v_tz from public.profiles where id = p_user;
  return (now() at time zone coalesce(v_tz, 'UTC'))::date;
exception when others then
  -- fuso inválido: cai para UTC em vez de quebrar o post
  return (now() at time zone 'UTC')::date;
end;
$$;

-- ── Acerta a ofensiva de uma pessoa para "hoje" ───────────────────────────
-- Recarrega o congelamento semanal e, se passou de 1 dia sem post: usa um congelamento
-- (faltou exatamente 1 dia) ou zera a sequência. Devolve a ofensiva resultante.
create or replace function public.settle_streak(p_user uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_streak     integer;
  v_last       date;
  v_freezes    integer;
  v_week       date;
  v_today      date;
  v_week_start date;
  v_diff       integer;
begin
  select streak, last_streak_update, streak_freezes, freezes_week
    into v_streak, v_last, v_freezes, v_week
  from public.profiles where id = p_user
  for update;

  if not found then
    return 0;
  end if;

  v_today := public.user_today(p_user);
  v_week_start := date_trunc('week', v_today::timestamp)::date;   -- segunda-feira

  -- 1 congelamento por semana, guardando até 2
  if v_week is null then
    update public.profiles set freezes_week = v_week_start where id = p_user;
  elsif v_week < v_week_start then
    v_freezes := least(2, v_freezes + (v_week_start - v_week) / 7);
    update public.profiles set streak_freezes = v_freezes, freezes_week = v_week_start where id = p_user;
  end if;

  if v_last is null or coalesce(v_streak, 0) <= 0 then
    return 0;
  end if;

  v_diff := v_today - v_last;
  if v_diff <= 1 then
    return v_streak;
  end if;

  if v_diff = 2 and v_freezes >= 1 then
    -- Faltou 1 dia: o congelamento cobre o dia perdido e a sequência segue
    insert into public.streak_days (user_id, day, kind) values (p_user, v_last + 1, 'freeze')
    on conflict (user_id, day) do nothing;
    update public.profiles
    set streak_freezes = v_freezes - 1,
        last_streak_update = v_last + 1,
        streak_freeze_pending = true
    where id = p_user;
    return v_streak;
  end if;

  update public.profiles set streak = 0, streak_reset_pending = true where id = p_user;
  return 0;
end;
$$;

revoke all on function public.settle_streak(uuid) from public, anon, authenticated;
revoke all on function public.user_today(uuid) from public, anon, authenticated;

-- ── Validação ao abrir o app (RPC já usada pelo app) ──────────────────────
create or replace function public.get_corrected_streak(p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
begin
  return public.settle_streak(p_user_id);
end;
$$;

-- ── Ao postar ─────────────────────────────────────────────────────────────
create or replace function public.apply_streak_on_post_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_streak integer;
  v_last   date;
  v_today  date;
  v_new    integer;
  m        integer;
begin
  if new.post_type = 'achievement' then
    return new;
  end if;

  -- Antes de contar o post de hoje: usa congelamento ou zera, se for o caso
  perform public.settle_streak(new.user_id);

  select p.streak, p.last_streak_update
    into v_streak, v_last
  from public.profiles p
  where p.id = new.user_id
  for update;

  if not found then
    return new;
  end if;

  v_today := public.user_today(new.user_id);

  v_new := case
    when v_last is null then 1
    when v_last = v_today then greatest(coalesce(v_streak, 1), 1)
    when v_last = v_today - 1 then greatest(coalesce(v_streak, 0) + 1, 1)
    else 1
  end;

  update public.profiles
  set streak = v_new,
      last_streak_update = v_today,
      streak_reset_pending = false,
      longest_streak = greatest(longest_streak, v_new)
  where id = new.user_id;

  insert into public.streak_days (user_id, day, kind) values (new.user_id, v_today, 'post')
  on conflict (user_id, day) do update set kind = 'post';

  foreach m in array array[3, 7, 30, 100] loop
    if v_new >= m then
      insert into public.streak_milestones (user_id, milestone) values (new.user_id, m)
      on conflict (user_id, milestone) do nothing;
    end if;
  end loop;

  return new;
end;
$function$;

-- ── Notificação do marco (feita pela Edge Function send-push-notification) ─
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications
  add constraint notifications_type_check
  check (type in ('like', 'comment_like', 'comment', 'mention', 'follow', 'group_message', 'reply', 'goal_completed', 'reaction', 'recipe_made', 'streak_milestone'));

drop trigger if exists "streak_milestones_notify_push" on public.streak_milestones;
create trigger "streak_milestones_notify_push"
  after insert on public.streak_milestones
  for each row execute function public.handle_push_notification_trigger();
