-- Адвент 2026: приз разыгрывается в момент открытия ячейки (честный рандом).
-- Лимит: один и тот же приз не больше 3 раз у одного человека (включая 🚨).
-- Неоткрытые ячейки не хранят приз заранее.

create table if not exists private.advent_2026_prizes (
  title text primary key,
  description text not null
);
revoke all on private.advent_2026_prizes from public, anon, authenticated;

insert into private.advent_2026_prizes(title, description)
select distinct title, description from backup_20261201.advent_2026_gifts
on conflict (title) do update set description = excluded.description;

create or replace function public.advent_2026_state(p_day date default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare u uuid := auth.uid(); d date := (now() at time zone 'Asia/Nicosia')::date; n text; cards jsonb;
  pt text; pd text;
begin
select m.name into n from public.advent_2026_members m join public.profiles p on p.id=m.user_id where m.user_id=u and p.status='active';
if n is null then raise exception 'forbidden'; end if;
if p_day is not null then
  if p_day<>d or extract(isodow from d)>5 or not exists(select 1 from public.advent_2026_gifts g where g.user_id=u and g.day=d) then raise exception 'day_locked'; end if;
  -- блокировка ячейки: параллельные открытия одного человека идут по очереди
  perform 1 from public.advent_2026_gifts g where g.user_id=u and g.day=d for update;
  if not exists(select 1 from public.advent_2026_openings o where o.user_id=u and o.day=d) then
    select p.title, p.description into pt, pd
    from private.advent_2026_prizes p
    where (select count(*) from public.advent_2026_openings o join public.advent_2026_gifts g using(user_id,day)
           where o.user_id=u and g.title=p.title) < 3
    order by random() limit 1;
    if pt is null then raise exception 'no_prizes_left'; end if;
    update public.advent_2026_gifts g set title=pt, description=pd where g.user_id=u and g.day=d;
    insert into public.advent_2026_openings(user_id,day) values(u,d) on conflict do nothing;
  end if;
end if;
select coalesce(jsonb_agg(jsonb_build_object('day',g.day,'opened',o.day is not null,'title',case when o.day is not null then g.title end,'description',case when o.day is not null then g.description end) order by g.day),'[]'::jsonb) into cards from public.advent_2026_gifts g left join public.advent_2026_openings o using(user_id,day) where g.user_id=u;
return jsonb_build_object('name',n,'today',d,'cards',cards);
end $function$;

-- Стираем заранее разложенные призы в неоткрытых ячейках.
update public.advent_2026_gifts g set title='🎁 Сюрприз', description=''
where not exists(select 1 from public.advent_2026_openings o where o.user_id=g.user_id and o.day=g.day);
