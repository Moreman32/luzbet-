-- Ачивки LuzBet: проверяются в базе по настоящим раундам, награда в ЛК — один раз, через private.post_tx.
-- Клиент только просит «проверь меня» (rpc_achievements_check); подделать выполнение нельзя.

create table if not exists public.achievements (
  id text primary key,
  sort int not null,
  icon text not null,
  title text not null,
  description text not null,
  reward bigint not null check (reward > 0),
  goal bigint
);
create table if not exists public.user_achievements (
  user_id uuid not null references public.profiles(id) on delete cascade,
  achievement_id text not null references public.achievements(id),
  earned_at timestamptz not null default now(),
  reward bigint not null,
  primary key (user_id, achievement_id)
);
create index if not exists user_achievements_earned on public.user_achievements(earned_at desc);
alter table public.achievements enable row level security;
alter table public.user_achievements enable row level security;
revoke all on public.achievements, public.user_achievements from anon, authenticated;

insert into public.achievements(id, sort, icon, title, description, reward, goal) values
  ('first_round',       10, '🎟️', 'Первая ставка',            'Сыграть первый раунд в любой игре.', 50, 1),
  ('rounds_50',         20, '📋', 'Постоянный клиент',        'Сыграть 50 раундов.', 200, 50),
  ('rounds_300',        30, '🗄️', 'Штатная единица',          'Сыграть 300 раундов.', 700, 300),
  ('all_games',         40, '🧾', 'Ревизор',                  'Сыграть во все 9 игр конторы.', 500, 9),
  ('wagered_20k',       50, '💼', 'Оборотистый',              'Поставить в сумме 20 000 ЛК.', 400, 20000),
  ('daily_7',           60, '📅', 'Дисциплина',               'Забрать ежедневный бонус 7 раз.', 300, 7),
  ('big_win',           70, '💰', 'Касса плачет',             'Выиграть за один раунд 2 000 ЛК чистыми.', 500, null),
  ('big_loss',          80, '🪦', 'Меценат',                  'Проиграть за один раунд 2 000 ЛК. Касса помнит добро.', 300, null),
  ('phoenix',           90, '🔥', 'Феникс',                   'Взять фонд помощи и потом дойти до 3 000 ЛК на счёте.', 500, null),
  ('roulette_zero',    100, '🟢', 'Зеро не против вас лично', 'Выиграть ставку на зеро в рулетке.', 500, null),
  ('roulette_straight',110, '🎯', 'Прямо в номер',            'Выиграть ставку на одно число в рулетке.', 300, null),
  ('bj_natural',       120, '🃏', 'Натуральный',              'Получить блэкджек с раздачи.', 200, null),
  ('bj_double',        130, '💪', 'Удвоил и не пожалел',      'Выиграть удвоенную руку в блэкджеке.', 150, null),
  ('crash_x10',        140, '🚀', 'Космонавт',                'Забрать в Crash на ×10 или выше.', 500, null),
  ('crash_instant',    150, '🧨', 'Жадность фраера',          'Попасть на мгновенный краш ×1.00.', 100, null),
  ('mines_5',          160, '🪖', 'Сапёр',                    'Забрать выигрыш в Mines после 5+ открытых клеток.', 200, null),
  ('mines_boom',       170, '💥', 'Оптимист',                 'Подорваться в Mines, открыв перед этим 5+ клеток.', 100, null),
  ('dice_sniper',      180, '🎲', 'Снайпер',                  'Выиграть в Dice с шансом 10% или меньше.', 300, null),
  ('hl_5',             190, '🔮', 'Ясновидящий',              'Угадать 5+ карт подряд в Hi‑Lo и забрать выигрыш.', 300, null),
  ('slots_free',       200, '🎰', 'Бонусная игра',            'Поймать фриспины в слотах.', 200, null),
  ('plinko_edge',      210, '🔵', 'Край доски',               'Загнать шарик Plinko в одну из трёх крайних лунок.', 200, null),
  ('horse_zhdun',      220, '🐢', 'Дождались',                'Выиграть ставку на Ждуна — самую медленную лошадь.', 400, null),
  ('night',            230, '🌙', 'Ночная смена',             'Сыграть раунд с 00:00 до 06:00.', 100, null),
  ('friday',           240, '🍻', 'Пятничный аналитик',       'Сыграть раунд в пятницу после 17:00.', 100, null),
  ('mandarins',        250, '🍊', 'Мандариновый аудитор',     'Собрать все 12 мандаринов (только зимой).', 100, null)
on conflict (id) do update set sort = excluded.sort, icon = excluded.icon, title = excluded.title,
  description = excluded.description, reward = excluded.reward, goal = excluded.goal;

-- Флаги и прогресс одного игрока. Всё считается из записей базы.
create or replace function private.ach_state(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with r as (
    select game_slug, bet_total, payout, state, finished_at, (finished_at at time zone 'Asia/Nicosia') lt
    from public.casino_rounds where user_id = p_user and status::text = 'finished'
  ), agg as (
    select count(*) n, count(distinct game_slug) games, coalesce(sum(bet_total), 0) wagered,
      bool_or(payout - bet_total >= 2000) big_win,
      bool_or(bet_total - payout >= 2000) big_loss,
      bool_or(game_slug = 'roulette' and (state->>'number')::int = 0 and exists (
        select 1 from jsonb_array_elements(state->'lines') l where (l->>'win')::numeric > 0 and l->'n' @> '[0]'::jsonb)) roulette_zero,
      bool_or(game_slug = 'roulette' and exists (
        select 1 from jsonb_array_elements(state->'lines') l where l->>'t' = 'straight' and (l->>'win')::numeric > 0)) roulette_straight,
      bool_or(game_slug = 'blackjack' and exists (
        select 1 from jsonb_array_elements(state->'hands') x where x->>'result' = 'blackjack')) bj_natural,
      bool_or(game_slug = 'blackjack' and exists (
        select 1 from jsonb_array_elements(state->'hands') x where (x->>'doubled')::boolean and x->>'result' = 'win')) bj_double,
      bool_or(game_slug = 'crash' and state->>'phase' = 'CASHED' and (state->>'cashout')::numeric >= 10) crash_x10,
      bool_or(game_slug = 'crash' and state->>'phase' = 'CRASHED' and (state->>'crash')::numeric <= 1) crash_instant,
      bool_or(game_slug = 'mines' and state->>'phase' = 'CASHED' and jsonb_array_length(coalesce(state->'revealed', '[]')) >= 5) mines_5,
      bool_or(game_slug = 'mines' and state->>'phase' = 'BOOM' and jsonb_array_length(coalesce(state->'revealed', '[]')) >= 5) mines_boom,
      bool_or(game_slug = 'dice' and (state->>'won')::boolean and (state->>'chance')::numeric <= 10) dice_sniper,
      bool_or(game_slug = 'higher_lower' and state->>'phase' = 'CASHED' and (state->>'wins')::int >= 5) hl_5,
      bool_or(game_slug = 'businka_slots' and coalesce((state->>'freeSpins')::int, 0) > 0) slots_free,
      bool_or(game_slug = 'plinko' and ((state->>'bucket')::int <= 2 or (state->>'bucket')::int >= 10)) plinko_edge,
      bool_or(game_slug = 'horse' and (state->>'winner')::int = 7 and exists (
        select 1 from jsonb_array_elements(state->'lines') l where (l->>'h')::int = 7 and (l->>'win')::numeric > 0)) horse_zhdun,
      bool_or(extract(hour from lt) < 6) night,
      bool_or(extract(isodow from lt) = 5 and extract(hour from lt) >= 17) friday
    from r
  ), daily as (select count(*) d from public.daily_claims where user_id = p_user),
  phoenix as (
    select exists (
      select 1 from public.wallet_transactions a
      where a.user_id = p_user and a.type = 'bonus' and a.metadata->>'kind' = 'rescue'
        and exists (select 1 from public.wallet_transactions b where b.user_id = p_user and b.id > a.id and b.balance_after >= 3000)) ok
  )
  select jsonb_build_object(
    'progress', jsonb_build_object('first_round', least(agg.n, 1), 'rounds_50', agg.n, 'rounds_300', agg.n, 'all_games', agg.games,
                                   'wagered_20k', agg.wagered, 'daily_7', daily.d),
    'done', jsonb_build_object(
      'first_round', agg.n >= 1, 'rounds_50', agg.n >= 50, 'rounds_300', agg.n >= 300, 'all_games', agg.games >= 9,
      'wagered_20k', agg.wagered >= 20000, 'daily_7', daily.d >= 7,
      'big_win', coalesce(agg.big_win, false), 'big_loss', coalesce(agg.big_loss, false), 'phoenix', phoenix.ok,
      'roulette_zero', coalesce(agg.roulette_zero, false), 'roulette_straight', coalesce(agg.roulette_straight, false),
      'bj_natural', coalesce(agg.bj_natural, false), 'bj_double', coalesce(agg.bj_double, false),
      'crash_x10', coalesce(agg.crash_x10, false), 'crash_instant', coalesce(agg.crash_instant, false),
      'mines_5', coalesce(agg.mines_5, false), 'mines_boom', coalesce(agg.mines_boom, false),
      'dice_sniper', coalesce(agg.dice_sniper, false), 'hl_5', coalesce(agg.hl_5, false),
      'slots_free', coalesce(agg.slots_free, false), 'plinko_edge', coalesce(agg.plinko_edge, false),
      'horse_zhdun', coalesce(agg.horse_zhdun, false), 'night', coalesce(agg.night, false), 'friday', coalesce(agg.friday, false),
      'mandarins', exists (select 1 from public.ny_mandarin_winners where user_id = p_user)))
  from agg, daily, phoenix
$$;

create or replace function private.ach_list(p_user uuid, st jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'icon', a.icon, 'title', a.title, 'description', a.description,
      'reward', a.reward, 'goal', a.goal, 'progress', st->'progress'->a.id, 'earnedAt', u.earned_at) order by a.sort), '[]'::jsonb)
  from public.achievements a left join public.user_achievements u on u.achievement_id = a.id and u.user_id = p_user
$$;

-- Проверить себя и выдать новые ачивки. Вызывается сайтом после каждого раунда и при входе.
create or replace function public.rpc_achievements_check() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.profiles; st jsonb; a public.achievements; fresh jsonb := '[]'::jsonb;
begin
  me := private.caller();
  perform 1 from public.wallets where user_id = me.id for update;
  st := private.ach_state(me.id);
  for a in select x.* from public.achievements x
           where coalesce((st->'done'->>x.id)::boolean, false)
             and not exists (select 1 from public.user_achievements u where u.user_id = me.id and u.achievement_id = x.id)
           order by x.sort loop
    insert into public.user_achievements(user_id, achievement_id, reward) values (me.id, a.id, a.reward);
    perform private.post_tx(me.id, a.reward, 'achievement', 'ach:' || a.id || ':' || me.id, null,
                            jsonb_build_object('kind', 'achievement', 'id', a.id));
    fresh := fresh || jsonb_build_array(jsonb_build_object('id', a.id, 'icon', a.icon, 'title', a.title, 'reward', a.reward));
  end loop;
  return jsonb_build_object('ok', true, 'new', fresh,
    'balance', (select balance from public.wallets where user_id = me.id),
    'earned', (select count(*) from public.user_achievements where user_id = me.id),
    'total', (select count(*) from public.achievements),
    'list', private.ach_list(me.id, st));
end $$;

-- Топ по ачивкам: больше ачивок → выше; при равенстве выше тот, кто собрал раньше.
create or replace function public.rpc_achievements_top() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.profiles;
begin
  me := private.caller();
  return jsonb_build_object('ok', true, 'total', (select count(*) from public.achievements),
    'players', coalesce((select jsonb_agg(x order by x.n desc, x.last_at nulls last, x.name) from (
      select p.id, coalesce(nullif(trim(p.display_name), ''), p.username::text) as name, p.username::text as username,
             count(u.achievement_id) n, coalesce(sum(u.reward), 0) earned, max(u.earned_at) last_at,
             coalesce((select jsonb_agg(a.icon order by u2.earned_at desc) from (select * from public.user_achievements u3
                where u3.user_id = p.id order by u3.earned_at desc limit 6) u2 join public.achievements a on a.id = u2.achievement_id), '[]'::jsonb) icons
      from public.profiles p left join public.user_achievements u on u.user_id = p.id
      where p.status::text = 'active'
      group by p.id) x), '[]'::jsonb));
end $$;

revoke all on function private.ach_state(uuid), private.ach_list(uuid, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.rpc_achievements_check(), public.rpc_achievements_top() from public, anon, service_role;
grant execute on function public.rpc_achievements_check(), public.rpc_achievements_top() to authenticated;
notify pgrst, 'reload schema';
