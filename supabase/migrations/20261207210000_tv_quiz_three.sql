-- Викторина: 3 вопроса подряд в :30 (по 45 с на ответ и 12 с на разбор), MySQL-вопросы первыми.
-- Каждый вопрос — отдельная строка tv_quizzes, так что ответы, итоги и призы (500/400/300 за вопрос) не меняются.

-- Сначала пройдём новые вопросы про MySQL: старым неиспользованным ставим отметку «был».
update public.tv_quiz_questions set used_at = now() - interval '1 day'
 where used_at is null and id < (select min(id) from public.tv_quiz_questions where question = 'Какой движок таблиц по умолчанию в MySQL 8?');

create or replace function private.tv_quiz_start(t timestamptz default now())
returns jsonb language plpgsql security definer set search_path to '' as $$
declare qq public.tv_quiz_questions; opts jsonb; corr int; qid uuid; title int := 3; ask int := 45; reveal int := 12;
  n int := greatest(1, least(5, coalesce((private.setting('tv_quiz_questions', '3'::jsonb))::text::int, 3)));
  i int := 0; set_ jsonb := '[]'; o timestamptz; dur int; first_q text;
begin
  if not coalesce((private.setting('tv_quiz', 'true'::jsonb))::text::boolean, true) then return null; end if;
  for qq in select * from public.tv_quiz_questions order by used_at nulls first, random() limit n for update skip locked loop
    update public.tv_quiz_questions set used_at = t where id = qq.id;
    with p as (select v, x - 1 as x, random() r from jsonb_array_elements(qq.options) with ordinality e(v, x)),
         s as (select v, x, row_number() over (order by r) - 1 as k from p)
    select jsonb_agg(v order by k), max(k) filter (where x = qq.correct) into opts, corr from s;
    o := t + make_interval(secs => title + i * (ask + reveal));
    insert into public.tv_quizzes (question_id, question, options, correct, started_at, opens_at, closes_at)
    values (qq.id, qq.question, opts, corr, t, o, o + make_interval(secs => ask))
    returning tv_quizzes.id into qid;
    set_ := set_ || jsonb_build_array(jsonb_build_object('id', qid, 'question', qq.question, 'options', opts,
      'opens_at', o, 'closes_at', o + make_interval(secs => ask), 'prizes', '[500, 400, 300]'::jsonb));
    first_q := coalesce(first_q, qq.question);
    i := i + 1;
  end loop;
  if i = 0 then return null; end if;
  dur := title + i * (ask + reveal);
  return jsonb_build_object('id', gen_random_uuid(), 'kind', 'news', 'duration', dur, 'started_at', t,
    'ends_at', t + make_interval(secs => dur),
    'show', jsonb_build_object('title', 'Викторина', 'program', 'news', 'intro', 'science', 'pose', 'professor',
      'headline', first_q, 'headlines', jsonb_build_array(first_q), 'parts', jsonb_build_array(first_q),
      'title_seconds', title, 'part_seconds', dur - title, 'gap_seconds', 0,
      'quiz', set_ -> 0, 'quizzes', set_),
    'script', jsonb_build_object('program', 'news', 'fiction', false, 'headline', 'Викторина', 'body', left(first_q, 250), 'ticker', 'Викторина'));
end $$;

-- Текущий вопрос — последний открывшийся (у вопросов одной викторины общий started_at).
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
  from (select null) z left join lateral (select * from public.tv_quizzes x where x.opens_at <= t and x.closes_at > t - interval '2 minutes'
    order by x.opens_at desc limit 1) q on true
$$;

do $$
declare d text := pg_get_functiondef('public.rpc_tv_live()'::regprocedure);
  a text := 'select * into q from public.tv_quizzes where opens_at <= t and closes_at > t - interval ''90 seconds'' order by started_at desc limit 1;';
  b text := '    ''challenge'', ch);';
begin
  if position(a in d) = 0 or position(b in d) = 0 then raise exception 'rpc_tv_live: fragments not found'; end if;
  d := replace(d, a, 'select * into q from public.tv_quizzes where opens_at <= t and closes_at > t - interval ''90 seconds'' order by opens_at desc limit 1;');
  -- Призы за предыдущие вопросы той же викторины — чтобы сайт показал уведомление, даже если уже идёт следующий вопрос.
  d := replace(d, b, '    ''challenge'', ch,
    ''rewards'', (select coalesce(jsonb_agg(jsonb_build_object(''id'', x.quiz_id, ''place'', x.place, ''reward'', x.reward)), ''[]'')
      from public.tv_quiz_answers x join public.tv_quizzes z on z.id = x.quiz_id
      where x.user_id = me.id and x.reward > 0 and z.settled_at > t - interval ''10 minutes''));');
  execute d;
end $$;
