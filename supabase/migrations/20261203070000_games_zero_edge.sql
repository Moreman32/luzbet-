-- LuzBet: игры без преимущества казино (решение 2026-12-03).
-- Возврат игроку 100% во всех играх (блэкджек ≈99,9% при идеальной игре, натуральный BJ платит 8:5),
-- выплаты округляются до ближайшего целого (раньше всегда вниз).
-- Старые версии правил остаются в game_rule_versions для проверки старых раундов.
-- Исход раунда по-прежнему только из fair_ints (HMAC), меняются только выплаты.

-- Помощники
create or replace function private.rv_pct(p_rv text) returns numeric language sql stable set search_path to '' as $$
  select coalesce((select (rules ->> 'payoutPct')::numeric from public.game_rule_versions where id = p_rv), 97)
$$;
create or replace function private.rv_nearest(p_rv text) returns boolean language sql stable set search_path to '' as $$
  select coalesce((select rules ? 'payoutPct' from public.game_rule_versions where id = p_rv), false)
$$;
create or replace function private.round_rv(p_round uuid) returns text language sql stable set search_path to '' as $$
  select rule_version_id from public.casino_rounds where id = p_round
$$;
create or replace function private.pay_amt(x numeric, nearest boolean) returns bigint language sql immutable set search_path to '' as $$
  select case when nearest then round(x) else floor(x) end::bigint
$$;

-- Временный патчер: заменяет фрагмент в теле функции и падает, если фрагмента нет.
create or replace function private._patch(fn regprocedure, old text, new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(fn);
begin
  if position(old in d) = 0 then raise exception 'patch: fragment not found in %: %', fn, left(old, 80); end if;
  execute replace(d, old, new);
end $$;

-- Кости: множитель = payoutPct / шанс
select private._patch('public.rpc_dice_roll(bigint,integer,text,text)', 'mult := 97.0 / p_chance;',
  'mult := private.rv_pct((b.r).rule_version_id) / p_chance;');
select private._patch('public.rpc_dice_roll(bigint,integer,text,text)', 'if won then win := div(p_bet * 97, p_chance)::bigint; end if;',
  'if won then win := private.pay_amt(p_bet * private.rv_pct((b.r).rule_version_id) / p_chance, private.rv_nearest((b.r).rule_version_id)); end if;');

-- Крэш: точка краха = pct·N/(N−r), то есть P(краш ≥ x) = pct/100/x
create or replace function private.crash_point(p_secret text, p_client text, p_nonce bigint, p_pct integer)
returns integer language sql immutable set search_path to '' as $$
  select greatest(100, least(1000000, ((p_pct::bigint * 2147483647) / (2147483647 - (private.fair_ints(p_secret, p_client, p_nonce, array[2147483647]))[1]))::int))
$$;
select private._patch('public.rpc_crash_start(bigint,numeric,text)', 'private.crash_point(b.secret, (b.r).client_seed, (b.r).nonce)',
  'private.crash_point(b.secret, (b.r).client_seed, (b.r).nonce, private.rv_pct((b.r).rule_version_id)::int)');
select private._patch('public.rpc_crash_cashout(uuid,text)', 'div(r.bet_total * m, 100)::bigint',
  'private.pay_amt(r.bet_total * m / 100.0, private.rv_nearest(r.rule_version_id))');
select private._patch('private.crash_settle(casino_rounds)', 'div(r.bet_total * g.auto_x100, 100)::bigint',
  'private.pay_amt(r.bet_total * g.auto_x100 / 100.0, private.rv_nearest(r.rule_version_id))');
select private._patch('private.tv_host_play(uuid,text,text,bigint)', 'div(r.bet_total * g.auto_x100, 100)::bigint',
  'private.pay_amt(r.bet_total * g.auto_x100 / 100.0, private.rv_nearest(r.rule_version_id))');

-- Плинко: таблицы из правил, округление до ближайшего
select private._patch('public.rpc_plinko_drop(bigint,text,text)', 'floor(p_bet * mult)::bigint',
  'private.pay_amt(p_bet * mult, private.rv_nearest((b.r).rule_version_id))');

-- Скачки: коэффициент = сумма весов · pct / 100 / вес
select private._patch('public.rpc_horse_bet(jsonb,text)',
  'select array_agg(floor(95000.0 / w) / 100 order by i) into odds from unnest(weights) with ordinality t(w, i);',
  'select array_agg(case when b.rules ? ''payoutPct'' then (select sum(z) from unnest(weights) z) * (b.rules ->> ''payoutPct'')::numeric / 100 / w else floor(95000.0 / w) / 100 end order by i) into odds from unnest(weights) with ordinality t(w, i);');
select private._patch('public.rpc_horse_bet(jsonb,text)',
  'lw := case when h = winner then floor(a * odds[h + 1])::bigint else 0 end;',
  'lw := case when h = winner then private.pay_amt(a * odds[h + 1], b.rules ? ''payoutPct'') else 0 end;');
select private._patch('public.rpc_horse_bet(jsonb,text)', '''odds'', odds[h + 1]', '''odds'', round(odds[h + 1], 4)');

-- Рулетка: выплата = ставка · 37 · pct / 100 / число покрытых номеров
select private._patch('public.rpc_roulette_spin(jsonb,text)',
  'line_win := case when num = any(parsed.covered) then parsed.amount * (parsed.ratio + 1) else 0 end;',
  'line_win := case when num = any(parsed.covered) then case when rules ? ''payoutPct'' then private.pay_amt(parsed.amount * 37.0 * (rules ->> ''payoutPct'')::numeric / 100 / cardinality(parsed.covered), true) else parsed.amount * (parsed.ratio + 1) end else 0 end;');

-- Слоты: все выигрыши × payScale (точный расчёт по лентам: 96,2329% → 100%)
select private._patch('public.rpc_slots_spin(bigint,text)', 'floor(p_bet * total)::bigint',
  'private.pay_amt(p_bet * total * coalesce((rules ->> ''payScale'')::numeric, 1), rules ? ''payoutPct'')');
select private._patch('public.rpc_slots_spin(bigint,text)', '''totalUnits'', total)',
  '''totalUnits'', total, ''payScale'', coalesce((rules ->> ''payScale'')::numeric, 1))');

-- Мины: множитель = pct/100 · Π(25−i)/(25−m−i)
create or replace function private.mines_frac(m integer, k integer, pct numeric, OUT num numeric, OUT den numeric)
returns record language plpgsql immutable set search_path to '' as $$
declare i int;
begin
  if k = 0 then num := 1; den := 1; return; end if;
  num := pct; den := 100;
  for i in 0..k-1 loop num := num * (25 - i); den := den * (25 - m - i); end loop;
end $$;
create or replace function private.mines_pay_rv(bet bigint, m integer, k integer, p_rv text) returns bigint language sql stable set search_path to '' as $$
  select private.cap_payout(private.pay_amt(bet * f.num / f.den, private.rv_nearest(p_rv))) from private.mines_frac(m, k, private.rv_pct(p_rv)) f
$$;
create or replace function private.mines_mult_rv(m integer, k integer, p_rv text) returns numeric language sql stable set search_path to '' as $$
  select round(f.num / f.den, 4) from private.mines_frac(m, k, private.rv_pct(p_rv)) f
$$;
create or replace function private.mines_state(g private.mines_games, bet bigint, reveal_all boolean, extra jsonb DEFAULT '{}'::jsonb)
returns jsonb language sql stable set search_path to '' as $$
  select jsonb_build_object('mines', g.mine_count, 'revealed', to_jsonb(g.revealed),
    'safeLeft', 25 - g.mine_count - coalesce(cardinality(g.revealed), 0),
    'multiplier', private.mines_mult_rv(g.mine_count, coalesce(cardinality(g.revealed), 0), private.round_rv(g.round_id)),
    'next', case when coalesce(cardinality(g.revealed), 0) < 25 - g.mine_count
                 then private.mines_mult_rv(g.mine_count, coalesce(cardinality(g.revealed), 0) + 1, private.round_rv(g.round_id)) end,
    'cashoutValue', case when coalesce(cardinality(g.revealed), 0) > 0
                 then private.mines_pay_rv(bet, g.mine_count, cardinality(g.revealed), private.round_rv(g.round_id)) else 0 end,
    'minePositions', case when reveal_all then to_jsonb(g.mines) end) || coalesce(extra, '{}'::jsonb)
$$;
select private._patch('public.rpc_mines_cashout(uuid,text)', 'private.mines_pay((l.r).bet_total, g.mine_count, cardinality(g.revealed))',
  'private.mines_pay_rv((l.r).bet_total, g.mine_count, cardinality(g.revealed), (l.r).rule_version_id)');
select private._patch('public.rpc_mines_reveal(uuid,integer,text)', 'private.mines_pay((l.r).bet_total, g.mine_count, k)',
  'private.mines_pay_rv((l.r).bet_total, g.mine_count, k, (l.r).rule_version_id)');

-- Больше/Меньше: pct / вероятность пути
create or replace function private.hl3_mult(g private.hl_games) returns numeric language sql stable set search_path to '' as $$
  select least(private.rv_pct(private.round_rv(g.round_id)) * g.path_den / (100 * g.path_num), 10000)
$$;
alter function private.hl3_state(private.hl_games, jsonb, jsonb) stable;
select private._patch('public.rpc_higher_lower_cashout(uuid,text)',
  'pay := least(div((l.r).bet_total * 97 * g.path_den, 100 * g.path_num), (l.r).bet_total * 10000)::bigint;',
  'pay := least(private.pay_amt((l.r).bet_total * private.rv_pct((l.r).rule_version_id) * g.path_den / (100.0 * g.path_num), private.rv_nearest((l.r).rule_version_id)), (l.r).bet_total * 10000)::bigint;');

-- Блэкджек: натуральный блэкджек платит bjPays (8:5 в новых правилах)
select private._patch('public.rpc_blackjack_start(bigint,text)', 'pay := p_bet + (p_bet * 3) / 2;',
  'pay := p_bet + case when rv.rules ? ''bjPays'' then private.pay_amt(p_bet * (rv.rules ->> ''bjPays'')::numeric, true) else (p_bet * 3) / 2 end;');

drop function private._patch(regprocedure, text, text);

-- Новые версии правил (старые остаются для проверки старых раундов)
insert into public.game_rule_versions (id, game_slug, version, rules, is_current, published_at)
select x.id, x.game_slug, x.version,
       (v0.rules - 'payouts') || jsonb_build_object('payoutPct', 100, 'houseEdge', 0, 'rounding', 'nearest') || x.patch,
       false, now()
from public.game_rule_versions v0
join (values
  ('roulette', 'roulette_fair_v2', 2, '{"multipliers": {"straight": 37, "split": 18.5, "street": 12.3333, "corner": 9.25, "sixline": 6.1667, "dozen": 3.0833, "column": 3.0833, "color": 2.0556, "parity": 2.0556, "half": 2.0556}, "payout": "stake × 37 / covered numbers", "rtp": 100}'::jsonb),
  ('dice', 'dice_fair_v2', 2, '{"payout": "stake × 100 / chance", "rtp": 100}'::jsonb),
  ('crash', 'crash_fair_v2', 2, '{"crash": "r = fairInt(2147483647); crash = max(1.00, min(10000, floor(100*N/(N-r))/100)), N = 2147483647", "rtp": 100}'::jsonb),
  ('mines', 'mines_fair_v2', 2, '{"multiplier": "prod_{i<k} (25-i)/(25-m-i) after k safe tiles", "rtp": 100}'::jsonb),
  ('higher_lower', 'higher_lower_fair_v4', 4, '{"multiplier": "1 / product(winning cards / eligible cards) at cash-out, capped at 10000x", "rtp": 100}'::jsonb),
  ('plinko', 'plinko_fair_v2', 2, '{"tables": {"low": [10.07, 3.04, 1.65, 1.44, 1.13, 0.98, 0.52, 0.98, 1.13, 1.44, 1.65, 3.04, 10.07], "medium": [33.57, 11.33, 4.11, 2.06, 1.13, 0.57, 0.31, 0.57, 1.13, 2.06, 4.11, 11.33, 33.57], "high": [170.07, 24.65, 8.24, 2.06, 0.65, 0.21, 0.21, 0.21, 0.65, 2.06, 8.24, 24.65, 170.07]}, "rtp": {"low": 100, "medium": 100, "high": 100}}'::jsonb),
  ('horse', 'horse_fair_v2', 2, '{"odds": "sum of weights / weight (1000 / w), no margin", "margin": 0, "rtp": 100}'::jsonb),
  ('businka_slots', 'businka_slots_fair_v2', 2, '{"payScale": 1.0391455, "rtp": 100, "payUnit": "line pay x (total bet / 10) x payScale; leading wilds pay as BUSINKA"}'::jsonb),
  ('blackjack', 'blackjack_fair_v2', 2, '{"bjPays": 1.6, "blackjackPays": "8:5 (rounded to nearest)", "rtp": 99.9}'::jsonb)
) x(game_slug, id, version, patch) on x.game_slug = v0.game_slug and v0.is_current;

update public.game_rule_versions
   set is_current = id in ('roulette_fair_v2','dice_fair_v2','crash_fair_v2','mines_fair_v2','higher_lower_fair_v4',
                           'plinko_fair_v2','horse_fair_v2','businka_slots_fair_v2','blackjack_fair_v2')
 where game_slug in ('roulette','dice','crash','mines','higher_lower','plinko','horse','businka_slots','blackjack');
