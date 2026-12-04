-- Пользователь против урезания эфира в 3 раза: возвращаем вчерашнее поведение настройками.
-- Каждый час: 3 анекдота, затем «Ставка ведущего» (5 ставок); срочные 10 мин; окно 9–18; «Молния» выключена.
insert into public.system_settings(key, value) values ('tv_jokes_per_show', '3'::jsonb), ('tv_flash', 'false'::jsonb)
on conflict (key) do update set value = excluded.value;
update public.tv_schedule set format = 'joke_hostbet';
update public.tv_show_settings set breaking_seconds = 600, ends = 18 where id;
update public.tv_host_state set bets = 5 where id;
do $$
declare d text := pg_get_functiondef('private.tv_flash_frame(timestamptz)'::regprocedure);
begin
  if position('begin
  host := ' in d) = 0 then raise exception 'tv_flash_frame: fragment not found'; end if;
  d := replace(d, 'begin
  host := ', 'begin
  if not coalesce((private.setting(''tv_flash'', ''true''::jsonb))::text::boolean, true) then return null; end if;
  host := ');
  execute d;
end $$;
