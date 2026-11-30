-- LuzBet TV — простой эфир (релиз 1 декабря 2026).
-- Ежечасный ведущий (пн–пт 9:00–18:00, Asia/Nicosia): заставка шоу → до 3 частей шутки
-- (печать, 5 минут на экране, медленное затухание, минута паузы). Между выпусками — статистика.
-- Breaking News: крупный выигрыш/проигрыш (|выплата − ставка| ≥ порога) на 10 минут с повтором раунда.
-- Шутки генерирует нейросеть (edge function tv-show), автоматически проверяются и одобряются;
-- при нехватке берутся из библиотеки 74 авторских резервов. Игры, ledger, балансы и RNG не меняются.

create table if not exists public.tv_show_settings (
  id boolean primary key default true check (id),
  auto_show boolean not null default true,
  auto_generate boolean not null default true,
  model text not null default '~deepseek/deepseek-v4-flash-latest' check (length(model) between 3 and 120),
  model_name text not null default 'DeepSeek V4 Flash' check (length(model_name) <= 120),
  input_price numeric not null default 0.0456 check (input_price >= 0),   -- USD за 1M токенов
  output_price numeric not null default 0.27 check (output_price >= 0),
  style text not null default '' check (length(style) <= 500),
  starts int not null default 9 check (starts between 0 and 23),
  ends int not null default 18 check (ends between 0 and 23),
  weekdays int[] not null default '{1,2,3,4,5}',
  part_seconds int not null default 300 check (part_seconds between 30 and 900),
  gap_seconds int not null default 60 check (gap_seconds between 0 and 600),
  title_seconds int not null default 8 check (title_seconds between 3 and 20),
  breaking_enabled boolean not null default true,
  breaking_min bigint not null default 2000 check (breaking_min >= 100),
  breaking_seconds int not null default 600 check (breaking_seconds between 60 and 1200),
  show_names boolean not null default true,
  daily_budget numeric not null default 0.5 check (daily_budget >= 0 and daily_budget <= 20),
  stock_target int not null default 4 check (stock_target between 1 and 20),
  force_at timestamptz,
  version int not null default 1,
  updated_at timestamptz not null default now()
);
insert into public.tv_show_settings(id) values (true) on conflict do nothing;

create table if not exists public.tv_show_jokes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  source text not null check (source in ('ai','library')),
  show_title text not null check (length(show_title) between 2 and 40),
  program text not null check (program in ('news','times','finance','science','weather','investigation','court','shopping','awards','sport','evening')),
  headline text not null check (length(headline) between 3 and 70),
  parts text[] not null check (cardinality(parts) between 1 and 3),
  status text not null default 'ready' check (status in ('ready','aired','rejected')),
  normalized text not null default '',
  model text,
  cost numeric,
  library_node uuid references public.tv_universe_nodes(id),
  aired_at timestamptz
);
create index if not exists tv_show_jokes_ready on public.tv_show_jokes(status, source, created_at);
create index if not exists tv_show_jokes_library on public.tv_show_jokes(library_node, created_at);

create table if not exists public.tv_show_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  ok boolean not null,
  model text,
  cost numeric not null default 0,
  error text,
  joke_id uuid references public.tv_show_jokes(id) on delete set null
);
create index if not exists tv_show_log_at on public.tv_show_log(at);

alter table public.tv_show_settings add column if not exists tv_password_hash text;
create table if not exists public.tv_show_login_attempts (at timestamptz not null default now(), ok boolean not null);
alter table public.tv_show_login_attempts enable row level security;
revoke all on public.tv_show_login_attempts from anon, authenticated;
alter table public.tv_broadcast_history add column if not exists round_id uuid;
alter table public.tv_broadcast_history add column if not exists joke_id uuid references public.tv_show_jokes(id) on delete set null;
create index if not exists tv_broadcast_history_round on public.tv_broadcast_history(round_id) where round_id is not null;

alter table public.tv_show_settings enable row level security;
alter table public.tv_show_jokes enable row level security;
alter table public.tv_show_log enable row level security;
revoke all on public.tv_show_settings, public.tv_show_jokes, public.tv_show_log from anon, authenticated;
revoke all on sequence public.tv_show_log_id_seq from anon, authenticated;

-- ── Вспомогательные функции ─────────────────────────────────────────────────

create or replace function private.tv_show_norm(v text) returns text
language sql immutable set search_path = '' as $$
  select trim(regexp_replace(lower(coalesce(v,'')), '[^[:alnum:]ёЁ]+', ' ', 'g'))
$$;

-- Делит текст на 1–3 части по предложениям (лишние предложения уходят в последнюю часть).
create or replace function private.tv_show_split(body text) returns text[]
language plpgsql immutable set search_path = '' as $$
declare a text[]; r text[];
begin
  select coalesce(array_agg(x order by n), '{}') into a
  from unnest(regexp_split_to_array(trim(coalesce(body,'')), '(?<=[.!?…])\s+')) with ordinality as t(x, n)
  where length(trim(x)) > 0;
  if cardinality(a) <= 3 then return a; end if;
  if cardinality(a) = 4 then return array[a[1], a[2], a[3] || ' ' || a[4]]; end if;
  r := array[a[1], a[2], array_to_string(a[3:], ' ')];
  return r;
end $$;

create or replace function private.tv_show_title_for(program text) returns text
language sql volatile set search_path = '' as $$
  select (case program
    when 'news'          then array['Новости с репликой','Вечерний SELECT','Час транзакций','Главное за коммит']
    when 'times'         then array['Обзор прессы LuzBet Times','Свежий номер','Газета без индекса']
    when 'finance'       then array['Курс виртуального ЛК','Бюджет без дна','Финансовое недоумение']
    when 'science'       then array['Наука и NULL','Академия бесполезных наук','Лаборатория абсурда']
    when 'weather'       then array['Прогноз нагрузки','Погода в кластере','Синоптик реплики']
    when 'investigation' then array['Следствие ведут индексы','Инспектор Запятая','Дело о пропавшем WHERE']
    when 'court'         then array['Суд без WHERE','Час правосудия','Апелляция к ROLLBACK']
    when 'shopping'      then array['Телемагазин «Лишний столбец»','Купи индекс','Магазин на диване']
    when 'awards'        then array['Премия «Золотой дедлок»','Церемония коммита','Оскар за EXPLAIN']
    when 'sport'         then array['Репликация на выбывание','Спорт без пауз','Финал по блокировкам']
    else                      array['Итоги часа','Вечерний разбор','Доброй ночи, сервер']
  end)[1 + floor(random() * 3)::int]
$$;

create or replace function private.tv_show_intro(program text) returns text
language sql immutable set search_path = '' as $$
  select case program when 'court' then 'court' when 'sport' then 'sport' when 'times' then 'times'
    when 'finance' then 'finance' when 'science' then 'science' when 'weather' then 'weather'
    when 'investigation' then 'investigation' when 'shopping' then 'shopping' when 'awards' then 'awards'
    when 'evening' then 'evening' when 'breaking' then 'breaking-news' else 'news' end
$$;

-- Временно без кошки Бусинки и вообще кошек: ни в генерации, ни в библиотеке.
create or replace function private.tv_show_has_cat(v text) returns boolean
language sql immutable set search_path = '' as $$
  select lower(coalesce(v, '')) ~ '(бусин|кошк|кошач|котик|котён|котен|котэ|мяу|мурр|рэгдол|регдол|(^|[^а-яё])кот(а|у|ом|е|ы|ов)?([^а-яё]|$))'
$$;

-- Берёт давно не показанный авторский резерв и превращает его в шутку из трёх частей.
create or replace function private.tv_show_from_library() returns uuid
language plpgsql security definer set search_path = '' as $$
declare n public.tv_universe_nodes; prog text; jid uuid;
begin
  select x.* into n from public.tv_universe_nodes x
  where x.kind = 'lore' and x.data->>'editorial_kind' = 'fallback' and x.status = 'active' and x.approval = 'approved'
    and not private.tv_show_has_cat(x.name || ' ' || coalesce(x.data::text, ''))
  order by (select max(j.created_at) from public.tv_show_jokes j where j.library_node = x.id) asc nulls first, random()
  limit 1;
  if n.id is null then return null; end if;
  prog := coalesce(n.data->'script'->>'program', 'news');
  if prog not in ('news','times','finance','science','weather','investigation','court','shopping','awards','sport','evening') then prog := 'news'; end if;
  insert into public.tv_show_jokes(source, show_title, program, headline, parts, normalized, library_node)
  values ('library', private.tv_show_title_for(prog), prog, left(coalesce(n.data->'script'->>'headline', n.name), 70),
          private.tv_show_split(n.data->'script'->>'body'), private.tv_show_norm(n.data->'script'->>'body'), n.id)
  returning id into jid;
  return jid;
end $$;

create or replace function private.tv_show_pose(program text) returns text
language sql immutable set search_path = '' as $$
  select case program when 'times' then 'newspaper' when 'finance' then 'calculator' when 'science' then 'scientist'
    when 'weather' then 'weather' when 'investigation' then 'detective' when 'court' then 'lawyer'
    when 'shopping' then 'commercial' when 'awards' then 'awards' when 'sport' then 'sports'
    when 'evening' then 'tired' when 'breaking' then 'emergency' else 'desk' end
$$;

create or replace function private.tv_show_frame(j public.tv_show_jokes, ss public.tv_show_settings, t timestamptz) returns jsonb
language plpgsql volatile set search_path = '' as $$
declare n int := cardinality(j.parts); d int;
begin
  d := ss.title_seconds + n * ss.part_seconds + (n - 1) * ss.gap_seconds;
  return jsonb_build_object(
    'id', gen_random_uuid(), 'kind', 'news', 'duration', d, 'started_at', t,
    'ends_at', t + make_interval(secs => d), 'joke_id', j.id,
    'show', jsonb_build_object('title', j.show_title, 'program', j.program, 'intro', private.tv_show_intro(j.program),
      'pose', private.tv_show_pose(j.program), 'headline', j.headline, 'parts', to_jsonb(j.parts),
      'title_seconds', ss.title_seconds, 'part_seconds', ss.part_seconds, 'gap_seconds', ss.gap_seconds),
    'script', jsonb_build_object('program', j.program, 'fiction', true, 'headline', j.headline,
      'body', array_to_string(j.parts, ' '), 'ticker', j.show_title));
end $$;

create or replace function private.tv_show_game_name(slug text) returns text
language sql immutable set search_path = '' as $$
  select case slug when 'roulette' then 'Рулетка' when 'blackjack' then 'Блэкджек' when 'crash' then 'Крэш'
    when 'dice' then 'Кости' when 'plinko' then 'Плинко' when 'mines' then 'Мины' when 'horse' then 'Скачки'
    when 'higher_lower' then 'Больше / меньше' when 'businka_slots' then 'Слоты Бусинки' else 'Игра LuzBet' end
$$;

-- Повтор: только сохранённый итог раунда, никаких повторных игровых расчётов.
create or replace function private.tv_show_replay(r public.casino_rounds) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'game', r.game_slug, 'game_name', private.tv_show_game_name(r.game_slug),
    'bet', r.bet_total, 'payout', r.payout, 'net', r.payout - r.bet_total,
    'multiplier', case when r.bet_total > 0 then round(r.payout::numeric / r.bet_total, 2) else 0 end,
    'finished_at', r.finished_at,
    'detail', case r.game_slug
      when 'roulette' then jsonb_build_object('number', r.state->'number', 'color', r.state->'color')
      when 'blackjack' then jsonb_build_object('player', r.state->'hands'->0->'total', 'dealer', r.state->'dealerTotal', 'result', r.state->'hands'->0->'result', 'doubled', r.state->'hands'->0->'doubled')
      when 'crash' then jsonb_build_object('crash', r.state->'crash', 'auto', r.state->'auto')
      when 'dice' then jsonb_build_object('roll', r.state->'roll', 'chance', r.state->'chance', 'direction', r.state->'direction', 'won', r.state->'won')
      when 'plinko' then jsonb_build_object('bucket', r.state->'bucket', 'multiplier', r.state->'multiplier', 'risk', r.state->'risk', 'path', r.state->'path')
      when 'mines' then jsonb_build_object('mines', r.state->'mines', 'opened', jsonb_array_length(coalesce(r.state->'revealed','[]')), 'boom', r.state->>'phase' = 'BOOM')
      when 'higher_lower' then jsonb_build_object('wins', r.state->'wins', 'multiplier', r.state->'multiplier')
      when 'horse' then jsonb_build_object('winner', r.state->'winner', 'picks', (select coalesce(jsonb_agg(l->'h'), '[]') from jsonb_array_elements(coalesce(r.state->'lines','[]')) l))
      when 'businka_slots' then jsonb_build_object('window', r.state->'spins'->0->'window', 'units', r.state->'totalUnits')
      else '{}'::jsonb end)
$$;

create or replace function private.tv_show_breaking(r public.casino_rounds, who text, ss public.tv_show_settings, t timestamptz, test boolean default false)
returns jsonb language plpgsql volatile set search_path = '' as $$
declare net bigint := r.payout - r.bet_total; win boolean := r.payout > r.bet_total; quip text; d int; amount text;
begin
  amount := replace(to_char(abs(net), 'FM999G999G999'), ',', ' ');
  quip := case when win then (array[
      'Бухгалтерия срочно ищет, куда это записать.',
      'Финансовый отдел срочно ищет валидол.',
      'Казино выражает глубокую обеспокоенность и пересчитывает фишки.',
      'Министерство финансового недоумения объявило минуту молчания.',
      'Аналитики строят по этому событию отдельный индекс.',
      'Касса LuzBet ушла пить валерьянку.'])[1 + floor(random() * 6)::int]
    else (array[
      'Виртуальные ЛК отправились в долгий отпуск. Обещали писать.',
      'Касса LuzBet благодарит за щедрый вклад в фонд развития кассы.',
      'Фишки покинули чат. Причины уточняются.',
      'Бухгалтерия выражает соболезнования и тихо открывает шампанское.',
      'Эксперты называют это смелой инвестицией в опыт.',
      'Деньги ушли в репликацию и пока не вернулись.'])[1 + floor(random() * 6)::int] end;
  d := case when test then 90 else ss.breaking_seconds end;
  return jsonb_build_object(
    'id', gen_random_uuid(), 'kind', 'breaking', 'duration', d, 'started_at', t, 'ends_at', t + make_interval(secs => d),
    'round_id', r.id, 'test', test,
    'show', jsonb_build_object('title', 'Срочные новости', 'program', 'breaking', 'intro', 'breaking-news',
      'pose', case when win then 'shocked' else 'emergency' end, 'win', win, 'amount', amount,
      'game_name', private.tv_show_game_name(r.game_slug),
      'headline', case when win then 'Крупный выигрыш: +' else 'Крупный проигрыш: −' end || amount || ' ЛК',
      'parts', jsonb_build_array(case when win then 'В игре «' || private.tv_show_game_name(r.game_slug) || '» выиграно ' || amount || ' ЛК. '
                                   else 'В игре «' || private.tv_show_game_name(r.game_slug) || '» проиграно ' || amount || ' ЛК. ' end || quip),
      'title_seconds', 6, 'part_seconds', d - 6, 'gap_seconds', 0),
    'replay', private.tv_show_replay(r),
    'office', case when ss.show_names and who is not null then jsonb_build_object('name', who) else null end,
    'script', jsonb_build_object('program', 'breaking', 'fiction', false,
      'headline', case when win then 'Крупный выигрыш: +' else 'Крупный проигрыш: −' end || amount || ' ЛК',
      'body', quip, 'ticker', 'Срочно · ' || private.tv_show_game_name(r.game_slug)));
end $$;

create or replace function private.tv_show_close(v jsonb, t timestamptz, res text default 'completed') returns void
language sql security definer set search_path = '' as $$
  update public.tv_broadcast_history set ended_at = t, result = res
  where v is not null and id = (v->>'id')::uuid and ended_at is null
$$;

create or replace function private.tv_show_window(ss public.tv_show_settings, t timestamptz) returns boolean
language sql stable set search_path = '' as $$
  select extract(isodow from t at time zone 'Asia/Nicosia')::int = any(ss.weekdays)
     and extract(hour from t at time zone 'Asia/Nicosia')::int between ss.starts and ss.ends
$$;

-- ── Новый планировщик (заменяет редакционный) ───────────────────────────────
-- Прежние версии сохраняются под другими именами для отката (supabase/rollback/tv_simple_show.sql).
do $$ begin
  if not exists(select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname = 'tv_broadcast_tick_editorial') then
    alter function private.tv_broadcast_tick(timestamptz) rename to tv_broadcast_tick_editorial;
    alter function public.rpc_tv_broadcast_snapshot() rename to rpc_tv_broadcast_snapshot_editorial;
  end if;
end $$;
revoke all on function public.rpc_tv_broadcast_snapshot_editorial() from public, anon, authenticated;

create or replace function private.tv_broadcast_tick(t timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare c public.tv_broadcast_channel; ss public.tv_show_settings; s jsonb; v jsonb; online boolean; due boolean;
  hour_start timestamptz; j public.tv_show_jokes; jid uuid; r public.casino_rounds; who text;
begin
  perform private.tv_editorial_lock();
  select * into c from public.tv_broadcast_channel where id for update;
  select * into ss from public.tv_show_settings where id;
  s := c.settings || jsonb_build_object('show_starts', ss.starts, 'show_ends', ss.ends, 'show_weekdays', to_jsonb(ss.weekdays));
  v := c.current;
  if not c.enabled or c.control in ('stopped','maintenance') then
    return jsonb_build_object('server_time', t, 'version', c.version, 'control', c.control, 'current', null, 'settings', s);
  end if;
  if c.control = 'paused' then
    return jsonb_build_object('server_time', t, 'version', c.version, 'control', c.control, 'current', v, 'settings', s);
  end if;
  -- Кадры старого редакционного движка завершаются сразу.
  if v ? 'lease' or v->>'kind' in ('replay','special') or (v->>'kind' = 'news' and not v ? 'show') then
    perform private.tv_show_close(v, t, 'cancelled'); v := null;
  end if;
  if c.suspended ? 'lease' or (c.suspended is not null and not c.suspended ? 'show') then c.suspended := null; end if;

  online := coalesce(c.public_last_seen_at > t - interval '30 seconds', false)
    or exists(select 1 from public.tv_broadcast_devices where revoked_at is null and expires_at > t and last_seen > t - interval '30 seconds');
  hour_start := date_trunc('hour', t at time zone 'Asia/Nicosia') at time zone 'Asia/Nicosia';

  if v is not null and (v->>'ends_at')::timestamptz <= t then
    perform private.tv_show_close(v, t, 'completed'); v := null;
    if c.suspended is not null then
      v := (c.suspended - 'remaining') || jsonb_build_object('ends_at', t + make_interval(secs => (c.suspended->>'remaining')::int), 'resumed', true);
      update public.tv_broadcast_history set result = 'resumed' where id = (v->>'id')::uuid;
      c.suspended := null;
    end if;
  end if;

  due := online and (
    (ss.auto_show and private.tv_show_window(ss, t) and extract(minute from t at time zone 'Asia/Nicosia') < 15
      and not exists(select 1 from public.tv_broadcast_history h where h.kind = 'news' and h.started_at >= hour_start))
    or (ss.force_at is not null and ss.force_at > t - interval '3 minutes' and ss.force_at <= t
      and not exists(select 1 from public.tv_broadcast_history h where h.kind = 'news' and h.started_at >= ss.force_at)));

  if due and (v is null or v->>'kind' = 'dashboard') then
    select * into j from public.tv_show_jokes where status = 'ready' order by (source = 'ai') desc, created_at limit 1 for update skip locked;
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

  -- Breaking News: крупный завершённый раунд за последние 30 минут, один раз на раунд.
  if online and ss.breaking_enabled and c.suspended is null and v->>'kind' <> 'breaking' and private.tv_show_window(ss, t) then
    select x.* into r from public.casino_rounds x
    where x.status::text = 'finished' and x.finished_at > t - interval '30 minutes' and x.finished_at <= t
      and abs(x.payout - x.bet_total) >= ss.breaking_min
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
  update public.tv_broadcast_channel set current = v, suspended = c.suspended, version = c.version, updated_at = t, last_error = null where id;
  return jsonb_build_object('server_time', t, 'version', c.version, 'control', c.control, 'current', v, 'settings', s);
end $$;

-- Публичный /tv/ получает всё, кроме имени игрока (ключ office).
create or replace function public.rpc_tv_broadcast_snapshot() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb; f jsonb;
begin
  perform private.tv_editorial_lock();
  update public.tv_broadcast_channel set
    current = case when (public_last_seen_at is null or public_last_seen_at < now() - interval '30 seconds') and current->>'kind' = 'dashboard'
      then jsonb_set(current, '{ends_at}', to_jsonb(now())) else current end,
    public_last_seen_at = now() where id;
  v := private.tv_broadcast_tick();
  f := v->'current';
  if f is not null and f <> 'null'::jsonb then
    select coalesce(jsonb_object_agg(key, value), '{}') into f from jsonb_each(f)
    where key in ('id','kind','duration','started_at','ends_at','resumed','page','page_offset','page_seconds','show','script','replay','test');
  end if;
  return jsonb_build_object('server_time', v->'server_time', 'version', v->'version', 'control', v->'control', 'settings', v->'settings', 'current', f);
end $$;

-- ── Пульт ───────────────────────────────────────────────────────────────────

create or replace function public.rpc_tv_show(p_action text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.profiles; ss public.tv_show_settings; c public.tv_broadcast_channel; r public.casino_rounds; who text; v jsonb; res jsonb;
begin
  me := private.require_staff('admin');
  if p_action = 'status' then
    select * into ss from public.tv_show_settings where id;
    select * into c from public.tv_broadcast_channel where id;
    return jsonb_build_object(
      'settings', (to_jsonb(ss) - 'id' - 'tv_password_hash') || jsonb_build_object('tv_password_set', ss.tv_password_hash is not null),
      'channel', jsonb_build_object('enabled', c.enabled, 'control', c.control, 'version', c.version,
        'current', case when c.current is null then null else jsonb_build_object('kind', c.current->>'kind', 'started_at', c.current->'started_at',
          'ends_at', c.current->'ends_at', 'title', c.current->'show'->>'title', 'headline', c.current->'show'->>'headline') end,
        'tv_online', exists(select 1 from public.tv_broadcast_devices where revoked_at is null and last_seen > now() - interval '40 seconds'),
        'public_online', coalesce(c.public_last_seen_at > now() - interval '40 seconds', false)),
      'stock', jsonb_build_object('ai', (select count(*) from public.tv_show_jokes where status = 'ready' and source = 'ai'),
        'library', (select count(*) from public.tv_universe_nodes where kind = 'lore' and data->>'editorial_kind' = 'fallback' and status = 'active')),
      'spent_today', (select coalesce(sum(cost), 0) from public.tv_show_log where at >= date_trunc('day', now() at time zone 'Asia/Nicosia') at time zone 'Asia/Nicosia'),
      'jokes', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]') from (
        select id, created_at, source, show_title, headline, parts, status, aired_at, cost from public.tv_show_jokes
        where status <> 'rejected' and (source = 'ai' or status = 'aired') order by created_at desc limit 15) x),
      'log', (select coalesce(jsonb_agg(x order by x.at desc), '[]') from (select at, ok, model, cost, error from public.tv_show_log order by at desc limit 8) x));
  elsif p_action = 'save' then
    update public.tv_show_settings set
      auto_show = coalesce((p->>'auto_show')::boolean, auto_show),
      auto_generate = coalesce((p->>'auto_generate')::boolean, auto_generate),
      model = coalesce(nullif(p->>'model', ''), model),
      model_name = coalesce(nullif(p->>'model_name', ''), model_name),
      input_price = coalesce((p->>'input_price')::numeric, input_price),
      output_price = coalesce((p->>'output_price')::numeric, output_price),
      style = coalesce(p->>'style', style),
      starts = coalesce((p->>'starts')::int, starts),
      ends = coalesce((p->>'ends')::int, ends),
      weekdays = coalesce((select array_agg(x::int) from jsonb_array_elements_text(p->'weekdays') x), weekdays),
      breaking_enabled = coalesce((p->>'breaking_enabled')::boolean, breaking_enabled),
      breaking_min = coalesce((p->>'breaking_min')::bigint, breaking_min),
      show_names = coalesce((p->>'show_names')::boolean, show_names),
      daily_budget = coalesce((p->>'daily_budget')::numeric, daily_budget),
      version = version + 1, updated_at = now()
    where id;
    return public.rpc_tv_show('status', '{}');
  elsif p_action = 'power' then
    update public.tv_broadcast_channel set enabled = true,
      control = case when (p->>'on')::boolean then 'running' else 'stopped' end,
      current = case when (p->>'on')::boolean then current else null end,
      suspended = case when (p->>'on')::boolean then suspended else null end,
      owner_id = coalesce(owner_id, me.id), version = version + 1, updated_at = now() where id;
    perform private.tv_broadcast_tick();
    return public.rpc_tv_show('status', '{}');
  elsif p_action = 'show_now' then
    update public.tv_show_settings set force_at = now() where id;
    update public.tv_broadcast_channel set current = case when current->>'kind' = 'news' then jsonb_set(current, '{ends_at}', to_jsonb(now())) else current end where id;
    perform private.tv_broadcast_tick();
    return public.rpc_tv_show('status', '{}');
  elsif p_action = 'breaking_test' then
    select * into ss from public.tv_show_settings where id;
    select x.* into r from public.casino_rounds x where x.status::text = 'finished' and x.finished_at > now() - interval '60 days'
      order by abs(x.payout - x.bet_total) desc, x.finished_at desc limit 1;
    if r.id is null then raise exception 'no_rounds'; end if;
    select coalesce(nullif(trim(display_name), ''), username::text) into who from public.profiles where id = r.user_id;
    perform private.tv_editorial_lock();
    select * into c from public.tv_broadcast_channel where id for update;
    if c.current->>'kind' = 'breaking' then raise exception 'breaking_active'; end if;
    v := private.tv_show_breaking(r, who, ss, now(), true);
    insert into public.tv_broadcast_history(id, kind, source, started_at, duration_seconds, result)
    values ((v->>'id')::uuid, 'breaking', 'test', now(), 90, 'started');
    update public.tv_broadcast_channel set
      suspended = case when current->>'kind' = 'news' and suspended is null
        then current || jsonb_build_object('remaining', greatest(1, ceil(extract(epoch from (current->>'ends_at')::timestamptz - now()))::int)) else suspended end,
      current = v, version = version + 1, updated_at = now() where id;
    return public.rpc_tv_show('status', '{}');
  elsif p_action = 'reject' then
    update public.tv_show_jokes set status = 'rejected' where id = (p->>'id')::uuid and status = 'ready';
    return public.rpc_tv_show('status', '{}');
  elsif p_action = 'tv_password' then
    if length(coalesce(p->>'password', '')) < 6 then raise exception 'password_too_short'; end if;
    update public.tv_show_settings set tv_password_hash = extensions.crypt(p->>'password', extensions.gen_salt('bf')), updated_at = now() where id;
    return public.rpc_tv_show('status', '{}');
  elsif p_action = 'auth' then
    return jsonb_build_object('ok', true);
  end if;
  raise exception 'unknown_action';
end $$;

-- ── Генерация (вызывается только edge function с service_role) ─────────────

create or replace function public.svc_tv_show_context() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'settings', (select to_jsonb(s) - 'tv_password_hash' from public.tv_show_settings s where id),
    'topic', (select jsonb_build_object('name', name, 'body', body) from public.tv_universe_nodes
              where kind = 'lore' and data->>'editorial_kind' = 'topic' and status = 'active'
                and not private.tv_show_has_cat(name || ' ' || coalesce(body, '')) order by random() limit 1),
    'style', (select name from public.tv_universe_nodes where kind = 'lore' and data->>'editorial_kind' = 'humor_style' and status = 'active' order by random() limit 1),
    'guest', (select jsonb_build_object('name', name, 'body', body) from public.tv_universe_nodes
              where kind in ('character','organization') and status = 'active' and random() < 0.5
                and not private.tv_show_has_cat(name || ' ' || coalesce(body, '')) order by random() limit 1),
    'recent', (select coalesce(jsonb_agg(headline), '[]') from (select headline from public.tv_show_jokes where source = 'ai' order by created_at desc limit 25) x),
    'stock', (select count(*) from public.tv_show_jokes where status = 'ready' and source = 'ai'),
    'spent_today', (select coalesce(sum(cost), 0) from public.tv_show_log where at >= date_trunc('day', now() at time zone 'Asia/Nicosia') at time zone 'Asia/Nicosia'),
    'recent_attempts', (select count(*) from public.tv_show_log where at > now() - interval '2 minutes'))
$$;

-- Автоматическая проверка и одобрение. Возвращает {ok, id} или {ok:false, error}.
create or replace function public.svc_tv_show_ingest(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare parts text[]; title text := trim(coalesce(p->>'show_title', '')); head text := trim(coalesce(p->>'headline', ''));
  prog text := coalesce(p->>'program', 'news'); err text; jid uuid; norm text; x text;
begin
  select coalesce(array_agg(trim(e) order by n), '{}') into parts
  from jsonb_array_elements_text(case when jsonb_typeof(p->'parts') = 'array' then p->'parts' else '[]' end) with ordinality as t(e, n)
  where length(trim(e)) > 0;
  if prog not in ('news','times','finance','science','weather','investigation','court','shopping','awards','sport','evening') then prog := 'news'; end if;
  norm := private.tv_show_norm(array_to_string(parts, ' '));
  if length(title) < 2 or length(title) > 34 then err := 'Название шоу: 2–34 символа';
  elsif length(head) < 3 or length(head) > 65 then err := 'Заголовок: 3–65 символов';
  elsif cardinality(parts) < 1 or cardinality(parts) > 3 then err := 'Нужно 1–3 части';
  elsif exists(select 1 from unnest(parts) q where length(q) < 15 or length(q) > 170) then err := 'Каждая часть: 15–170 символов';
  elsif (title || ' ' || head || ' ' || array_to_string(parts, ' ')) ~ '[^[:space:]]{31}' then err := 'Слишком длинное слово';
  elsif private.tv_show_has_cat(title || ' ' || head || ' ' || array_to_string(parts, ' ')) then err := 'Про кошек пока не шутим';
  elsif cardinality(private.tv_universe_detect_mentions(title || ' ' || head || ' ' || array_to_string(parts, ' '))) > 0 then err := 'Упомянут сотрудник';
  elsif exists(select 1 from public.tv_show_jokes j where j.status <> 'rejected' and j.created_at > now() - interval '60 days'
               and (j.normalized = norm or private.tv_universe_similarity(j.normalized, norm) >= 0.6)) then err := 'Повтор уже показанной шутки';
  end if;
  if err is null then
    insert into public.tv_show_jokes(source, show_title, program, headline, parts, normalized, model, cost)
    values ('ai', title, prog, head, parts, norm, left(p->>'model', 120), nullif(p->>'cost', '')::numeric) returning id into jid;
  end if;
  insert into public.tv_show_log(ok, model, cost, error, joke_id)
  values (err is null, left(p->>'model', 120), coalesce(nullif(p->>'cost', '')::numeric, 0), err, jid);
  return case when err is null then jsonb_build_object('ok', true, 'id', jid) else jsonb_build_object('ok', false, 'error', err) end;
end $$;

create or replace function public.svc_tv_show_fail(p_model text, p_cost numeric, p_error text) returns void
language sql security definer set search_path = '' as $$
  insert into public.tv_show_log(ok, model, cost, error) values (false, left(p_model, 120), coalesce(p_cost, 0), left(p_error, 200))
$$;


-- Вход телевизора по одному паролю: обмен на ограниченный токен устройства (как у штатного подключения).
create or replace function public.svc_tv_password_login(p_password text, p_installation uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare h text; owner uuid; tok text;
begin
  if (select count(*) from public.tv_show_login_attempts where not ok and at > now() - interval '10 minutes') >= 10 then
    return jsonb_build_object('ok', false, 'error', 'too_many_attempts');
  end if;
  select tv_password_hash into h from public.tv_show_settings where id;
  if h is null or p_password is null or length(p_password) > 200 or extensions.crypt(p_password, h) <> h then
    insert into public.tv_show_login_attempts(ok) values (false);
    return jsonb_build_object('ok', false, 'error', 'invalid_password');
  end if;
  insert into public.tv_show_login_attempts(ok) values (true);
  select coalesce(c.owner_id, (select id from public.profiles where role = 'owner' and status = 'active' order by created_at limit 1))
    into owner from public.tv_broadcast_channel c where id;
  if p_installation is not null then
    update public.tv_broadcast_devices set revoked_at = now() where installation_id = p_installation and revoked_at is null and bound_user is null;
  end if;
  tok := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.tv_broadcast_devices(name, token_hash, created_by, expires_at, installation_id)
  values ('Телевизор (по паролю)', encode(extensions.digest(tok, 'sha256'), 'hex'), owner, now() + interval '3650 days', p_installation);
  return jsonb_build_object('ok', true, 'token', tok);
end $$;
revoke all on function public.svc_tv_password_login(text, uuid) from public, anon, authenticated;
grant execute on function public.svc_tv_password_login(text, uuid) to service_role;

-- Cron: пополняет запас AI-шуток, только если он меньше цели и бюджет не исчерпан.
create or replace function public.tv_show_cron() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare ss public.tv_show_settings; token text; spent numeric; rid bigint;
begin
  select * into ss from public.tv_show_settings where id;
  if not ss.auto_generate then return jsonb_build_object('skipped', 'off'); end if;
  if (select count(*) from public.tv_show_jokes where status = 'ready' and source = 'ai') >= ss.stock_target then return jsonb_build_object('skipped', 'stock'); end if;
  select coalesce(sum(cost), 0) into spent from public.tv_show_log where at >= date_trunc('day', now() at time zone 'Asia/Nicosia') at time zone 'Asia/Nicosia';
  if spent >= ss.daily_budget then return jsonb_build_object('skipped', 'budget'); end if;
  if (select count(*) from public.tv_show_log where at > now() - interval '1 hour' and not ok) >= 6 then return jsonb_build_object('skipped', 'errors'); end if;
  select decrypted_secret into token from vault.decrypted_secrets where name = 'tv_editorial_worker_token';
  select net.http_post(url := 'https://kdsowktuirtkxnmtyoaz.supabase.co/functions/v1/tv-show',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-tv-show-worker', token),
    body := '{"action":"refill","payload":{}}', timeout_milliseconds := 60000) into rid;
  return jsonb_build_object('requested', rid);
end $$;

revoke all on function public.rpc_tv_broadcast_snapshot() from public, anon, authenticated;
grant execute on function public.rpc_tv_broadcast_snapshot() to service_role;
revoke all on function private.tv_broadcast_tick(timestamptz) from public, anon, authenticated;
grant all on public.tv_show_settings, public.tv_show_jokes, public.tv_show_log to service_role;
grant all on sequence public.tv_show_log_id_seq to service_role;
revoke all on function public.rpc_tv_show(text, jsonb) from public, anon;
grant execute on function public.rpc_tv_show(text, jsonb) to authenticated;
revoke all on function public.svc_tv_show_context() from public, anon, authenticated;
revoke all on function public.svc_tv_show_ingest(jsonb) from public, anon, authenticated;
revoke all on function public.svc_tv_show_fail(text, numeric, text) from public, anon, authenticated;
revoke all on function public.tv_show_cron() from public, anon, authenticated;
grant execute on function public.svc_tv_show_context(), public.svc_tv_show_ingest(jsonb), public.svc_tv_show_fail(text, numeric, text) to service_role;
revoke all on function private.tv_show_from_library(), private.tv_show_close(jsonb, timestamptz, text) from public, anon, authenticated;

-- Старая редакционная генерация больше не нужна в эфире: оставляем данные, отключаем её cron.
do $$ begin
  perform cron.unschedule(jobid) from cron.job where jobname in ('luzbet-tv-ai-editorial', 'luzbet-tv-editorial-queue', 'luzbet-tv-show');
  perform cron.schedule('luzbet-tv-show', '*/5 * * * *', 'select public.tv_show_cron();');
end $$;

-- Эфир всегда включён; канал работает по расписанию шоу.
update public.tv_broadcast_channel set enabled = true, control = case when control = 'maintenance' then 'running' else control end,
  settings = settings || '{"event_min":2000}'::jsonb where id;
