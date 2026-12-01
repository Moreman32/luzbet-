-- Срочные новости: ирония над решениями героя. Фраза может содержать {кто}:
-- на публичном экране → «Игрок/игрок», на офисном (office.parts) → имя героя.
create or replace function private.tv_show_breaking(r public.casino_rounds, who text, ss public.tv_show_settings, t timestamptz, test boolean default false)
returns jsonb language plpgsql volatile set search_path = '' as $$
declare net bigint := r.payout - r.bet_total; win boolean := r.payout > r.bet_total; quip text; d int; amount text; lead text; hero text; office_quip text;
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
  -- {кто}: на публичном экране «Игрок/игрок», на офисном — имя героя.
  hero := nullif(split_part(trim(coalesce(who, '')), ' ', 1), '');
  office_quip := case when hero is not null then replace(quip, '{кто}', hero) end;
  quip := replace(regexp_replace(quip, '(^|[.!?…]\s+)\{кто\}', '\1Игрок', 'g'), '{кто}', 'игрок');
  lead := 'В игре «' || private.tv_show_game_name(r.game_slug) || '» ' || case when win then 'выиграно ' else 'проиграно ' end || amount || ' ЛК. ';
  d := case when test then 90 else ss.breaking_seconds end;
  return jsonb_build_object(
    'id', gen_random_uuid(), 'kind', 'breaking', 'duration', d, 'started_at', t, 'ends_at', t + make_interval(secs => d),
    'round_id', r.id, 'test', test,
    'show', jsonb_build_object('title', 'Срочные новости', 'program', 'breaking', 'intro', 'breaking-news',
      'pose', case when win then 'shocked' else 'emergency' end, 'win', win, 'amount', amount,
      'game_name', private.tv_show_game_name(r.game_slug),
      'headline', case when win then 'Крупный выигрыш: +' else 'Крупный проигрыш: −' end || amount || ' ЛК',
      'parts', jsonb_build_array(lead || quip),
      'title_seconds', 6, 'part_seconds', d - 6, 'gap_seconds', 0),
    'replay', private.tv_show_replay(r),
    'office', case when ss.show_names and who is not null then jsonb_build_object('name', who, 'parts', jsonb_build_array(lead || coalesce(office_quip, quip))) else null end,
    'script', jsonb_build_object('program', 'breaking', 'fiction', false,
      'headline', case when win then 'Крупный выигрыш: +' else 'Крупный проигрыш: −' end || amount || ' ЛК',
      'body', quip, 'ticker', 'Срочно · ' || private.tv_show_game_name(r.game_slug)));
end $$;


create or replace function public.svc_tv_breaking_ingest(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare x jsonb; n int := 0; line text; g text;
begin
  for x in select * from jsonb_array_elements(coalesce(p->'lines', '[]'::jsonb)) loop
    line := regexp_replace(trim(coalesce(x->>'text', '')), '\s+', ' ', 'g');
    g := x->>'game';
    continue when g not in ('roulette','blackjack','crash','dice','plinko','mines','horse','higher_lower','businka_slots');
    continue when char_length(line) not between 10 and 180 or private.tv_show_has_cat(line) or line ~ '\d{3}';
    -- герой — только как {кто}, максимум один раз; других подстановок нет
    continue when (char_length(line) - char_length(replace(line, '{кто}', ''))) / char_length('{кто}') > 1
               or replace(line, '{кто}', '') ~ '[{}]';
    insert into public.tv_show_breaking_lines(game, win, line, model)
    values (g, coalesce((x->>'win')::boolean, true), line, left(p->>'model', 120))
    on conflict do nothing;
    if found then n := n + 1; end if;
  end loop;
  insert into public.tv_show_log(ok, model, cost, error)
  values (true, left(p->>'model', 120), coalesce((p->>'cost')::numeric, 0), 'breaking_lines: ' || n);
  return jsonb_build_object('ok', true, 'added', n);
end $$;

revoke all on function public.svc_tv_breaking_ingest(jsonb) from public, anon, authenticated;
grant execute on function public.svc_tv_breaking_ingest(jsonb) to service_role;
