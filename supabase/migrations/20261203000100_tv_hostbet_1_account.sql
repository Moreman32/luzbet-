-- LuzBet TV: «Ставка ведущего». Часть 1: аккаунт ведущего, состояние, реплики, статистика.
do $$
declare uid uuid := gen_random_uuid(); owner uuid;
begin
  if exists (select 1 from public.profiles where username = 'saas_vedushiu') then return; end if;
  insert into auth.users(instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                         confirmation_token, recovery_token, email_change_token_new, email_change,
                         raw_app_meta_data, raw_user_meta_data, created_at, updated_at, is_anonymous)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated',
          'tv_host_' || substr(replace(uid::text, '-', ''), 1, 16) || '@players.luzbet.invalid',
          extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf')), now(), '', '', '', '',
          '{"luzbet":"v2","provider":"email","providers":["email"],"tv_host":true}', '{}', now(), now(), false);
  select id into owner from public.profiles where role = 'owner' order by created_at limit 1;
  perform public.svc_create_profile(owner, uid, 'saas_vedushiu', 'Ведущий Саас', 'player', 1000, null, false);
end $$;

create table if not exists public.tv_host_state (
  id boolean primary key default true check (id),
  user_id uuid not null references public.profiles(id),
  enabled boolean not null default true,
  season_from timestamptz not null default now(),
  segment_seconds int not null default 300,
  bets int not null default 5 check (bets between 1 and 8)
);
alter table public.tv_host_state enable row level security;
insert into public.tv_host_state(user_id) select id from public.profiles where username = 'saas_vedushiu'
on conflict (id) do nothing;

create table if not exists public.tv_host_lines (
  id bigserial primary key,
  phase text not null check (phase in ('intro','think','win','loss','even','musing','outro','rescue','broke')),
  game text, mood text check (mood in ('calm','cocky','tilt','desperate')), outcome text,
  body text not null check (length(body) between 5 and 260),
  used_at timestamptz
);
alter table public.tv_host_lines enable row level security;
create unique index if not exists tv_host_lines_body on public.tv_host_lines(phase, md5(body));

-- Реплика: подходящие по фазе/игре/настроению/исходу, давно не звучавшие — первыми.
create or replace function private.tv_host_line(p_phase text, p_game text default null, p_mood text default null, p_outcome text default null, vars jsonb default '{}')
returns text language plpgsql security definer set search_path to '' as $$
declare l public.tv_host_lines; s text; k text;
begin
  select * into l from public.tv_host_lines
   where phase = p_phase and (game is null or game = p_game) and (mood is null or mood = p_mood) and (outcome is null or outcome = p_outcome)
   order by used_at nulls first, random() limit 1 for update skip locked;
  if l.id is null then return null; end if;
  update public.tv_host_lines set used_at = now() where id = l.id;
  s := l.body;
  for k in select jsonb_object_keys(vars) loop s := replace(s, '{' || k || '}', vars ->> k); end loop;
  return s;
end $$;

create or replace function private.tv_host_money(n bigint, signed boolean default false)
returns text language sql immutable set search_path to '' as $$
  select case when signed then case when n > 0 then '+' when n < 0 then '−' else '' end else case when n < 0 then '−' else '' end end
         || replace(to_char(abs(n), 'FM999G999G999'), ',', ' ') || ' ЛК'
$$;

-- Статистика ведущего (с начала сезона): баланс, сегодня, неделя, всё время, серия, лучшая/худшая ставка недели.
create or replace function private.tv_host_stats()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare st public.tv_host_state; bal bigint; day0 timestamptz; week0 timestamptz; res jsonb; streak int := 0; sign int := 0; x bigint;
begin
  select * into st from public.tv_host_state where id;
  if st.user_id is null then return null; end if;
  select balance into bal from public.wallets where user_id = st.user_id;
  day0 := date_trunc('day', now() at time zone 'Asia/Nicosia') at time zone 'Asia/Nicosia';
  week0 := date_trunc('week', now() at time zone 'Asia/Nicosia') at time zone 'Asia/Nicosia';
  for x in select payout - bet_total from public.casino_rounds
            where user_id = st.user_id and status = 'finished' and created_at >= st.season_from order by finished_at desc limit 30 loop
    if x = 0 then continue; end if;
    if sign = 0 then sign := case when x > 0 then 1 else -1 end; end if;
    exit when (x > 0) <> (sign > 0);
    streak := streak + 1;
  end loop;
  select jsonb_build_object(
    'name', 'Ведущий Саас', 'balance', bal,
    'today', coalesce(sum(payout - bet_total) filter (where finished_at >= day0), 0),
    'week', coalesce(sum(payout - bet_total) filter (where finished_at >= week0), 0),
    'total', coalesce(sum(payout - bet_total), 0),
    'rounds_week', count(*) filter (where finished_at >= week0),
    'wins_week', count(*) filter (where finished_at >= week0 and payout > bet_total),
    'best_week', coalesce(max(payout - bet_total) filter (where finished_at >= week0), 0),
    'worst_week', coalesce(min(payout - bet_total) filter (where finished_at >= week0), 0),
    'rescues', (select count(*) from public.wallet_transactions where user_id = st.user_id and type = 'bonus' and metadata ->> 'kind' = 'rescue' and created_at >= st.season_from),
    'streak', streak * sign)
  into res from public.casino_rounds where user_id = st.user_id and status = 'finished' and created_at >= st.season_from;
  return res;
end $$;
