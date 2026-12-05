-- Страница «Пасхалки»: все секреты с премией, кто сколько нашёл, первый нашедший и мои находки.
create or replace function public.rpc_egg_hunt()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare me public.profiles;
begin
  me := private.caller();
  return jsonb_build_object(
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', c.id, 'kind', c.kind, 'title', c.title, 'reward', c.reward,
        'mine', exists (select 1 from public.egg_finds f where f.egg_id = c.id and f.user_id = me.id),
        'finders', (select count(*) from public.egg_finds f where f.egg_id = c.id),
        'first', (select coalesce(nullif(trim(p.display_name), ''), p.username::text) from public.egg_finds f
                   join public.profiles p on p.id = f.user_id where f.egg_id = c.id order by f.found_at limit 1)
      ) order by c.sort), '[]') from public.egg_catalog c),
    'found', (select count(*) from public.egg_finds where user_id = me.id),
    'total', (select count(*) from public.egg_catalog),
    'earned', (select coalesce(sum(reward), 0) from public.egg_finds where user_id = me.id),
    'pool', (select coalesce(sum(reward), 0) from public.egg_catalog),
    'leaders', (select coalesce(jsonb_agg(l.x order by l.rn), '[]') from (
        select jsonb_build_object('name', coalesce(nullif(trim(p.display_name), ''), p.username::text), 'n', count(*), 'sum', sum(f.reward)) x,
               row_number() over (order by count(*) desc, min(f.found_at)) rn
        from public.egg_finds f join public.profiles p on p.id = f.user_id
        where p.status <> 'disabled' and not exists (select 1 from public.tv_host_state h where h.user_id = f.user_id)
        group by p.id, p.display_name, p.username order by count(*) desc, min(f.found_at) limit 5) l));
end $$;
revoke all on function public.rpc_egg_hunt() from public, anon;
grant execute on function public.rpc_egg_hunt() to authenticated;
