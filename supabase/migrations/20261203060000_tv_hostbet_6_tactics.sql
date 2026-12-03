-- LuzBet TV: «Ставка ведущего». Часть 6: тактика.
-- • Блэкджек по базовой стратегии (вместо «добираю до 17»): с объяснением хода в эфире.
-- • Дисциплина выпуска: забрать прибыль при +30% банка, стоп при −50%.
-- Ход ведущего в блэкджеке по базовой стратегии + короткое объяснение для эфира.
create or replace function private.tv_host_bj_move(st jsonb)
returns jsonb language plpgsql immutable set search_path to '' as $$
declare h jsonb; cs smallint[]; up int; t int; soft boolean; p int; cd boolean; cp boolean; a text; upn text; why text;
begin
  h := st -> 'hands' -> coalesce((st ->> 'active')::int, 0);
  cs := private.bj_cards(h);
  up := least((st -> 'dealer' ->> 0)::int % 13 + 1, 10); if up = 1 then up := 11; end if;
  upn := case up when 11 then 'туза' when 10 then 'десятки' else up::text end;
  cd := coalesce(st -> 'allowed', '[]') ? 'double';
  cp := coalesce(st -> 'allowed', '[]') ? 'split';
  t := private.bj_total(cs); soft := private.bj_soft(cs);
  if cp then
    p := private.bj_val(cs[1]);
    if p = 1 or p = 8 or (p = 9 and up not in (7, 10, 11)) or (p in (2, 3, 7) and up <= 7) or (p = 6 and up <= 6) or (p = 4 and up in (5, 6)) then
      a := 'split';
      why := case when p = 1 then 'пара тузов — делю всегда'
                  when p = 8 then 'пара восьмёрок — делю всегда, 16 хуже некуда'
                  else 'пара по ' || p || ' против ' || upn || ' — делю' end;
    end if;
  end if;
  if a is null and soft then
    if t >= 19 then a := 'stand';
    elsif t = 18 then a := case when up between 3 and 6 and cd then 'double' when up in (2, 7, 8) or up between 3 and 6 then 'stand' else 'hit' end;
    elsif t = 17 then a := case when up between 3 and 6 and cd then 'double' else 'hit' end;
    elsif t in (15, 16) then a := case when up between 4 and 6 and cd then 'double' else 'hit' end;
    else a := case when up in (5, 6) and cd then 'double' else 'hit' end;
    end if;
    why := 'мягкие ' || t || ' против ' || upn || ' — ' || case a when 'double' then 'удваиваю' when 'stand' then 'стою' else 'беру' end;
  elsif a is null then
    a := case when t >= 17 then 'stand'
              when t >= 13 then case when up <= 6 then 'stand' else 'hit' end
              when t = 12 then case when up between 4 and 6 then 'stand' else 'hit' end
              when t = 11 then case when up <= 10 and cd then 'double' else 'hit' end
              when t = 10 then case when up <= 9 and cd then 'double' else 'hit' end
              when t = 9 then case when up between 3 and 6 and cd then 'double' else 'hit' end
              else 'hit' end;
    why := t || ' против ' || upn || ' — ' || case a when 'double' then 'удваиваю' when 'stand' then 'стою' else 'беру' end;
  end if;
  if a = 'double' and not cd then a := 'hit'; end if;
  return jsonb_build_object('a', a, 'why', why);
end $$;

create or replace function private.tv_host_play(p_user uuid, p_game text, p_mood text, p_stake bigint)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare res jsonb; r public.casino_rounds; g private.crash_games; key text; bets jsonb; txt text; auto numeric; chance int; dir text;
  risk text; h int; hname text; tot int; target int; act text; i int; mv jsonb; why text; prev_sub text; prev_claims text; last_num int; color text;
begin
  prev_sub := current_setting('request.jwt.claim.sub', true);
  prev_claims := current_setting('request.jwt.claims', true);
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  key := 'tvh:' || replace(gen_random_uuid()::text, '-', '');
  begin
    case p_game
    when 'roulette' then
      if p_mood = 'desperate' then
        bets := jsonb_build_array(jsonb_build_object('t', 'straight', 'n', jsonb_build_array(17), 'a', p_stake));
        txt := '{ставка} на 17 — день рождения тимлида';
      elsif p_mood = 'cocky' then
        bets := jsonb_build_array(jsonb_build_object('t', 'dozen', 'v', '3', 'a', p_stake));
        txt := '{ставка} на третью дюжину';
      elsif p_mood = 'tilt' then
        bets := jsonb_build_array(jsonb_build_object('t', 'color', 'v', 'red', 'a', p_stake));
        txt := '{ставка} на красное';
      else
        select (state ->> 'number')::int into last_num from public.casino_rounds
         where user_id = p_user and game_slug = 'roulette' and status = 'finished' order by finished_at desc limit 1;
        color := case when last_num is not null and last_num = any(private.roulette_red()) then 'black' else 'red' end;
        bets := jsonb_build_array(jsonb_build_object('t', 'color', 'v', color, 'a', p_stake));
        txt := '{ставка} на ' || case when color = 'red' then 'красное' else 'чёрное' end;
      end if;
      res := public.rpc_roulette_spin(bets, key);
    when 'crash' then
      auto := case p_mood when 'cocky' then 3 when 'tilt' then 1.5 when 'desperate' then 10 else 2 end;
      txt := '{ставка}, автовыход на ×' || replace(auto::text, '.', ',');
      res := public.rpc_crash_start(p_stake, auto, key);
    when 'dice' then
      select c, d into chance, dir from (values ('calm', 50, 'over'), ('cocky', 30, 'under'), ('tilt', 66, 'under'), ('desperate', 10, 'over')) v(m, c, d) where m = p_mood;
      txt := '{ставка}: выпадет ' || case when dir = 'over' then 'больше ' || (100 - chance) else 'меньше ' || chance end;
      res := public.rpc_dice_roll(p_stake, chance, dir, key);
    when 'plinko' then
      risk := case p_mood when 'calm' then 'low' when 'desperate' then 'high' else 'medium' end;
      txt := '{ставка}, риск ' || case risk when 'low' then 'низкий' when 'medium' then 'средний' else 'высокий' end;
      res := public.rpc_plinko_drop(p_stake, risk, key);
    when 'horse' then
      h := case p_mood when 'cocky' then 4 when 'tilt' then 5 when 'desperate' then 7 else 0 end;
      select rules -> 'horses' -> h ->> 'name' into hname from public.game_rule_versions where game_slug = 'horse' and is_current;
      txt := '{ставка} на «' || coalesce(hname, 'лошадь №' || (h + 1)) || '»';
      res := public.rpc_horse_bet(jsonb_build_array(jsonb_build_object('h', h, 'a', p_stake)), key);
    when 'blackjack' then
      -- Базовая стратегия (S17, дабл после сплита, без сдачи): лучший способ играть в блэкджек без подсчёта карт.
      res := public.rpc_blackjack_start(p_stake, key);
      if coalesce((res ->> 'ok')::boolean, false) then
        for i in 1..12 loop
          select * into r from public.casino_rounds where user_id = p_user and idempotency_key = key;
          exit when r.status <> 'active';
          mv := private.tv_host_bj_move(r.state);
          if why is null then why := mv ->> 'why'; end if;
          perform public.rpc_blackjack_action(r.id, mv ->> 'a', key || ':' || i);
        end loop;
      end if;
      select * into r from public.casino_rounds where user_id = p_user and idempotency_key = key;
      txt := '{ставка}: ' || coalesce(why, case when (r.state -> 'hands' -> 0 ->> 'result') = 'blackjack' then 'блэкджек с раздачи' else 'дилер открылся сразу' end);
    else
      res := jsonb_build_object('ok', false, 'error', 'unknown_game');
    end case;
  exception when others then
    perform set_config('request.jwt.claim.sub', coalesce(prev_sub, ''), true);
    perform set_config('request.jwt.claims', coalesce(prev_claims, ''), true);
    return jsonb_build_object('ok', false, 'error', sqlerrm);
  end;
  perform set_config('request.jwt.claim.sub', coalesce(prev_sub, ''), true);
  perform set_config('request.jwt.claims', coalesce(prev_claims, ''), true);
  if not coalesce((res ->> 'ok')::boolean, false) then return jsonb_build_object('ok', false, 'error', coalesce(res ->> 'error', res::text)); end if;
  select * into r from public.casino_rounds where user_id = p_user and idempotency_key = key;
  -- Крэш ведущего не ждём по часам: исход уже определён точкой краша, считаем его так же, как crash_settle.
  if r.game_slug = 'crash' and r.status = 'active' then
    select * into g from private.crash_games where round_id = r.id for update;
    if g.auto_x100 <= g.crash_x100 then
      r := private.finish_round(r.id, div(r.bet_total * g.auto_x100, 100)::bigint,
        jsonb_build_object('phase', 'CASHED', 'auto', g.auto_x100 / 100.0, 'cashout', g.auto_x100 / 100.0, 'crash', g.crash_x100 / 100.0, 'startedAt', g.started_at));
    else
      r := private.finish_round(r.id, 0,
        jsonb_build_object('phase', 'CRASHED', 'auto', g.auto_x100 / 100.0, 'crash', g.crash_x100 / 100.0, 'startedAt', g.started_at));
    end if;
  end if;
  if r.status <> 'finished' then return jsonb_build_object('ok', false, 'error', 'round_not_finished'); end if;
  return jsonb_build_object('ok', true, 'round_id', r.id, 'bet', r.bet_total, 'payout', r.payout, 'net', r.payout - r.bet_total,
    'bet_text', replace(txt, '{ставка}', private.tv_host_money(r.bet_total)), 'horse', hname);
end $$;

create or replace function private.tv_hostbet_frame(t timestamptz default now())
returns jsonb language plpgsql security definer set search_path to '' as $$
declare st public.tv_host_state; bal bigint; game text; gname text; before jsonb; after jsonb; rescued bigint := 0;
  mood text; stake bigint; last_stake bigint; last_net bigint; losses int := 0; seg_net bigint := 0; n int := 0;
  play jsonb; r public.casino_rounds; bets jsonb := '[]'; intro text; outro text; vars jsonb; think text; react text; musing text;
  outcome text; d int; strategy text; start_bal bigint; stop text;
begin
  select * into st from public.tv_host_state where id;
  if st.user_id is null or not st.enabled then return null; end if;
  select balance into bal from public.wallets where user_id = st.user_id;
  if bal < 100 then
    rescued := private.tv_host_rescue(st.user_id);
    select balance into bal from public.wallets where user_id = st.user_id;
  end if;
  select x.g into game from unnest(array['roulette','crash','dice','plinko','horse','blackjack']) x(g)
   order by (select max(created_at) from public.casino_rounds c where c.user_id = st.user_id and c.game_slug = x.g) nulls first, random() limit 1;
  gname := private.tv_show_game_name(game);
  before := private.tv_host_stats();
  vars := jsonb_build_object('игра', gname, 'баланс', private.tv_host_money(bal), 'неделя', private.tv_host_money((before ->> 'week')::bigint, true),
                             'сегодня', private.tv_host_money((before ->> 'today')::bigint, true));
  intro := case
    when rescued > 0 then private.tv_host_line('rescue', null, null, null, vars)
    when bal < 1 then private.tv_host_line('broke', null, null, null, vars)
    else private.tv_host_line('intro', game, null, case when (before ->> 'week')::bigint > 0 then 'up' when (before ->> 'week')::bigint < 0 then 'down' else 'zero' end, vars) end;
  start_bal := bal;
  for i in 1..st.bets loop
    -- Дисциплина: забрать прибыль при +30% от банка на начало выпуска, остановиться при −50%.
    if n >= 2 and seg_net >= start_bal * 0.3 then stop := 'take_profit'; exit; end if;
    if n >= 2 and seg_net <= -(start_bal * 0.5) and start_bal >= 200 then stop := 'stop_loss'; exit; end if;
    select balance into bal from public.wallets where user_id = st.user_id;
    exit when bal < 1;
    mood := case when bal < 200 then 'desperate' when losses >= 2 then 'tilt' when last_net > 0 then 'cocky' else 'calm' end;
    stake := case mood
      when 'desperate' then bal
      when 'tilt' then coalesce(last_stake, 10) * 2
      when 'cocky' then greatest(round(bal * 0.06 / 10) * 10, round(coalesce(last_stake, 10) * 1.5 / 10) * 10)
      else greatest(10, round(bal * 0.06 / 10) * 10) end;
    stake := least(stake, bal, 5000);
    strategy := case mood when 'calm' then 'Холодный расчёт' when 'cocky' then 'Пруха пошла' when 'tilt' then 'Мартингейл' else 'Ва-банк' end;
    play := private.tv_host_play(st.user_id, game, mood, stake);
    exit when not coalesce((play ->> 'ok')::boolean, false);
    select * into r from public.casino_rounds where id = (play ->> 'round_id')::uuid;
    n := n + 1;
    last_stake := r.bet_total; last_net := r.payout - r.bet_total; seg_net := seg_net + last_net;
    losses := case when last_net < 0 then losses + 1 when last_net > 0 then 0 else losses end;
    outcome := case when last_net > 0 then 'win' when last_net < 0 then 'loss' else 'even' end;
    vars := vars || jsonb_build_object('ставка', private.tv_host_money(r.bet_total), 'итог', private.tv_host_money(last_net, true),
      'выигрыш', private.tv_host_money(abs(last_net)), 'выпуск', private.tv_host_money(seg_net, true),
      'баланс', private.tv_host_money((select balance from public.wallets where user_id = st.user_id)),
      'лошадь', coalesce(play ->> 'horse', 'лошадь'), 'стратегия', strategy);
    think := coalesce(private.tv_host_line('think', game, mood, null, vars), private.tv_host_line('think', null, null, null, vars), 'Ставлю. Объяснять долго.');
    react := coalesce(private.tv_host_line(outcome, game, mood, null, vars), private.tv_host_line(outcome, null, null, null, vars), '{итог}.');
    musing := case when n in (2, 4) then private.tv_host_line('musing', null, null, null, vars) end;
    bets := bets || jsonb_build_object('n', n, 'mood', mood, 'strategy', strategy, 'bet_text', play ->> 'bet_text',
      'think', think, 'reaction', react, 'musing', musing, 'bet', r.bet_total, 'payout', r.payout, 'net', last_net,
      'balance', (select balance from public.wallets where user_id = st.user_id), 'replay', private.tv_show_replay(r));
  end loop;
  after := private.tv_host_stats();
  vars := vars || jsonb_build_object('выпуск', private.tv_host_money(seg_net, true), 'баланс', private.tv_host_money((after ->> 'balance')::bigint),
    'неделя', private.tv_host_money((after ->> 'week')::bigint, true));
  outro := case when n = 0 then private.tv_host_line('broke', null, null, null, vars)
    else coalesce(private.tv_host_line('outro', null, null, stop, vars),
                  private.tv_host_line('outro', null, null, case when seg_net > 0 then 'up' when seg_net < 0 then 'down' else 'even' end, vars)) end;
  d := case when n = 0 then 60 else 6 + 24 + 50 * n + 20 end;
  return jsonb_build_object(
    'id', gen_random_uuid(), 'kind', 'news', 'duration', d, 'started_at', t, 'ends_at', t + make_interval(secs => d),
    'show', jsonb_build_object('title', 'Ставка ведущего', 'program', 'finance', 'intro', 'finance', 'pose', 'desk',
      'headline', 'Ставка ведущего · ' || gname, 'headlines', jsonb_build_array('Ставка ведущего · ' || gname),
      'parts', jsonb_build_array(left(coalesce(intro, 'Ведущий играет.'), 600)),
      'title_seconds', 6, 'part_seconds', d - 6, 'gap_seconds', 0,
      'hostbet', jsonb_build_object('game', game, 'game_name', gname, 'intro', intro, 'outro', outro, 'rescued', rescued,
        'bets', bets, 'segment_net', seg_net, 'stop', stop, 'before', before, 'after', after,
        'timing', jsonb_build_object('intro', case when n = 0 then 24 else 24 end, 'bet', 50, 'outro', case when n = 0 then 30 else 20 end))),
    'script', jsonb_build_object('program', 'finance', 'fiction', false, 'headline', 'Ставка ведущего · ' || gname,
      'body', left(coalesce(intro, ''), 250), 'ticker', 'Ставка ведущего'));
end $$;

insert into public.tv_host_lines (phase, game, mood, outcome, body) values
('outro', null, null, 'take_profit', 'Выпуск: {выпуск}. Я забрал прибыль и встаю из-за стола. Это называется дисциплина. Мой внутренний игрок рыдает, но я его не слушаю.'),
('outro', null, null, 'take_profit', 'Плюс тридцать процентов — фиксирую. Как говорил мой первый тимлид: «Работает — не трогай». Он, правда, говорил это про прод, но принцип тот же. {выпуск}.'),
('outro', null, null, 'take_profit', 'Стоп. {выпуск}. Остальные ставки не делаю: казино ждёт, что я останусь, а я ухожу. Впервые в жизни ухожу вовремя.'),
('outro', null, null, 'take_profit', 'Забираю {выпуск} и ухожу красиво. Если что, через час вернусь и уйду некрасиво.'),
('outro', null, null, 'stop_loss', 'Стоп-лосс. {выпуск}. Минус половина банка — дальше играет уже не стратегия, а обида. Встаю из-за стола.'),
('outro', null, null, 'stop_loss', 'Останавливаюсь на {выпуск}. Отыгрываться — это как копать яму, чтобы из неё вылезти. Лопату кладу.'),
('outro', null, null, 'stop_loss', 'Всё, хватит. {выпуск}. Профессионал отличается от любителя тем, что вовремя закрывает вкладку.'),
('outro', null, null, 'stop_loss', 'Сегодня рынок против меня: {выпуск}. Фиксирую убыток, как взрослый. Плачу тоже как взрослый — молча и в машине.')
on conflict do nothing;

-- Реплики блэкджека под базовую стратегию.
update public.tv_host_lines set body = 'Играю по таблице базовой стратегии. Её придумали математики в пятидесятых, посчитав всё вручную. Без компьютеров. Я бы так не смог, поэтому просто подглядываю.'
 where phase = 'think' and game = 'blackjack' and body like 'Добираю до семнадцати, как учат в книжке%';
update public.tv_host_lines set body = 'Смотрю на карту дилера, потом в таблицу, потом снова на карту. Со стороны похоже на мудрость. На самом деле это шпаргалка.'
 where phase = 'think' and game = 'blackjack' and body like 'Тактика простая: до семнадцати%';
update public.tv_host_lines set body = 'Блэкджек — единственная игра, где думать полезно. Поэтому я думаю. По таблице. Таблица думает лучше меня, и я этого не стесняюсь.'
 where phase = 'think' and game = 'blackjack' and body like 'Иду до семнадцати%';
update public.tv_host_lines set body = 'Удвоил ставку, но решения принимаю по таблице, а не по нервам. Нервы просились взять ещё карту на двадцати. Нервам слова не давали.'
 where phase = 'think' and game = 'blackjack' and body like 'Добираю до восемнадцати%';
update public.tv_host_lines set body = 'Ставлю последнее, но играю по таблице. Если уж проигрывать всё, то хотя бы математически правильно.'
 where phase = 'think' and game = 'blackjack' and body like 'Сразу удваиваю. Карты ещё не видел%';

-- Текст при блэкджеке дилера с раздачи и «Минус за выпуск: −80 ЛК» без двойного минуса.
do $$ begin
  execute replace(pg_get_functiondef('private.tv_host_play(uuid,text,text,bigint)'::regprocedure), 'дилер открылся сразу', 'у дилера блэкджек с раздачи');
end $$;
update public.tv_host_lines set body = replace(body, 'Минус за выпуск: {выпуск}.', 'Итог выпуска: {выпуск}.') where phase = 'outro';
