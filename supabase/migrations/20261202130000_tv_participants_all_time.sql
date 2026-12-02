-- TV: таблица игроков «за всё время» вместо почти дублирующих «последних 24 часов».
-- last_24h оставлен в ответе для совместимости со старым кэшем телевизора.
create or replace function public.tv_stats_participants_v2(p_viewer uuid)
 returns jsonb
 language sql
 stable security definer
 set search_path to ''
as $function$
with allowed as (select 1 from public.tv_office_viewers v join public.profiles p on p.id=v.user_id where v.user_id=p_viewer and v.enabled and p.status='active'),
bounds as (select 'today' name,date_trunc('day',now() at time zone 'Asia/Nicosia') at time zone 'Asia/Nicosia' lo
 union all select 'last_24h',now()-interval '24 hours'
 union all select 'all_time','-infinity'::timestamptz),
s as (select b.name,p.id,p.display_name,p.avatar,count(*) rounds,sum(r.bet_total) wagered,sum(r.payout) paid
 from bounds b join public.casino_rounds r on r.finished_at>=b.lo and r.finished_at<=now() and r.status='finished'
 join public.profiles p on p.id=r.user_id and p.status='active'
 join public.tv_participant_consent c on c.user_id=p.id and c.enabled
 where exists(select 1 from allowed) group by b.name,p.id,p.display_name,p.avatar),
a as (select name,jsonb_agg(jsonb_build_object('name',display_name,'avatar',avatar,'rounds',rounds,'wagered',wagered,'paid',paid,'player_net',paid-wagered,'house_net',wagered-paid)
  order by case when name='all_time' then paid-wagered end desc nulls last, rounds desc,display_name,id) items from s group by name)
select case when exists(select 1 from allowed) then (select jsonb_object_agg(b.name,coalesce(a.items,'[]'::jsonb)) from bounds b left join a on a.name=b.name) else null end;
$function$;
