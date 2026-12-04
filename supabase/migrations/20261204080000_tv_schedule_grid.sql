-- LuzBet TV: сетка вещания 9–18 (решение 2026-12-04).
-- Раньше каждый час: 3 анекдота (~15 мин) + «Ставка ведущего» (5 ставок). Теперь в каждый час — одна передача
-- по сетке (анекдот ИЛИ «Ставка ведущего» из 3 ставок), в :30 — «Молния» на 40 секунд,
-- срочные новости — 3 минуты вместо 10. Новые рубрики потом добавляются форматами в tv_schedule.
create table if not exists public.tv_schedule (
  hour int primary key check (hour between 0 and 23),
  format text not null check (format in ('joke', 'hostbet', 'joke_hostbet')),
  note text
);
alter table public.tv_schedule enable row level security;
revoke all on public.tv_schedule from anon, authenticated;
insert into public.tv_schedule (hour, format, note) values
  (9, 'joke', 'утро: анекдот (потом — прогноз погоды по ставкам)'),
  (10, 'hostbet', 'Ставка ведущего'),
  (11, 'joke', 'анекдот (потом — Суд присяжных)'),
  (12, 'joke', 'анекдот (потом — Биржевая сводка)'),
  (13, 'hostbet', 'Ставка ведущего'),
  (14, 'joke', 'анекдот (потом — Криминальная хроника)'),
  (15, 'hostbet', 'Ставка ведущего (потом — Копирую игрока)'),
  (16, 'hostbet', 'Ставка ведущего (потом — Ведущий против лидера)'),
  (17, 'joke', 'анекдот (потом — Итоги дня)'),
  (18, 'joke', 'вне эфира (окно 9:00–17:59)')
on conflict (hour) do update set format = excluded.format, note = excluded.note;

create or replace function private.tv_schedule_format(t timestamptz) returns text language sql stable security definer set search_path to '' as $$
  select coalesce((select format from public.tv_schedule where hour = extract(hour from t at time zone 'Asia/Nicosia')::int), 'joke')
$$;
create or replace function private.tv_jokes_per_show() returns int language sql stable security definer set search_path to '' as $$
  select greatest(1, least(3, coalesce((private.setting('tv_jokes_per_show', '1'::jsonb))::text::int, 1)))
$$;

-- «Молния»: 40 секунд — мысль ведущего или цифра дня.
create or replace function private.tv_flash_frame(t timestamptz default now())
returns jsonb language plpgsql security definer set search_path to '' as $$
declare l public.tv_host_lines; txt text; st jsonb; day0 timestamptz; n bigint; turn bigint; best record; host uuid; d int := 40;
begin
  host := (select user_id from public.tv_host_state where id);
  day0 := date_trunc('day', t at time zone 'Asia/Nicosia') at time zone 'Asia/Nicosia';
  if random() < 0.5 then
    select count(*), coalesce(sum(bet_total), 0) into n, turn from public.casino_rounds
     where status::text = 'finished' and finished_at >= day0 and user_id is distinct from host;
    select r.payout - r.bet_total net, private.tv_show_game_name(r.game_slug) game into best from public.casino_rounds r
     where r.status::text = 'finished' and r.finished_at >= day0 and r.user_id is distinct from host order by r.payout - r.bet_total desc limit 1;
    if n > 0 and best.net > 0 then
      txt := 'Цифра дня: сегодня офис сыграл ' || n || ' ' || case when n % 10 = 1 and n % 100 <> 11 then 'раунд' when n % 10 between 2 and 4 and n % 100 not between 12 and 14 then 'раунда' else 'раундов' end
        || ' и поставил ' || private.tv_host_money(turn) || '. Лучший выигрыш — ' || private.tv_host_money(best.net, true) || ' в игре «' || best.game || '». Бухгалтерия держится.';
    end if;
  end if;
  if txt is null then
    st := private.tv_host_stats();
    select * into l from public.tv_host_lines where phase = 'musing' and body !~ '\{(выпуск|стратегия)\}'
     order by used_at nulls first, random() limit 1 for update skip locked;
    if l.id is null then return null; end if;
    update public.tv_host_lines set used_at = now() where id = l.id;
    txt := replace(replace(replace(l.body, '{баланс}', private.tv_host_money((st ->> 'balance')::bigint)),
      '{неделя}', private.tv_host_money((st ->> 'week')::bigint, true)), '{сегодня}', private.tv_host_money((st ->> 'today')::bigint, true));
  end if;
  return jsonb_build_object('id', gen_random_uuid(), 'kind', 'news', 'duration', d, 'started_at', t, 'ends_at', t + make_interval(secs => d),
    'show', jsonb_build_object('title', 'Молния', 'program', 'news', 'intro', 'news', 'pose', 'desk',
      'headline', 'Молния', 'headlines', jsonb_build_array('Молния'), 'parts', jsonb_build_array(left(txt, 600)),
      'title_seconds', 3, 'part_seconds', d - 3, 'gap_seconds', 0, 'flash', true),
    'script', jsonb_build_object('program', 'news', 'fiction', false, 'headline', 'Молния', 'body', left(txt, 250), 'ticker', 'Молния'));
end $$;

-- Выпуск анекдотов: столько шуток, сколько в настройке (по умолчанию 1).
do $$
declare d text := pg_get_functiondef('private.tv_show_frame(tv_show_jokes,tv_show_settings,timestamptz)'::regprocedure);
begin
  if position('limit 2 for update skip locked loop' in d) = 0 or position('while jsonb_array_length(bodies) < 3 loop' in d) = 0 then
    raise exception 'tv_show_frame: fragments not found';
  end if;
  d := replace(d, 'limit 2 for update skip locked loop', 'limit greatest(0, private.tv_jokes_per_show() - 1) for update skip locked loop');
  d := replace(d, 'while jsonb_array_length(bodies) < 3 loop', 'while jsonb_array_length(bodies) < private.tv_jokes_per_show() loop');
  execute d;
end $$;

-- Тик эфира: формат часа из сетки, «Ставка ведущего» — своим часом (или после анекдота при joke_hostbet), «Молния» в :30.
do $$
declare d text := pg_get_functiondef('private.tv_broadcast_tick(timestamptz)'::regprocedure);
  a text := 'elsif prev->>''kind'' = ''news'' and not coalesce(prev->''show'' ? ''hostbet'', false) and online and private.tv_show_window(ss, t) then';
  b text := 'not exists(select 1 from public.tv_broadcast_history h where h.kind = ''news'' and h.started_at >= hour_start))';
  c text := '  if due and (v is null or v->>''kind'' = ''dashboard'') then';
  e text := '      v := private.tv_show_frame(j, ss, t);';
  f text := '  if v is null then v := private.tv_broadcast_dashboard(s, t); end if;';
begin
  if position(a in d) = 0 or position(b in d) = 0 or position(c in d) = 0 or position(e in d) = 0 or position(f in d) = 0 then
    raise exception 'tv_broadcast_tick: fragments not found';
  end if;
  d := replace(d, a, 'elsif prev->>''kind'' = ''news'' and prev->''show''->>''then'' = ''hostbet'' and online and private.tv_show_window(ss, t) then');
  d := replace(d, b, 'not exists(select 1 from public.tv_broadcast_history h where h.kind = ''news'' and h.started_at >= hour_start and h.source is distinct from ''flash''))');
  d := replace(d, c, '  if due and (v is null or v->>''kind'' = ''dashboard'') and private.tv_schedule_format(t) = ''hostbet'' then
    begin
      hb := private.tv_hostbet_frame(t);
    exception when others then
      hb := null;
      err := left(''hostbet: '' || sqlerrm, 300);
    end;
    if hb is not null then
      perform private.tv_show_close(v, t, ''completed'');
      v := hb;
      insert into public.tv_broadcast_history(id, kind, source, started_at, duration_seconds, result)
      values ((v->>''id'')::uuid, ''news'', ''hostbet'', t, (v->>''duration'')::int, ''started'');
      due := false;
    end if;
  end if;
' || c);
  d := replace(d, e, e || '
      if private.tv_schedule_format(t) = ''joke_hostbet'' then v := jsonb_set(v, ''{show,then}'', ''"hostbet"''); end if;');
  d := replace(d, f, '  if online and private.tv_show_window(ss, t) and (v is null or v->>''kind'' = ''dashboard'') and c.suspended is null
     and extract(minute from t at time zone ''Asia/Nicosia'') between 30 and 34
     and not exists(select 1 from public.tv_broadcast_history h where h.source = ''flash'' and h.started_at >= hour_start + interval ''30 minutes'') then
    hb := private.tv_flash_frame(t);
    if hb is not null then
      perform private.tv_show_close(v, t, ''completed'');
      v := hb;
      insert into public.tv_broadcast_history(id, kind, source, started_at, duration_seconds, result)
      values ((v->>''id'')::uuid, ''news'', ''flash'', t, (v->>''duration'')::int, ''started'');
    end if;
  end if;
' || f);
  execute d;
end $$;

-- Срочные новости короче, «Ставка ведущего» — 3 ставки.
-- Окно «с 9 до 18»: tv_show_window включает час ends, поэтому ends = 17 → последний выпуск в 17:xx.
update public.tv_show_settings set breaking_seconds = 180, ends = 17 where id;
update public.tv_host_state set bets = 3 where id;
