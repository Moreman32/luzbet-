-- LuzBet TV: «Ставка ведущего». Часть 4: эфир.
-- • После выпуска с шутками — выпуск «Ставка ведущего» (5 ставок, ~5 минут).
-- • Статистика ведущего в settings.host — для плашки на экране.
-- • Ставки ведущего не попадают в срочные новости.
-- • Выпуск с шутками снова собирает до 3 шуток: недостающие берутся из библиотеки (раньше — только из очереди ИИ).
create or replace function private.tv_show_frame(j tv_show_jokes, ss tv_show_settings, t timestamp with time zone)
 returns jsonb language plpgsql set search_path to ''
as $function$
declare extra public.tv_show_jokes; bodies jsonb; heads jsonb; ids uuid[] := array[j.id]; d int; jid uuid;
begin
  bodies := jsonb_build_array(array_to_string(j.parts, E'\n'));
  heads := jsonb_build_array(j.headline);
  for extra in select * from public.tv_show_jokes
               where status = 'ready' and id <> j.id
               order by (source = 'ai') desc, created_at limit 2 for update skip locked loop
    bodies := bodies || jsonb_build_array(array_to_string(extra.parts, E'\n'));
    heads := heads || jsonb_build_array(extra.headline);
    ids := ids || extra.id;
    update public.tv_show_jokes set status = 'aired', aired_at = t where id = extra.id;
  end loop;
  while jsonb_array_length(bodies) < 3 loop
    jid := private.tv_show_from_library();
    exit when jid is null;
    select * into extra from public.tv_show_jokes where id = jid;
    bodies := bodies || jsonb_build_array(array_to_string(extra.parts, E'\n'));
    heads := heads || jsonb_build_array(extra.headline);
    ids := ids || extra.id;
    update public.tv_show_jokes set status = 'aired', aired_at = t where id = extra.id;
  end loop;
  d := ss.title_seconds + jsonb_array_length(bodies) * ss.part_seconds;
  return jsonb_build_object(
    'id', gen_random_uuid(), 'kind', 'news', 'duration', d, 'started_at', t,
    'ends_at', t + make_interval(secs => d), 'joke_id', j.id, 'joke_ids', to_jsonb(ids),
    'show', jsonb_build_object('title', j.show_title, 'program', j.program, 'intro', private.tv_show_intro(j.program),
      'pose', private.tv_show_pose(j.program), 'headline', j.headline, 'headlines', heads, 'parts', bodies,
      'title_seconds', ss.title_seconds, 'part_seconds', ss.part_seconds, 'gap_seconds', 0),
    'script', jsonb_build_object('program', j.program, 'fiction', true, 'headline', j.headline,
      'body', left(array_to_string(j.parts, ' '), 250), 'ticker', j.show_title));
end $function$;

create or replace function private.tv_broadcast_tick(t timestamp with time zone default now())
 returns jsonb language plpgsql security definer set search_path to ''
as $function$
#variable_conflict use_column
declare c public.tv_broadcast_channel; ss public.tv_show_settings; s jsonb; v jsonb; online boolean; due boolean;
  hour_start timestamptz; j public.tv_show_jokes; jid uuid; r public.casino_rounds; who text; prev jsonb; hb jsonb; host_id uuid; err text;
begin
  perform private.tv_editorial_lock();
  select * into c from public.tv_broadcast_channel where id for update;
  select * into ss from public.tv_show_settings where id;
  select user_id into host_id from public.tv_host_state where id;
  s := c.settings || jsonb_build_object('show_starts', ss.starts, 'show_ends', ss.ends, 'show_weekdays', to_jsonb(ss.weekdays),
                                        'host', private.tv_host_stats());
  v := c.current;
  if not c.enabled or c.control in ('stopped','maintenance') then
    return jsonb_build_object('server_time', t, 'version', c.version, 'control', c.control, 'current', null, 'settings', s);
  end if;
  if c.control = 'paused' then
    return jsonb_build_object('server_time', t, 'version', c.version, 'control', c.control, 'current', v, 'settings', s);
  end if;
  if v ? 'lease' or v->>'kind' in ('replay','special') or (v->>'kind' = 'news' and not v ? 'show') then
    perform private.tv_show_close(v, t, 'cancelled'); v := null;
  end if;
  if c.suspended ? 'lease' or (c.suspended is not null and not c.suspended ? 'show') then c.suspended := null; end if;
  online := coalesce(c.public_last_seen_at > t - interval '30 seconds', false)
    or exists(select 1 from public.tv_broadcast_devices where revoked_at is null and expires_at > t and last_seen > t - interval '30 seconds');
  hour_start := date_trunc('hour', t at time zone 'Asia/Nicosia') at time zone 'Asia/Nicosia';
  if v is not null and (v->>'ends_at')::timestamptz <= t then
    prev := v;
    perform private.tv_show_close(v, t, 'completed'); v := null;
    if c.suspended is not null then
      v := (c.suspended - 'remaining') || jsonb_build_object('ends_at', t + make_interval(secs => (c.suspended->>'remaining')::int), 'resumed', true);
      update public.tv_broadcast_history set result = 'resumed' where id = (v->>'id')::uuid;
      c.suspended := null;
    elsif prev->>'kind' = 'news' and not coalesce(prev->'show' ? 'hostbet', false) and online and private.tv_show_window(ss, t) then
      -- После шуток — «Ставка ведущего». Любая ошибка в ней не должна ронять эфир.
      begin
        hb := private.tv_hostbet_frame(t);
      exception when others then
        hb := null;
        err := left('hostbet: ' || sqlerrm, 300);
      end;
      if hb is not null then
        v := hb;
        insert into public.tv_broadcast_history(id, kind, source, started_at, duration_seconds, result)
        values ((v->>'id')::uuid, 'news', 'hostbet', t, (v->>'duration')::int, 'started');
      end if;
    end if;
  end if;
  due := online and (
    (ss.auto_show and private.tv_show_window(ss, t) and extract(minute from t at time zone 'Asia/Nicosia') < 15
      and not exists(select 1 from public.tv_broadcast_history h where h.kind = 'news' and h.started_at >= hour_start))
    or (ss.force_at is not null and ss.force_at > t - interval '3 minutes' and ss.force_at <= t
      and not exists(select 1 from public.tv_broadcast_history h where h.kind = 'news' and h.started_at >= ss.force_at)));
  if due and (v is null or v->>'kind' = 'dashboard') then
    if random() < 0.7 /* tv_show_classic_share */ then
      jid := private.tv_show_from_library();
      if jid is not null then select * into j from public.tv_show_jokes where id = jid; end if;
    end if;
    if j.id is null then
      select * into j from public.tv_show_jokes where status = 'ready' order by (source = 'ai') desc, created_at limit 1 for update skip locked;
    end if;
    if j.id is null then
      jid := private.tv_show_from_library();
      select * into j from public.tv_show_jokes where id = jid;
    end if;
    if j.id is not null then
      perform private.tv_show_close(v, t, 'completed');
      update public.tv_show_jokes set status = 'aired', aired_at = t where id = j.id;
      v := private.tv_show_frame(j, ss, t);
      insert into public.tv_broadcast_history(id, kind, source, started_at, duration_seconds, joke_id, result)
      values ((v->>'id')::uuid, 'news', j.source, t, (v->>'duration')::int, j.id, 'started');
    end if;
  end if;
  if v is null then v := private.tv_broadcast_dashboard(s, t); end if;
  if online and ss.breaking_enabled and c.suspended is null and v->>'kind' <> 'breaking' and private.tv_show_window(ss, t) then
    select x.* into r from public.casino_rounds x
    where x.status::text = 'finished' and x.finished_at > t - interval '30 minutes' and x.finished_at <= t
      and abs(x.payout - x.bet_total) >= ss.breaking_min
      and x.user_id is distinct from host_id
      and not exists(select 1 from public.tv_broadcast_history h where h.round_id = x.id)
    order by abs(x.payout - x.bet_total) desc limit 1;
    if r.id is not null then
      select coalesce(nullif(trim(p.display_name), ''), p.username::text) into who from public.profiles p where p.id = r.user_id;
      if v->>'kind' = 'news' then
        c.suspended := v || jsonb_build_object('remaining', greatest(1, ceil(extract(epoch from (v->>'ends_at')::timestamptz - t))::int));
        update public.tv_broadcast_history set interruptions = interruptions + 1, result = 'interrupted' where id = (v->>'id')::uuid;
      else
        perform private.tv_show_close(v, t, 'completed');
      end if;
      v := private.tv_show_breaking(r, who, ss, t);
      insert into public.tv_broadcast_history(id, kind, source, started_at, duration_seconds, round_id, result)
      values ((v->>'id')::uuid, 'breaking', 'casino_round', t, (v->>'duration')::int, r.id, 'started');
    end if;
  end if;
  if v is distinct from c.current then c.version := c.version + 1; end if;
  update public.tv_broadcast_channel set current = v, suspended = c.suspended, version = c.version, updated_at = t, last_error = err where id;
  return jsonb_build_object('server_time', t, 'version', c.version, 'control', c.control, 'current', v, 'settings', s);
end $function$;
