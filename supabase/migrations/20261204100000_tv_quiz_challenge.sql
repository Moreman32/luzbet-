-- LuzBet TV: викторина в эфире и челлендж часа (2026-12-04).
--
-- Викторина: в :30 (вместо выключенной «Молнии»), 80 секунд в эфире. Вопрос и 4 варианта на ТВ,
-- отвечают на сайте, один ответ на человека. Правильный ответ не уходит ни на ТВ, ни на сайт до закрытия.
-- После закрытия первые трое правильно ответивших (по времени ответа) получают 500 / 400 / 300 ЛК,
-- имена — плашками на ТВ.
--
-- Челлендж часа: в каждый эфирный час (9–18, будни) — задание из шаблонов («поймать ×20 в Крэше»).
-- Первый выполнивший получает награду автоматически при завершении раунда. Объявление и победитель — на ТВ.

-- ── Викторина ────────────────────────────────────────────────────────────────
create table if not exists public.tv_quiz_questions (
  id serial primary key,
  question text not null,
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) = 4),
  correct int not null check (correct between 0 and 3),
  used_at timestamptz
);
create unique index if not exists tv_quiz_questions_q on public.tv_quiz_questions (question);
create table if not exists public.tv_quizzes (
  id uuid primary key default gen_random_uuid(),
  question_id int references public.tv_quiz_questions(id),
  question text not null,
  options jsonb not null,
  correct int not null,
  started_at timestamptz not null,
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  prizes jsonb not null default '[500, 400, 300]',
  settled_at timestamptz
);
create index if not exists tv_quizzes_closes on public.tv_quizzes (closes_at desc);
create table if not exists public.tv_quiz_answers (
  quiz_id uuid not null references public.tv_quizzes(id),
  user_id uuid not null references public.profiles(id),
  choice int not null check (choice between 0 and 3),
  answered_at timestamptz not null default clock_timestamp(),
  place int,
  reward bigint not null default 0,
  primary key (quiz_id, user_id)
);
alter table public.tv_quiz_questions enable row level security;
alter table public.tv_quizzes enable row level security;
alter table public.tv_quiz_answers enable row level security;
revoke all on public.tv_quiz_questions, public.tv_quizzes, public.tv_quiz_answers from anon, authenticated;

insert into public.tv_quiz_questions (question, options, correct) values
  ('Какая команда быстрее всего очищает всю таблицу?', '["DELETE", "TRUNCATE", "DROP", "ERASE"]', 1),
  ('Сколько чисел на колесе европейской рулетки?', '["36", "37", "38", "35"]', 1),
  ('Что вернёт SELECT NULL = NULL?', '["TRUE", "FALSE", "NULL", "Ошибку"]', 2),
  ('Какой уровень изоляции у InnoDB по умолчанию?', '["READ COMMITTED", "REPEATABLE READ", "SERIALIZABLE", "READ UNCOMMITTED"]', 1),
  ('Что означает буква «A» в ACID?', '["Availability", "Atomicity", "Accuracy", "Authorization"]', 1),
  ('Сколько карт в колоде без джокеров?', '["36", "52", "54", "48"]', 1),
  ('Ставка 100 ЛК, натуральный блэкджек (3:2). Сколько придёт на счёт?', '["200 ЛК", "250 ЛК", "300 ЛК", "150 ЛК"]', 1),
  ('Порт MySQL по умолчанию?', '["5432", "3306", "1433", "27017"]', 1),
  ('Порт PostgreSQL по умолчанию?', '["3306", "5432", "6379", "8080"]', 1),
  ('Какой JOIN вернёт только строки, совпавшие в обеих таблицах?', '["LEFT JOIN", "INNER JOIN", "FULL JOIN", "CROSS JOIN"]', 1),
  ('Что делает EXPLAIN?', '["Удаляет индекс", "Показывает план запроса", "Объясняет ошибку", "Сжимает таблицу"]', 1),
  ('Какого цвета зеро на рулетке?', '["Красного", "Чёрного", "Зелёного", "Белого"]', 2),
  ('Сколько будет 0.1 + 0.2 в JavaScript?', '["0.3", "0.30000000000000004", "0.29999999999999998", "NaN"]', 1),
  ('В каком году в IBM появился SEQUEL — будущий SQL?', '["1964", "1974", "1984", "1994"]', 1),
  ('Что такое deadlock?', '["Две транзакции ждут друг друга", "Сервер выключился", "Таблица переполнена", "Истёк пароль"]', 0),
  ('Какой оператор группирует строки?', '["ORDER BY", "GROUP BY", "SORT BY", "CLUSTER"]', 1),
  ('Как называется копия базы, которая получает изменения с мастера?', '["Шард", "Реплика", "Партиция", "Снапшот"]', 1),
  ('Что делает COMMIT?', '["Откатывает транзакцию", "Фиксирует транзакцию", "Блокирует таблицу", "Создаёт индекс"]', 1),
  ('Сколько секунд в сутках?', '["36 000", "86 400", "64 800", "100 000"]', 1),
  ('Какой HTTP-код значит «Не найдено»?', '["200", "301", "404", "500"]', 2),
  ('Какой HTTP-код у ответа «Я — чайник»?', '["418", "420", "451", "499"]', 0),
  ('Сколько бит в байте?', '["4", "8", "16", "10"]', 1),
  ('Чему равна сумма всех чисел на рулетке, от 0 до 36?', '["666", "777", "600", "720"]', 0),
  ('Как выбрать строки, где поле не заполнено?', '["= NULL", "IS NULL", "== NULL", "EMPTY()"]', 1),
  ('Зачем нужен индекс?', '["Ускорить поиск", "Зашифровать данные", "Сжать диск", "Удалить дубли"]', 0),
  ('Какая из команд относится к DDL?', '["SELECT", "INSERT", "CREATE TABLE", "UPDATE"]', 2),
  ('Шанс угадать одно число на европейской рулетке?', '["1 из 36", "1 из 37", "1 из 38", "1 из 18"]', 1),
  ('Сколько раз подбросить монету, чтобы орёл выпал наверняка?', '["2", "10", "100", "Гарантии нет"]', 3),
  ('Что такое «ошибка игрока»?', '["Вера, что после серии красного обязательно выпадет чёрное", "Баг в коде игры", "Ставка не на ту игру", "Опечатка в логине"]', 0),
  ('Сколько очков стоит туз в блэкджеке?', '["Только 1", "Только 11", "1 или 11", "10"]', 2),
  ('С какого количества очков дилер LuzBet перестаёт брать карты?', '["16", "17", "18", "21"]', 1),
  ('Как отменить транзакцию?', '["ROLLBACK", "REVERT", "UNDO", "CANCEL"]', 0),
  ('Что вернёт COUNT(*) на пустой таблице?', '["NULL", "0", "1", "Ошибку"]', 1),
  ('Сколько будет 2 в 10-й степени?', '["1000", "1024", "2048", "512"]', 1),
  ('Столица Кипра?', '["Лимасол", "Ларнака", "Никосия", "Пафос"]', 2),
  ('Какой символ в LIKE значит «любое количество символов»?', '["_", "*", "%", "?"]', 2),
  ('Что такое binlog в MySQL?', '["Журнал изменений для репликации и восстановления", "Лог неудачных входов", "Бинарный индекс", "Кэш запросов"]', 0),
  ('Что старше в покере?', '["Стрит", "Флеш", "Одинаково", "Зависит от масти"]', 1),
  ('Какого цвета число 1 на рулетке?', '["Красного", "Чёрного", "Зелёного", "Синего"]', 0),
  ('Для чего VACUUM?', '["Чистка мёртвых строк в PostgreSQL", "Сжатие бэкапа MySQL", "Очистка кэша Redis", "Удаление логов"]', 0),
  ('Какой JOIN даёт все комбинации строк двух таблиц?', '["CROSS JOIN", "INNER JOIN", "LEFT JOIN", "SELF JOIN"]', 0),
  ('UPDATE без WHERE в пятницу вечером — это…', '["Нормальная практика", "Тест на прочность", "Повод обновить резюме", "Всё вышеперечисленное"]', 3),
  ('Какой язык запросов у ClickHouse?', '["SQL", "GraphQL", "Cypher", "XPath"]', 0),
  ('Какая команда показывает текущие запросы в MySQL?', '["SHOW PROCESSLIST", "SHOW QUERIES", "LIST SESSIONS", "SELECT * FROM queries"]', 0)
on conflict (question) do nothing;

-- Текущая/последняя викторина для ТВ: правильный ответ и победители — только после закрытия.
create or replace function private.tv_quiz_live(t timestamptz default now())
returns jsonb language sql stable security definer set search_path to '' as $$
  select case when q.id is null then null else jsonb_build_object(
    'id', q.id, 'closes_at', q.closes_at, 'closed', t >= q.closes_at,
    'answers', (select count(*) from public.tv_quiz_answers a where a.quiz_id = q.id),
    'correct', case when t >= q.closes_at then q.correct end,
    'right', case when t >= q.closes_at then (select count(*) from public.tv_quiz_answers a where a.quiz_id = q.id and a.choice = q.correct) end,
    'winners', case when q.settled_at is not null then (select coalesce(jsonb_agg(jsonb_build_object(
        'place', a.place, 'reward', a.reward, 'name', coalesce(nullif(trim(p.display_name), ''), p.username::text)) order by a.place), '[]')
      from public.tv_quiz_answers a join public.profiles p on p.id = a.user_id where a.quiz_id = q.id and a.place is not null) end) end
  from (select null) z left join lateral (select * from public.tv_quizzes x where x.started_at <= t and x.closes_at > t - interval '2 minutes'
    order by x.started_at desc limit 1) q on true
$$;

-- Подвести итоги закрытых викторин: места по времени правильного ответа, награды в журнал денег.
create or replace function private.tv_quiz_settle(t timestamptz default now())
returns void language plpgsql security definer set search_path to '' as $$
declare q public.tv_quizzes; a record; n int;
begin
  for q in select * from public.tv_quizzes where settled_at is null and closes_at <= t order by closes_at for update skip locked loop
    n := 0;
    for a in select x.user_id from public.tv_quiz_answers x join public.profiles p on p.id = x.user_id
       where x.quiz_id = q.id and x.choice = q.correct and p.status <> 'disabled'
         and not exists (select 1 from public.tv_host_state h where h.user_id = x.user_id)
       order by x.answered_at, x.user_id limit jsonb_array_length(q.prizes) loop
      n := n + 1;
      update public.tv_quiz_answers x set place = n, reward = (q.prizes ->> (n - 1))::bigint
       where x.quiz_id = q.id and x.user_id = a.user_id;
      perform private.post_tx(a.user_id, (q.prizes ->> (n - 1))::bigint, 'bonus', 'quiz:' || q.id || ':' || a.user_id, null,
        jsonb_build_object('kind', 'quiz', 'quiz', q.id, 'place', n));
    end loop;
    update public.tv_quizzes set settled_at = t where id = q.id;
  end loop;
end $$;

-- Начать викторину: вопрос, который давно не был, варианты перемешаны. Кадр эфира без правильного ответа.
create or replace function private.tv_quiz_start(t timestamptz default now())
returns jsonb language plpgsql security definer set search_path to '' as $$
declare qq public.tv_quiz_questions; opts jsonb; corr int; qid uuid; title int := 3; ask int := 60; reveal int := 20;
begin
  if not coalesce((private.setting('tv_quiz', 'true'::jsonb))::text::boolean, true) then return null; end if;
  select * into qq from public.tv_quiz_questions order by used_at nulls first, random() limit 1 for update skip locked;
  if qq.id is null then return null; end if;
  update public.tv_quiz_questions set used_at = t where id = qq.id;
  -- Перемешивание: порядок вариантов и новый индекс правильного.
  with p as (select v, i - 1 as i, random() r from jsonb_array_elements(qq.options) with ordinality e(v, i)),
       s as (select v, i, row_number() over (order by r) - 1 as k from p)
  select jsonb_agg(v order by k), max(k) filter (where i = qq.correct) into opts, corr from s;
  insert into public.tv_quizzes (question_id, question, options, correct, started_at, opens_at, closes_at)
  values (qq.id, qq.question, opts, corr, t, t + make_interval(secs => title), t + make_interval(secs => title + ask))
  returning tv_quizzes.id into qid;
  return jsonb_build_object('id', qid, 'kind', 'news', 'duration', title + ask + reveal, 'started_at', t,
    'ends_at', t + make_interval(secs => title + ask + reveal),
    'show', jsonb_build_object('title', 'Викторина', 'program', 'news', 'intro', 'science', 'pose', 'professor',
      'headline', qq.question, 'headlines', jsonb_build_array(qq.question), 'parts', jsonb_build_array(qq.question),
      'title_seconds', title, 'part_seconds', ask + reveal, 'gap_seconds', 0,
      'quiz', jsonb_build_object('id', qid, 'question', qq.question, 'options', opts,
        'opens_at', t + make_interval(secs => title), 'closes_at', t + make_interval(secs => title + ask), 'prizes', '[500, 400, 300]'::jsonb)),
    'script', jsonb_build_object('program', 'news', 'fiction', false, 'headline', 'Викторина', 'body', left(qq.question, 250), 'ticker', 'Викторина'));
end $$;

-- Ответ игрока с сайта. Один ответ, только пока викторина открыта. Верно ли — узнает после закрытия.
create or replace function public.rpc_quiz_answer(p_quiz uuid, p_choice int)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare me public.profiles; q public.tv_quizzes; now_ timestamptz := clock_timestamp();
begin
  me := private.caller();
  select * into q from public.tv_quizzes where id = p_quiz;
  if q.id is null then return private.err('quiz_not_found'); end if;
  if p_choice is null or p_choice not between 0 and 3 then return private.err('invalid_choice'); end if;
  if now_ < q.opens_at or now_ >= q.closes_at then return private.err('quiz_closed'); end if;
  insert into public.tv_quiz_answers (quiz_id, user_id, choice, answered_at) values (q.id, me.id, p_choice, now_)
  on conflict do nothing;
  if not found then return private.err('already_answered'); end if;
  return jsonb_build_object('ok', true, 'choice', p_choice, 'closes_at', q.closes_at);
end $$;
revoke all on function public.rpc_quiz_answer(uuid, int) from public, anon;
grant execute on function public.rpc_quiz_answer(uuid, int) to authenticated;

-- ── Челлендж часа ────────────────────────────────────────────────────────────
create table if not exists public.tv_challenge_templates (
  id text primary key,
  title text not null,
  game_slug text,
  min_mult numeric,
  min_net bigint,
  min_bet bigint not null default 20,
  reward bigint not null check (reward > 0),
  enabled boolean not null default true
);
create table if not exists public.tv_challenges (
  id uuid primary key default gen_random_uuid(),
  template_id text not null references public.tv_challenge_templates(id),
  hour_start timestamptz not null unique,
  ends_at timestamptz not null,
  title text not null,
  game_slug text,
  min_mult numeric,
  min_net bigint,
  min_bet bigint not null,
  reward bigint not null,
  winner_id uuid references public.profiles(id),
  round_id uuid,
  won_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.tv_challenge_templates enable row level security;
alter table public.tv_challenges enable row level security;
revoke all on public.tv_challenge_templates, public.tv_challenges from anon, authenticated;

insert into public.tv_challenge_templates (id, title, game_slug, min_mult, min_net, min_bet, reward) values
  ('crash20', 'Поймать ×20 в «Крэше»', 'crash', 20, null, 20, 500),
  ('roulette_straight', 'Угадать одно число в рулетке', 'roulette', 36, null, 10, 500),
  ('slots15', 'Выбить ×15 в «Бусинке»', 'businka_slots', 15, null, 20, 500),
  ('plinko8', 'Поймать ×8 в «Плинко»', 'plinko', 8, null, 20, 500),
  ('hl8', 'Дойти до ×8 в «Больше / Меньше»', 'higher_lower', 8, null, 20, 500),
  ('horse10', 'Выиграть на аутсайдере в скачках (×10)', 'horse', 10, null, 20, 500),
  ('mines10', 'Вынести ×10 из «Сапёра»', 'mines', 10, null, 20, 500),
  ('dice9', 'Поймать ×9 на кубике', 'dice', 9, null, 20, 500),
  ('bj_natural', 'Собрать блэкджек с первых двух карт', 'blackjack', 2.5, null, 50, 500),
  ('big_win', 'Выиграть 1000+ ЛК за один раунд', null, null, 1000, 1, 750)
on conflict (id) do update set title = excluded.title, game_slug = excluded.game_slug, min_mult = excluded.min_mult,
  min_net = excluded.min_net, min_bet = excluded.min_bet, reward = excluded.reward;

create or replace function private.tv_challenge_ensure(ss public.tv_show_settings, t timestamptz default now())
returns void language plpgsql security definer set search_path to '' as $$
declare hs timestamptz := date_trunc('hour', t at time zone 'Asia/Nicosia') at time zone 'Asia/Nicosia'; tp public.tv_challenge_templates;
begin
  if not coalesce((private.setting('tv_challenge', 'true'::jsonb))::text::boolean, true) or not private.tv_show_window(ss, t)
     or exists (select 1 from public.tv_challenges where hour_start = hs) then return; end if;
  select * into tp from public.tv_challenge_templates x where x.enabled
     and x.id not in (select template_id from public.tv_challenges order by hour_start desc limit 4)
   order by random() limit 1;
  if tp.id is null then select * into tp from public.tv_challenge_templates where enabled order by random() limit 1; end if;
  if tp.id is null then return; end if;
  insert into public.tv_challenges (template_id, hour_start, ends_at, title, game_slug, min_mult, min_net, min_bet, reward)
  values (tp.id, hs, hs + interval '1 hour', tp.title, tp.game_slug, tp.min_mult, tp.min_net, tp.min_bet, tp.reward)
  on conflict (hour_start) do nothing;
end $$;

create or replace function private.tv_challenge_now(t timestamptz default now())
returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('id', c.id, 'title', c.title, 'reward', c.reward, 'min_bet', c.min_bet, 'game', c.game_slug,
    'ends_at', c.ends_at, 'won', c.winner_id is not null,
    'winner', (select coalesce(nullif(trim(p.display_name), ''), p.username::text) from public.profiles p where p.id = c.winner_id))
  from public.tv_challenges c where c.hour_start <= t and c.ends_at > t order by c.hour_start desc limit 1
$$;

-- Раунд завершён → проверить челлендж часа. Любая ошибка здесь не должна мешать игре.
create or replace function private.tv_challenge_round_finished() returns trigger language plpgsql security definer set search_path to '' as $$
declare c public.tv_challenges; t timestamptz := coalesce(new.finished_at, now());
begin
  if not (new.status::text = 'finished' and old.status::text <> 'finished') then return null; end if;
  begin
    if exists (select 1 from public.tv_host_state where user_id = new.user_id)
       or not exists (select 1 from public.profiles where id = new.user_id and status <> 'disabled') then return null; end if;
    select * into c from public.tv_challenges x
     where x.hour_start <= t and x.ends_at > t and x.winner_id is null
       and (x.game_slug is null or x.game_slug = new.game_slug)
       and new.bet_total >= x.min_bet
       and (x.min_mult is null or new.payout >= new.bet_total * x.min_mult)
       and (x.min_net is null or new.payout - new.bet_total >= x.min_net)
     for update skip locked;
    if c.id is null then return null; end if;
    update public.tv_challenges set winner_id = new.user_id, round_id = new.id, won_at = t where id = c.id and winner_id is null;
    if found then
      perform private.post_tx(new.user_id, c.reward, 'bonus', 'challenge:' || c.id, new.id,
        jsonb_build_object('kind', 'challenge', 'challenge', c.id, 'template', c.template_id));
    end if;
  exception when others then
    raise warning 'tv_challenge_round_finished: %', sqlerrm;
  end;
  return null;
end $$;
create or replace trigger casino_rounds_tv_challenge after update of status on public.casino_rounds
  for each row execute function private.tv_challenge_round_finished();

-- ── Сайт: что сейчас в эфире для игрока ──────────────────────────────────────
create or replace function public.rpc_tv_live()
returns jsonb language plpgsql security definer set search_path to '' as $$
declare me public.profiles; q public.tv_quizzes; a public.tv_quiz_answers; t timestamptz := clock_timestamp(); ch jsonb;
begin
  me := private.caller();
  perform private.tv_quiz_settle(t);
  select * into q from public.tv_quizzes where opens_at <= t and closes_at > t - interval '90 seconds' order by started_at desc limit 1;
  if q.id is not null then select * into a from public.tv_quiz_answers where quiz_id = q.id and user_id = me.id; end if;
  ch := private.tv_challenge_now(t);
  if ch is not null then
    ch := ch || jsonb_build_object('mine', exists (select 1 from public.tv_challenges where id = (ch ->> 'id')::uuid and winner_id = me.id));
  end if;
  return jsonb_build_object('server_time', t,
    'quiz', case when q.id is null then null else jsonb_build_object('id', q.id, 'question', q.question, 'options', q.options,
      'closes_at', q.closes_at, 'open', t < q.closes_at, 'my_choice', a.choice,
      'correct', case when t >= q.closes_at then q.correct end,
      'my_place', a.place, 'my_reward', case when q.settled_at is not null then coalesce(a.reward, 0) end,
      'prizes', q.prizes) end,
    'challenge', ch);
end $$;
revoke all on function public.rpc_tv_live() from public, anon;
grant execute on function public.rpc_tv_live() to authenticated;

-- ── Плашки на ТВ: пасхалки + викторина + челлендж ───────────────────────────
create or replace function private.tv_awards_feed() returns jsonb language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(s.x order by s.x->>'found_at'), '[]') from (
    select e.value as x from jsonb_array_elements(private.egg_feed()) e
    union all
    select jsonb_build_object('id', 'quiz:' || a.quiz_id || ':' || a.user_id, 'name', coalesce(nullif(trim(p.display_name), ''), p.username::text),
      'title', 'Викторина', 'kind', 'quiz', 'place', a.place, 'reward', a.reward, 'found_at', q.settled_at) as x
    from public.tv_quiz_answers a join public.tv_quizzes q on q.id = a.quiz_id join public.profiles p on p.id = a.user_id
    where a.place is not null and q.settled_at > now() - interval '1 day'
    union all
    select jsonb_build_object('id', 'chal:' || c.id, 'title', c.title, 'kind', 'challenge', 'reward', c.reward,
      'min_bet', c.min_bet, 'found_at', c.created_at) as x
    from public.tv_challenges c where c.created_at > now() - interval '1 day'
    union all
    select jsonb_build_object('id', 'chalwin:' || c.id, 'name', coalesce(nullif(trim(p.display_name), ''), p.username::text),
      'title', c.title, 'kind', 'challenge_win', 'reward', c.reward, 'found_at', c.won_at) as x
    from public.tv_challenges c join public.profiles p on p.id = c.winner_id where c.won_at > now() - interval '1 day'
  ) s
$$;

-- ── Тик эфира ───────────────────────────────────────────────────────────────
do $$
declare d text := pg_get_functiondef('private.tv_broadcast_tick(timestamptz)'::regprocedure);
  a text := '''egg_feed'', private.egg_feed());';
  b text := '  select user_id into host_id from public.tv_host_state where id;';
  c text := '    hb := private.tv_flash_frame(t);';
  e text := 'values ((v->>''id'')::uuid, ''news'', ''flash'', t, (v->>''duration'')::int, ''started'');';
  f text := 'h.source = ''flash'' and h.started_at >= hour_start + interval ''30 minutes''';
  g text := 'and h.source is distinct from ''flash''))';
begin
  if position(a in d) = 0 or position(b in d) = 0 or position(c in d) = 0 or position(e in d) = 0 or position(f in d) = 0 or position(g in d) = 0 then
    raise exception 'tv_broadcast_tick: fragments not found';
  end if;
  d := replace(d, a, '''egg_feed'', private.tv_awards_feed(), ''quiz'', private.tv_quiz_live(t), ''challenge'', private.tv_challenge_now(t));');
  d := replace(d, b, b || '
  begin
    perform private.tv_challenge_ensure(ss, t);
    perform private.tv_quiz_settle(t);
  exception when others then
    err := left(''quiz/challenge: '' || sqlerrm, 300);
  end;');
  d := replace(d, c, '    begin
      hb := private.tv_quiz_start(t);
    exception when others then
      hb := null;
      err := left(''quiz: '' || sqlerrm, 300);
    end;
    if hb is null then hb := private.tv_flash_frame(t); end if;');
  d := replace(d, e, 'values ((v->>''id'')::uuid, ''news'', case when v->''show'' ? ''quiz'' then ''quiz'' else ''flash'' end, t, (v->>''duration'')::int, ''started'');');
  d := replace(d, f, 'h.source in (''flash'', ''quiz'') and h.started_at >= hour_start + interval ''30 minutes''');
  d := replace(d, g, 'and h.source is distinct from ''flash'' and h.source is distinct from ''quiz''))');
  execute d;
end $$;

-- Выключено до выкладки сайта и ТВ (иначе вопрос в эфире, а ответить негде). Включение:
-- update public.system_settings set value = 'true' where key in ('tv_quiz', 'tv_challenge');
insert into public.system_settings (key, value) values ('tv_quiz', 'false'::jsonb), ('tv_challenge', 'false'::jsonb)
on conflict (key) do update set value = excluded.value;
