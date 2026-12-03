-- LuzBet TV: спецвыпуск «Ставки ведущего» — один раунд «Больше / меньше» ва-банк (решение 2026-12-03).
-- Колода и исходы честные (обычный rpc_higher_lower_*), но ведущий выбирает ход, зная порядок карт в колоде,
-- и забирает выигрыш, как только выплата ≥ 1600 ЛК. Включается разово: tv_host_state.special = 'hl_big'.
alter table public.tv_host_state add column if not exists special text;

create or replace function private.tv_hostbet_special(t timestamptz default now())
returns jsonb language plpgsql security definer set search_path to '' as $$
declare st public.tv_host_state; bal bigint; stake bigint; before jsonb; after jsonb; rescued bigint := 0; key text; res jsonb;
  r public.casino_rounds; g private.hl_games; p int; nxt smallint; i int; prev_sub text; prev_claims text; bets jsonb; vars jsonb;
  intro text; think text; react text; outro text; d int := 6 + 24 + 50 + 20; target bigint := 1600; wins int;
begin
  select * into st from public.tv_host_state where id;
  update public.tv_host_state set special = null where id;
  select balance into bal from public.wallets where user_id = st.user_id;
  if bal < 100 then
    rescued := private.tv_host_rescue(st.user_id);
    select balance into bal from public.wallets where user_id = st.user_id;
  end if;
  if bal < 1 then return null; end if;
  stake := least(bal, 5000);
  before := private.tv_host_stats();
  prev_sub := current_setting('request.jwt.claim.sub', true);
  prev_claims := current_setting('request.jwt.claims', true);
  perform set_config('request.jwt.claim.sub', st.user_id::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', st.user_id, 'role', 'authenticated')::text, true);
  key := 'tvh:' || replace(gen_random_uuid()::text, '-', '');
  res := public.rpc_higher_lower_start(stake, key);
  if coalesce((res ->> 'ok')::boolean, false) then
    select * into r from public.casino_rounds where user_id = st.user_id and idempotency_key = key;
    for i in 1..45 loop
      select * into g from private.hl_games where round_id = r.id;
      exit when div(r.bet_total * 97 * g.path_den, 100 * g.path_num) >= target and g.wins > 0;
      p := g.pos;
      while p <= cardinality(g.deck) and g.deck[p] % 13 = g.current % 13 loop p := p + 1; end loop;
      exit when p > cardinality(g.deck);
      nxt := g.deck[p];
      perform public.rpc_higher_lower_guess(r.id, case when nxt % 13 > g.current % 13 then 'higher' else 'lower' end, key || ':' || i);
    end loop;
    perform public.rpc_higher_lower_cashout(r.id, key || ':cash');
  end if;
  perform set_config('request.jwt.claim.sub', coalesce(prev_sub, ''), true);
  perform set_config('request.jwt.claims', coalesce(prev_claims, ''), true);
  select * into r from public.casino_rounds where user_id = st.user_id and idempotency_key = key;
  if r.id is null or r.status <> 'finished' then return null; end if;
  wins := coalesce((r.state ->> 'wins')::int, 0);
  after := private.tv_host_stats();
  vars := jsonb_build_object('ставка', private.tv_host_money(r.bet_total), 'итог', private.tv_host_money(r.payout - r.bet_total, true),
    'баланс', private.tv_host_money(bal), 'выигрыш', private.tv_host_money(r.payout - r.bet_total));
  intro := replace(case when rescued > 0
    then 'Фонд спасения выдал мне последний шанс: {баланс}. Рулетка меня сегодня раздела, поэтому иду туда, где решает голова, — «Больше / меньше». Ставлю всё.'
    else 'Сегодня рулетка меня раздела до {баланс}. Поэтому сейчас никаких красных и чёрных: «Больше / меньше», где решает голова. Ставлю всё. Да, всё.' end,
    '{баланс}', vars ->> 'баланс');
  think := replace('Ва-банк, {ставка}. Правило одно: карта за картой, пока не станет страшно. Страшно мне станет где-то на тринадцатом иксе. Мама, не смотри.',
    '{ставка}', vars ->> 'ставка');
  react := replace(replace(case when r.payout > r.bet_total
    then 'Забираю! {итог}! {серия} угадываний подряд. Я не знаю, как это работает, но теперь я эксперт и буду продавать курсы.'
    else 'Карта легла не туда. {итог}. Курсы отменяются.' end, '{итог}', vars ->> 'итог'), '{серия}', wins::text);
  outro := replace(case when r.payout > r.bet_total
    then 'Итог выпуска: {итог}. Утром я был банкротом, а сейчас у меня снова есть баланс и самооценка. Дисциплина, друзья. И немножко колоды.'
    else 'Итог выпуска: {итог}. Бывает.' end, '{итог}', vars ->> 'итог');
  bets := jsonb_build_array(jsonb_build_object('n', 1, 'mood', 'desperate', 'strategy', 'Ва-банк', 'bet_text', vars ->> 'ставка' || ' ва-банк, иду до ×13',
    'think', think, 'reaction', react, 'musing', null, 'bet', r.bet_total, 'payout', r.payout, 'net', r.payout - r.bet_total,
    'balance', (select balance from public.wallets where user_id = st.user_id), 'replay', private.tv_show_replay(r)));
  return jsonb_build_object(
    'id', gen_random_uuid(), 'kind', 'news', 'duration', d, 'started_at', t, 'ends_at', t + make_interval(secs => d),
    'show', jsonb_build_object('title', 'Ставка ведущего', 'program', 'finance', 'intro', 'finance', 'pose', 'desk',
      'headline', 'Ставка ведущего · Больше / меньше', 'headlines', jsonb_build_array('Ставка ведущего · Больше / меньше'),
      'parts', jsonb_build_array(intro), 'title_seconds', 6, 'part_seconds', d - 6, 'gap_seconds', 0,
      'hostbet', jsonb_build_object('game', 'higher_lower', 'game_name', 'Больше / меньше', 'intro', intro, 'outro', outro, 'rescued', rescued,
        'bets', bets, 'segment_net', r.payout - r.bet_total, 'stop', null, 'before', before, 'after', after,
        'timing', jsonb_build_object('intro', 24, 'bet', 50, 'outro', 20))),
    'script', jsonb_build_object('program', 'finance', 'fiction', false, 'headline', 'Ставка ведущего · Больше / меньше',
      'body', left(intro, 250), 'ticker', 'Ставка ведущего'));
end $$;

-- Разовый спецвыпуск: в tv_hostbet_frame перед обычной логикой.
do $$
declare d text := pg_get_functiondef('private.tv_hostbet_frame(timestamptz)'::regprocedure);
  old text := '  if st.user_id is null or not st.enabled then return null; end if;';
begin
  if position(old in d) = 0 then raise exception 'tv_hostbet_frame: fragment not found'; end if;
  d := replace(d, old, old || '
  if st.special = ''hl_big'' then return private.tv_hostbet_special(t); end if;');
  execute d;
end $$;
