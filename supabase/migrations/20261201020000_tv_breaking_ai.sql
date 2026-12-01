-- Срочные новости: смешная фраза от нейросети из заранее готового запаса.
-- Запас пополняет cron-воркер tv-show (вместе с шутками ведущего): по 10 неиспользованных фраз
-- на каждую игру отдельно для выигрыша и проигрыша. Каждая фраза выходит в эфир один раз.
-- Кончился запас — подстрахуют прежние заготовки. Сумма и игра в тексте — всегда из базы.

create table if not exists public.tv_show_breaking_lines (
  id bigserial primary key,
  game text not null,
  win boolean not null,
  line text not null check (char_length(line) between 10 and 180),
  model text,
  created_at timestamptz not null default now(),
  used_at timestamptz
);
create unique index if not exists tv_show_breaking_lines_uniq on public.tv_show_breaking_lines(lower(line));
create index if not exists tv_show_breaking_lines_ready on public.tv_show_breaking_lines(game, win) where used_at is null;
alter table public.tv_show_breaking_lines enable row level security;
revoke all on public.tv_show_breaking_lines from anon, authenticated;

-- Без кошек в эфире (временно): «Слоты Бусинки» → «Слоты».
create or replace function private.tv_show_game_name(slug text) returns text
language sql immutable set search_path = '' as $$
  select case slug when 'roulette' then 'Рулетка' when 'blackjack' then 'Блэкджек' when 'crash' then 'Крэш'
    when 'dice' then 'Кости' when 'plinko' then 'Плинко' when 'mines' then 'Мины' when 'horse' then 'Скачки'
    when 'higher_lower' then 'Больше / меньше' when 'businka_slots' then 'Слоты' else 'Игра LuzBet' end
$$;

create or replace function private.tv_breaking_take(p_game text, p_win boolean) returns text
language sql volatile security definer set search_path = '' as $$
  update public.tv_show_breaking_lines set used_at = now()
  where id = (select id from public.tv_show_breaking_lines
              where game = p_game and win = p_win and used_at is null
              order by random() limit 1 for update skip locked)
  returning line
$$;

create or replace function private.tv_show_breaking(r public.casino_rounds, who text, ss public.tv_show_settings, t timestamptz, test boolean default false)
returns jsonb language plpgsql volatile set search_path = '' as $$
declare net bigint := r.payout - r.bet_total; win boolean := r.payout > r.bet_total; quip text; d int; amount text;
begin
  amount := replace(to_char(abs(net), 'FM999G999G999'), ',', ' ');
  quip := private.tv_breaking_take(r.game_slug, win);
  if quip is null then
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
  end if;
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

-- Что пополнить: игры/исходы, где запас меньше 10, плюс недавние фразы, чтобы не повторяться.
create or replace function public.svc_tv_breaking_context() returns jsonb
language sql stable security definer set search_path = '' as $$
  with g(slug) as (values ('roulette'),('blackjack'),('crash'),('dice'),('plinko'),('mines'),('horse'),('higher_lower'),('businka_slots')),
  need as (
    select g.slug, w.win, (select count(*) from public.tv_show_breaking_lines l where l.game = g.slug and l.win = w.win and l.used_at is null) have
    from g cross join (values (true),(false)) w(win))
  select jsonb_build_object(
    'settings', (select jsonb_build_object('model', model, 'input_price', input_price, 'output_price', output_price,
                   'daily_budget', daily_budget, 'auto_generate', auto_generate) from public.tv_show_settings where id),
    'spent_today', (select coalesce(sum(cost), 0) from public.tv_show_log where at >= date_trunc('day', now() at time zone 'Asia/Nicosia') at time zone 'Asia/Nicosia'),
    'need', coalesce((select jsonb_agg(jsonb_build_object('game', slug, 'name', private.tv_show_game_name(slug), 'win', win, 'have', have) order by have, random())
                      from need where have < 10), '[]'::jsonb),
    'recent', coalesce((select jsonb_agg(line) from (select line from public.tv_show_breaking_lines order by id desc limit 60) x), '[]'::jsonb))
$$;

-- Запись фраз: автопроверка длины, кошек, повторов и игры.
create or replace function public.svc_tv_breaking_ingest(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare x jsonb; n int := 0; line text; g text;
begin
  for x in select * from jsonb_array_elements(coalesce(p->'lines', '[]'::jsonb)) loop
    line := regexp_replace(trim(coalesce(x->>'text', '')), '\s+', ' ', 'g');
    g := x->>'game';
    continue when g not in ('roulette','blackjack','crash','dice','plinko','mines','horse','higher_lower','businka_slots');
    continue when char_length(line) not between 10 and 180 or private.tv_show_has_cat(line) or line ~ '\d{3}';
    insert into public.tv_show_breaking_lines(game, win, line, model)
    values (g, coalesce((x->>'win')::boolean, true), line, left(p->>'model', 120))
    on conflict do nothing;
    if found then n := n + 1; end if;
  end loop;
  insert into public.tv_show_log(ok, model, cost, error)
  values (true, left(p->>'model', 120), coalesce((p->>'cost')::numeric, 0), 'breaking_lines: ' || n);
  return jsonb_build_object('ok', true, 'added', n);
end $$;

revoke all on function private.tv_breaking_take(text, boolean) from public, anon, authenticated;
revoke all on function public.svc_tv_breaking_context(), public.svc_tv_breaking_ingest(jsonb) from public, anon, authenticated;
grant execute on function public.svc_tv_breaking_context(), public.svc_tv_breaking_ingest(jsonb) to service_role;

-- Cron зовёт воркер, если не хватает шуток ведущего ИЛИ фраз для срочных новостей.
create or replace function public.tv_show_cron() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare ss public.tv_show_settings; token text; spent numeric; rid bigint;
begin
  select * into ss from public.tv_show_settings where id;
  if not ss.auto_generate then return jsonb_build_object('skipped', 'off'); end if;
  if (select count(*) from public.tv_show_jokes where status = 'ready' and source = 'ai') >= ss.stock_target
     and jsonb_array_length(public.svc_tv_breaking_context()->'need') = 0 then
    return jsonb_build_object('skipped', 'stock');
  end if;
  select coalesce(sum(cost), 0) into spent from public.tv_show_log where at >= date_trunc('day', now() at time zone 'Asia/Nicosia') at time zone 'Asia/Nicosia';
  if spent >= ss.daily_budget then return jsonb_build_object('skipped', 'budget'); end if;
  if (select count(*) from public.tv_show_log where at > now() - interval '1 hour' and not ok) >= 6 then return jsonb_build_object('skipped', 'errors'); end if;
  select decrypted_secret into token from vault.decrypted_secrets where name = 'tv_editorial_worker_token';
  select net.http_post(url := 'https://kdsowktuirtkxnmtyoaz.supabase.co/functions/v1/tv-show',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-tv-show-worker', token),
    body := '{"action":"refill","payload":{}}', timeout_milliseconds := 60000) into rid;
  return jsonb_build_object('requested', rid);
end $$;
revoke all on function public.tv_show_cron() from public, anon, authenticated;
