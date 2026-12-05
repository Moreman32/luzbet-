-- Страница «Пасхалки»: блок мандаринов (новогодняя охота, учёт в ny_mandarins / ny_mandarin_winners).
create or replace function private.egg_hunt_mandarins(p_user uuid) returns jsonb
language sql stable security definer set search_path to '' as $$
  select jsonb_build_object(
    'season', private.ny_season(),
    'mine', (select coalesce(jsonb_agg(spot order by spot), '[]') from public.ny_mandarins where user_id = p_user),
    'prize', (private.setting('ny_mandarin_prize', '1231'))::bigint,
    'first_prize', (private.setting('ny_mandarin_first_prize', '2027'))::bigint,
    'winners', (select coalesce(jsonb_agg(jsonb_build_object('place', w.place, 'prize', w.prize,
        'name', coalesce(nullif(trim(p.display_name), ''), p.username::text)) order by w.place), '[]')
      from public.ny_mandarin_winners w join public.profiles p on p.id = w.user_id),
    'players', (select coalesce(jsonb_agg(x.j order by x.n desc, x.last), '[]') from (
        select jsonb_build_object('name', coalesce(nullif(trim(p.display_name), ''), p.username::text), 'n', count(*)) j, count(*) n, max(m.found_at) last
        from public.ny_mandarins m join public.profiles p on p.id = m.user_id
        where p.status <> 'disabled' and not exists (select 1 from public.tv_host_state h where h.user_id = m.user_id)
        group by p.id, p.display_name, p.username) x))
$$;

do $$
declare d text := pg_get_functiondef('public.rpc_egg_hunt()'::regprocedure);
  a text := '    ''pool'', (select coalesce(sum(reward), 0) from public.egg_catalog),';
begin
  if position(a in d) = 0 then raise exception 'rpc_egg_hunt: fragment not found'; end if;
  d := replace(d, a, a || '
    ''mandarins'', private.egg_hunt_mandarins(me.id),');
  execute d;
end $$;
