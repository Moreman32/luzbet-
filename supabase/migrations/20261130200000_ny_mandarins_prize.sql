-- Новый год 2027: 12 мандаринов на сервере + денежный приз + срочная новость на ТВ.
-- Находки хранятся в базе (а не только в браузере), приз начисляется один раз через private.post_tx.

create table if not exists public.ny_mandarins (
  user_id uuid not null references public.profiles(id) on delete cascade,
  spot smallint not null check (spot between 0 and 11),
  found_at timestamptz not null default now(),
  primary key (user_id, spot)
);
alter table public.ny_mandarins enable row level security;

create table if not exists public.ny_mandarin_winners (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  finished_at timestamptz not null default now(),
  place int not null,
  prize bigint not null check (prize > 0),
  tv_id uuid,
  tv_at timestamptz
);
alter table public.ny_mandarin_winners enable row level security;
revoke all on public.ny_mandarins, public.ny_mandarin_winners from anon, authenticated;

insert into public.system_settings(key, value) values
  ('ny_mandarin_prize', '1231'),
  ('ny_mandarin_first_prize', '2027'),
  ('ny_mandarin_from', '"2026-12-01"'),
  ('ny_mandarin_to', '"2027-01-14"')
on conflict (key) do nothing;

create or replace function private.ny_season(t timestamptz default now()) returns boolean
language sql stable security definer set search_path = '' as $$
  select (t at time zone 'Asia/Nicosia')::date
    between (private.setting('ny_mandarin_from', '"2026-12-01"') #>> '{}')::date
        and (private.setting('ny_mandarin_to', '"2027-01-14"') #>> '{}')::date
$$;

create or replace function private.ny_mandarin_state(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'season', private.ny_season(),
    'spots', coalesce((select jsonb_agg(spot order by spot) from public.ny_mandarins where user_id = p_user), '[]'::jsonb),
    'prize', (private.setting('ny_mandarin_prize', '1231'))::bigint,
    'firstPrize', (private.setting('ny_mandarin_first_prize', '2027'))::bigint,
    'winners', (select count(*) from public.ny_mandarin_winners),
    'won', (select jsonb_build_object('place', place, 'prize', prize, 'at', finished_at)
            from public.ny_mandarin_winners where user_id = p_user))
$$;

-- Срочная новость: «<Имя>: 12 из 12 мандаринов». Ставится в эфир, если ТВ включено,
-- сейчас рабочее окно, кто-то смотрит и не идёт другая срочная новость. Иначе ждёт (cron раз в минуту).
create or replace function private.ny_mandarin_tv(t timestamptz default now()) returns boolean
language plpgsql security definer set search_path = '' as $$
declare ss public.tv_show_settings; c public.tv_broadcast_channel; w public.ny_mandarin_winners;
  who text; v jsonb; d int; amount text; line text; online boolean;
begin
  select * into ss from public.tv_show_settings where id;
  if ss is null or not ss.breaking_enabled or not private.tv_show_window(ss, t) then return false; end if;
  if not exists (select 1 from public.ny_mandarin_winners where tv_at is null) then return false; end if;
  perform private.tv_editorial_lock();
  select * into c from public.tv_broadcast_channel where id for update;
  if not c.enabled or c.control <> 'running' or c.current->>'kind' = 'breaking' then return false; end if;
  online := coalesce(c.public_last_seen_at > t - interval '30 seconds', false)
    or exists(select 1 from public.tv_broadcast_devices where revoked_at is null and expires_at > t and last_seen > t - interval '30 seconds');
  if not online then return false; end if;
  select * into w from public.ny_mandarin_winners where tv_at is null order by finished_at limit 1 for update skip locked;
  if w.user_id is null then return false; end if;
  select coalesce(nullif(trim(display_name), ''), username::text) into who from public.profiles where id = w.user_id;
  amount := replace(to_char(w.prize, 'FM999G999G999'), ',', ' ');
  line := case when w.place = 1
    then 'Все 12 мандаринов найдены, изъяты и оприходованы. Ёлка обыскана, склад полон. Премия — ' || amount
         || ' ЛК и звание «Главный мандариновый аудитор». Это первый такой случай в истории конторы.'
    else 'Ещё один сотрудник собрал все 12 мандаринов — уже ' || w.place || '-й по счёту. Премия — ' || amount
         || ' ЛК. Дед Мороз нервно пересчитывает запасы.' end;
  d := ss.breaking_seconds;
  v := jsonb_build_object(
    'id', gen_random_uuid(), 'kind', 'breaking', 'duration', d, 'started_at', t, 'ends_at', t + make_interval(secs => d),
    'test', false,
    'show', jsonb_build_object('title', 'Срочные новости', 'program', 'breaking', 'intro', 'breaking-news',
      'pose', 'awards', 'win', true, 'amount', amount, 'mandarins', true,
      'game_name', 'Операция «Мандарин»',
      'headline', 'Найдены все 12 мандаринов: +' || amount || ' ЛК',
      'parts', jsonb_build_array(line),
      'title_seconds', 6, 'part_seconds', d - 6, 'gap_seconds', 0),
    'replay', null,
    'office', case when ss.show_names and who is not null then jsonb_build_object('name', who) else null end,
    'script', jsonb_build_object('program', 'breaking', 'fiction', false,
      'headline', 'Найдены все 12 мандаринов: +' || amount || ' ЛК', 'body', line, 'ticker', 'Срочно · мандарины'));
  insert into public.tv_broadcast_history(id, kind, source, started_at, duration_seconds, result)
  values ((v->>'id')::uuid, 'breaking', 'mandarins', t, d, 'started');
  if c.current->>'kind' = 'news' and c.suspended is null then
    update public.tv_broadcast_history set interruptions = interruptions + 1, result = 'interrupted' where id = (c.current->>'id')::uuid;
  else
    perform private.tv_show_close(c.current, t, 'completed');
  end if;
  update public.tv_broadcast_channel set
    suspended = case when current->>'kind' = 'news' and suspended is null
      then current || jsonb_build_object('remaining', greatest(1, ceil(extract(epoch from (current->>'ends_at')::timestamptz - t))::int)) else suspended end,
    current = v, version = version + 1, updated_at = t where id;
  update public.ny_mandarin_winners set tv_at = t, tv_id = (v->>'id')::uuid where user_id = w.user_id;
  return true;
end $$;

create or replace function public.rpc_ny_mandarins() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.profiles;
begin
  me := private.caller();
  return jsonb_build_object('ok', true) || private.ny_mandarin_state(me.id);
end $$;

create or replace function public.rpc_ny_mandarin(p_spot int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.profiles; n int; last timestamptz; place int; prize bigint; tx public.wallet_transactions; fresh boolean := false;
begin
  me := private.caller();
  if not private.ny_season() then return private.err('not_season'); end if;
  if p_spot is null or p_spot not between 0 and 11 then return private.err('invalid_action'); end if;
  perform 1 from public.wallets where user_id = me.id for update;  -- по одному запросу на игрока
  if not exists (select 1 from public.ny_mandarins where user_id = me.id and spot = p_spot) then
    select max(found_at) into last from public.ny_mandarins where user_id = me.id;
    if last > now() - interval '15 seconds' then return private.err('too_fast', private.ny_mandarin_state(me.id)); end if;
    insert into public.ny_mandarins(user_id, spot) values (me.id, p_spot);
    fresh := true;
  end if;
  select count(*) into n from public.ny_mandarins where user_id = me.id;
  if n = 12 and not exists (select 1 from public.ny_mandarin_winners where user_id = me.id) then
    perform pg_advisory_xact_lock(hashtext('luzbet.ny_mandarin_winners'));
    place := (select count(*) from public.ny_mandarin_winners) + 1;
    prize := case when place = 1 then (private.setting('ny_mandarin_first_prize', '2027'))::bigint
                  else (private.setting('ny_mandarin_prize', '1231'))::bigint end;
    tx := private.post_tx(me.id, prize, 'achievement', 'ny-mandarins-2027:' || me.id, null,
                          jsonb_build_object('kind', 'ny_mandarins', 'place', place));
    insert into public.ny_mandarin_winners(user_id, place, prize) values (me.id, place, prize);
    begin
      perform private.ny_mandarin_tv();
    exception when others then null;  -- ТВ не должно мешать призу; cron повторит
    end;
  end if;
  return jsonb_build_object('ok', true, 'fresh', fresh, 'count', n, 'awarded', tx.id is not null,
    'balance', (select balance from public.wallets where user_id = me.id)) || private.ny_mandarin_state(me.id);
end $$;

create or replace function public.ny_mandarin_cron() returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  return private.ny_mandarin_tv();
end $$;

revoke all on function private.ny_season(timestamptz), private.ny_mandarin_state(uuid), private.ny_mandarin_tv(timestamptz)
  from public, anon, authenticated, service_role;
revoke all on function public.rpc_ny_mandarins(), public.rpc_ny_mandarin(int), public.ny_mandarin_cron() from public, anon, service_role;
revoke all on function public.ny_mandarin_cron() from authenticated;
grant execute on function public.rpc_ny_mandarins(), public.rpc_ny_mandarin(int) to authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'luzbet-ny-mandarin-tv';
    perform cron.schedule('luzbet-ny-mandarin-tv', '* * * * *', 'select public.ny_mandarin_cron();');
  end if;
end $$;

notify pgrst, 'reload schema';
