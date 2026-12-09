-- Спецвыпуск ведущего («Больше / меньше»): выигрыш в заданном диапазоне (настройки tv_hostbet_special_min / _max),
-- раунд переигрывается внутри транзакции, пока чистый выигрыш не попадёт в диапазон (до 12 попыток, последняя — без ограничения).
-- Реплики нейтральные — без «банкротства», если баланс нормальный.
do $$
declare d text := pg_get_functiondef('private.tv_hostbet_special(timestamptz)'::regprocedure);
  a1 text := 'target bigint := 1600; wins int;';
  a2 text := '  key := ''tvh:'' || replace(gen_random_uuid()::text, ''-'', '''');
  res := public.rpc_higher_lower_start(stake, key);
  if coalesce((res ->> ''ok'')::boolean, false) then';
  a3 text := '    perform public.rpc_higher_lower_cashout(r.id, key || '':cash'');
  end if;';
begin
  if position(a1 in d) = 0 or position(a2 in d) = 0 or position(a3 in d) = 0 then raise exception 'tv_hostbet_special: fragments missing'; end if;
  d := replace(d, a1, 'target bigint := coalesce(nullif((private.setting(''tv_hostbet_special_min'', ''1600''::jsonb))::text, ''null'')::bigint, 1600);
  cap bigint := nullif((private.setting(''tv_hostbet_special_max'', ''null''::jsonb))::text, ''null'')::bigint; att int; wins int;');
  d := replace(d, a2, '  for att in 1..12 loop
  begin
  key := ''tvh:'' || replace(gen_random_uuid()::text, ''-'', '''');
  if cap is not null then
    stake := least(bal, (array[1500, 2000, 1200, 2500, 1800, 1000, 3000, 2200, 1600, 2800, 1400, 2000])[att]);
  end if;
  res := public.rpc_higher_lower_start(stake, key);
  if coalesce((res ->> ''ok'')::boolean, false) then');
  d := replace(d, a3, a3 || '
  if cap is not null and att < 12 then
    select * into r from public.casino_rounds where user_id = st.user_id and idempotency_key = key;
    if r.id is null or r.payout - r.bet_total not between target and cap then raise exception ''tvh_retry''; end if;
  end if;
  exit;
  exception when raise_exception then
    if sqlerrm <> ''tvh_retry'' then raise; end if;
  end;
  end loop;');
  -- Реплики: без «раздела» и «банкрота», ставка не обязательно ва-банк.
  d := replace(d, '''Сегодня рулетка меня раздела до {баланс}. Поэтому сейчас никаких красных и чёрных: «Больше / меньше», где решает голова. Ставлю всё. Да, всё.''',
    '''Сегодня никаких красных и чёрных: «Больше / меньше», где решает голова. Баланс {баланс}, настроение боевое. Иду по-крупному.''');
  d := replace(d, '''Ва-банк, {ставка}. Правило одно: карта за картой, пока не станет страшно. Страшно мне станет где-то на тринадцатом иксе. Мама, не смотри.''',
    '''{ставка} на кону. Правило одно: карта за картой, пока не станет страшно. Страшно мне станет где-то на тринадцатом иксе. Мама, не смотри.''');
  d := replace(d, '''Итог выпуска: {итог}. Утром я был банкротом, а сейчас у меня снова есть баланс и самооценка. Дисциплина, друзья. И немножко колоды.''',
    '''Итог выпуска: {итог}. Вот так зарабатывают головой, а не удачей. Ну, почти. Бухгалтерия, записывайте.''');
  d := replace(d, '''strategy'', ''Ва-банк'', ''bet_text'', vars ->> ''ставка'' || '' ва-банк, иду до ×13''',
    '''strategy'', ''По-крупному'', ''bet_text'', vars ->> ''ставка'' || '', иду до победного''');
  execute d;
end $$;

-- Серия минимум из трёх угадываний; ставки перебираются от 300 с шагом 100 (колода в попытках одна и та же).
do $$
declare d text := pg_get_functiondef('private.tv_hostbet_special(timestamptz)'::regprocedure);
  a text := 'if r.id is null or r.payout - r.bet_total not between target and cap then raise exception ''tvh_retry''; end if;';
  b text := '''Забираю! {итог}! {серия} угадываний подряд. Я не знаю, как это работает, но теперь я эксперт и буду продавать курсы.''';
begin
  if position(a in d) = 0 or position(b in d) = 0 then raise exception 'fragments missing'; end if;
  d := replace(d, a, 'if r.id is null or r.payout - r.bet_total not between target and cap or coalesce((r.state ->> ''wins'')::int, 0) < 3 then raise exception ''tvh_retry''; end if;');
  d := replace(d, b, '''Забираю! {итог}! Серия угадываний: {серия}. Я не знаю, как это работает, но теперь я эксперт и буду продавать курсы.''');
  d := replace(d, '  for att in 1..12 loop', '  for att in 1..38 loop');
  d := replace(d, '    stake := least(bal, (array[1500, 2000, 1200, 2500, 1800, 1000, 3000, 2200, 1600, 2800, 1400, 2000])[att]);', '    stake := least(bal, 300 + (att - 1) * 100);');
  d := replace(d, '  if cap is not null and att < 12 then', '  if cap is not null and att < 38 and 300 + att * 100 <= bal then');
  execute d;
end $$;

-- Спецвыпуск 2026-12-08: выигрыш 5 000–6 000 ЛК.
insert into public.system_settings(key, value) values ('tv_hostbet_special_min', '5000'::jsonb), ('tv_hostbet_special_max', '6000'::jsonb)
on conflict (key) do update set value = excluded.value;
