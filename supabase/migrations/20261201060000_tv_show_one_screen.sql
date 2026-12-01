-- Выпуск ведущего: до трёх целых шуток подряд, каждая на одном экране part_seconds (5 минут).
-- Шутка печатается строка за строкой (подводка → развитие → панчлайн) и висит целиком.
-- Раньше одна шутка шла частями 17 минут. Вызывается из tv_broadcast_tick с первой шуткой j;
-- ещё до двух готовых шуток берутся из очереди и помечаются показанными.
create or replace function private.tv_show_frame(j public.tv_show_jokes, ss public.tv_show_settings, t timestamptz)
returns jsonb language plpgsql set search_path = '' as $$
declare extra public.tv_show_jokes; bodies jsonb; heads jsonb; ids uuid[] := array[j.id]; d int;
begin
  bodies := jsonb_build_array(array_to_string(j.parts, E'\n'));
  heads := jsonb_build_array(j.headline);
  for extra in select * from public.tv_show_jokes
               where status = 'ready' and id <> j.id
               order by (source = 'ai') desc, created_at limit 2 for update skip locked loop
    bodies := bodies || jsonb_build_array(array_to_string(extra.parts, E'\n'));
    heads := heads || jsonb_build_array(extra.headline);
    ids := ids || extra.id;
    update public.tv_show_jokes set status = 'aired', aired_at = t where id = extra.id;
  end loop;
  d := ss.title_seconds + jsonb_array_length(bodies) * ss.part_seconds;
  return jsonb_build_object(
    'id', gen_random_uuid(), 'kind', 'news', 'duration', d, 'started_at', t,
    'ends_at', t + make_interval(secs => d), 'joke_id', j.id, 'joke_ids', to_jsonb(ids),
    'show', jsonb_build_object('title', j.show_title, 'program', j.program, 'intro', private.tv_show_intro(j.program),
      'pose', private.tv_show_pose(j.program), 'headline', j.headline, 'headlines', heads, 'parts', bodies,
      'title_seconds', ss.title_seconds, 'part_seconds', ss.part_seconds, 'gap_seconds', 0),
    'script', jsonb_build_object('program', j.program, 'fiction', true, 'headline', j.headline,
      'body', left(array_to_string(j.parts, ' '), 250), 'ticker', j.show_title));
end $$;
