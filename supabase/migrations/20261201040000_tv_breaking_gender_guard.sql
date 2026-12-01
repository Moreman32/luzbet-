-- Срочные новости: фразы с {кто} не должны выдавать род героя (решил/решила/показывал).
create or replace function private.tv_breaking_gendered(line text) returns boolean
language sql immutable set search_path = '' as $$
  -- глагол прошедшего времени в пределах трёх слов после {кто} или прямо перед ним
  select lower(line) ~ '\{кто\}(\s+[а-яё«»"-]+){0,2}\s+[а-яё]+(л|ла|лся|лась|сь)([\s,.:;!?»"]|$)'
      or lower(line) ~ '[а-яё]+(л|ла)\s+\{кто\}'
$$;

create or replace function public.svc_tv_breaking_ingest(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare x jsonb; n int := 0; line text; g text;
begin
  for x in select * from jsonb_array_elements(coalesce(p->'lines', '[]'::jsonb)) loop
    line := regexp_replace(trim(coalesce(x->>'text', '')), '\s+', ' ', 'g');
    g := x->>'game';
    continue when g not in ('roulette','blackjack','crash','dice','plinko','mines','horse','higher_lower','businka_slots');
    continue when char_length(line) not between 10 and 180 or private.tv_show_has_cat(line) or line ~ '\d{3}';
    continue when (char_length(line) - char_length(replace(line, '{кто}', ''))) / char_length('{кто}') > 1
               or replace(line, '{кто}', '') ~ '[{}]'
               or private.tv_breaking_gendered(line);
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
revoke all on function private.tv_breaking_gendered(text) from public, anon, authenticated;

delete from public.tv_show_breaking_lines where used_at is null and private.tv_breaking_gendered(line);
