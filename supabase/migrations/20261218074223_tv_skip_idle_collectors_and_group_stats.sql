set local lock_timeout='1s';
set local statement_timeout='15s';
do $pre$
begin
 if pg_get_functiondef('public.tv_stats_snapshot_v2()'::regprocedure) is distinct from $old$CREATE OR REPLACE FUNCTION public.tv_stats_snapshot_v2()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET work_mem TO '8MB'
AS $function$
with anchor as (select now() t,now() at time zone 'Asia/Nicosia' local_now),
bounds as (
 select 'today' name,date_trunc('day',local_now) at time zone 'Asia/Nicosia' lo,t hi from anchor
 union all select 'last_24h',t-interval '24 hours',t from anchor
 union all select 'week',date_trunc('week',local_now) at time zone 'Asia/Nicosia',t from anchor
 union all select 'month',date_trunc('month',local_now) at time zone 'Asia/Nicosia',t from anchor
 union all select 'all_time','-infinity'::timestamptz,t from anchor
), r as materialized (select * from private.tv_analytics_rounds),
periods as (select b.name,private.tv_metrics(count(r.ts),count(distinct r.player),sum(r.wagered),sum(r.paid),count(*) filter(where r.source='legacy')) stats
 from bounds b left join r on r.ts>=b.lo and r.ts<=b.hi group by b.name),
g as (select b.name,r.game,private.tv_metrics(count(*),count(distinct player),sum(wagered),sum(paid),count(*) filter(where source='legacy')) stats
 from bounds b join r on r.ts>=b.lo and r.ts<=b.hi group by b.name,r.game),
games as (select name,jsonb_agg(jsonb_build_object('game',game)||stats order by (stats->>'rounds')::bigint desc,game) items from g group by name),
h as (select extract(hour from ts at time zone 'Asia/Nicosia')::int hkey,count(*) rounds,sum(wagered) wagered,sum(paid) paid
 from r,anchor where ts>=date_trunc('day',local_now) at time zone 'Asia/Nicosia' group by 1),
d as (select (ts at time zone 'Asia/Nicosia')::date as dkey,count(*) rounds,sum(wagered) wagered,sum(paid) paid
 from r,anchor where ts>=((local_now::date-13)::timestamp at time zone 'Asia/Nicosia') group by 1)
select jsonb_build_object('version',2,'data_version','tv-analytics-2.0','generated_at',now(),'timezone','Asia/Nicosia','personal_data',false,
 'today',(select stats from periods where name='today'),'last_24h',(select stats from periods where name='last_24h'),
 'week',(select stats from periods where name='week'),'month',(select stats from periods where name='month'),'all_time',(select stats from periods where name='all_time'),
 'hourly',(select jsonb_agg(jsonb_build_object('hour',x,'rounds',coalesce(h.rounds,0),'wagered',coalesce(h.wagered,0),'paid',coalesce(h.paid,0),'player_net',coalesce(h.paid,0)-coalesce(h.wagered,0)) order by x) from generate_series(0,23) x left join h on h.hkey=x),
 'daily',(select jsonb_agg(jsonb_build_object('day',v.dkey,'rounds',coalesce(d.rounds,0),'wagered',coalesce(d.wagered,0),'paid',coalesce(d.paid,0),'player_net',coalesce(d.paid,0)-coalesce(d.wagered,0)) order by v.dkey) from (select local_now::date-x as dkey from anchor,generate_series(0,13) x) v left join d on d.dkey=v.dkey),
 'games',(select jsonb_object_agg(b.name,coalesce(games.items,'[]'::jsonb)) from bounds b left join games on games.name=b.name),
 'participants',null,
 'editorial_events',(select coalesce(jsonb_agg(jsonb_build_object('kind',kind,'count',n,'latest_at',latest)),'[]'::jsonb) from
 (select kind,count(*) n,max(occurred_at) latest from public.tv_events,anchor
 where occurred_at>=date_trunc('day',local_now) at time zone 'Asia/Nicosia' and occurred_at<=t
 and kind in ('round_completed','activity_digest') and status<>'dead' group by kind) e),
 'limitations',jsonb_build_array('Исторические суммы до 25.09.2026 не подтверждены: показаны только раунды и активность.','Периоды рассчитаны по времени завершения раунда.'));
$function$
$old$ then raise exception 'Unexpected stats definition';end if;
 if (select count(*) from cron.job where username=current_user and active and
 (jobname,command) in (('luzbet-tv-event-collector','select public.tv_collect_events();'),('luzbet-tv-editorial-collector','select public.tv_collect_editorial_events();'),('luzbet-tv-record-collector','select public.tv_collect_records();')))<>3 then raise exception 'Unexpected cron jobs';end if;
 if (select public.tv_stats_snapshot_v2() is distinct from (with anchor as (select now() t,now() at time zone 'Asia/Nicosia' local_now),
bounds as (
 select 'today' name,date_trunc('day',local_now) at time zone 'Asia/Nicosia' lo,t hi from anchor
 union all select 'last_24h',t-interval '24 hours',t from anchor
 union all select 'week',date_trunc('week',local_now) at time zone 'Asia/Nicosia',t from anchor
 union all select 'month',date_trunc('month',local_now) at time zone 'Asia/Nicosia',t from anchor
 union all select 'all_time','-infinity'::timestamptz,t from anchor
), r as materialized (select min(ts) ts,game,player,sum(wagered) wagered,sum(paid) paid,
 count(*) n,count(*) filter(where source='legacy') legacy_n
 from private.tv_analytics_rounds cross join anchor
 group by game,player,(ts at time zone 'Asia/Nicosia')::date,
 (ts>=t-interval '24 hours'),(ts<=t),
 case when ts>=date_trunc('day',local_now) at time zone 'Asia/Nicosia'
 then extract(hour from ts at time zone 'Asia/Nicosia') end),
periods as (select b.name,private.tv_metrics(coalesce(sum(r.n),0)::bigint,count(distinct r.player),sum(r.wagered),sum(r.paid),coalesce(sum(r.legacy_n),0)::bigint) stats
 from bounds b left join r on r.ts>=b.lo and r.ts<=b.hi group by b.name),
g as (select b.name,r.game,private.tv_metrics(sum(r.n)::bigint,count(distinct player),sum(wagered),sum(paid),sum(r.legacy_n)::bigint) stats
 from bounds b join r on r.ts>=b.lo and r.ts<=b.hi group by b.name,r.game),
games as (select name,jsonb_agg(jsonb_build_object('game',game)||stats order by (stats->>'rounds')::bigint desc,game) items from g group by name),
h as (select extract(hour from ts at time zone 'Asia/Nicosia')::int hkey,sum(n)::bigint rounds,sum(wagered) wagered,sum(paid) paid
 from r,anchor where ts>=date_trunc('day',local_now) at time zone 'Asia/Nicosia' group by 1),
d as (select (ts at time zone 'Asia/Nicosia')::date as dkey,sum(n)::bigint rounds,sum(wagered) wagered,sum(paid) paid
 from r,anchor where ts>=((local_now::date-13)::timestamp at time zone 'Asia/Nicosia') group by 1)
select jsonb_build_object('version',2,'data_version','tv-analytics-2.0','generated_at',now(),'timezone','Asia/Nicosia','personal_data',false,
 'today',(select stats from periods where name='today'),'last_24h',(select stats from periods where name='last_24h'),
 'week',(select stats from periods where name='week'),'month',(select stats from periods where name='month'),'all_time',(select stats from periods where name='all_time'),
 'hourly',(select jsonb_agg(jsonb_build_object('hour',x,'rounds',coalesce(h.rounds,0),'wagered',coalesce(h.wagered,0),'paid',coalesce(h.paid,0),'player_net',coalesce(h.paid,0)-coalesce(h.wagered,0)) order by x) from generate_series(0,23) x left join h on h.hkey=x),
 'daily',(select jsonb_agg(jsonb_build_object('day',v.dkey,'rounds',coalesce(d.rounds,0),'wagered',coalesce(d.wagered,0),'paid',coalesce(d.paid,0),'player_net',coalesce(d.paid,0)-coalesce(d.wagered,0)) order by v.dkey) from (select local_now::date-x as dkey from anchor,generate_series(0,13) x) v left join d on d.dkey=v.dkey),
 'games',(select jsonb_object_agg(b.name,coalesce(games.items,'[]'::jsonb)) from bounds b left join games on games.name=b.name),
 'participants',null,
 'editorial_events',(select coalesce(jsonb_agg(jsonb_build_object('kind',kind,'count',n,'latest_at',latest)),'[]'::jsonb) from
 (select kind,count(*) n,max(occurred_at) latest from public.tv_events,anchor
 where occurred_at>=date_trunc('day',local_now) at time zone 'Asia/Nicosia' and occurred_at<=t
 and kind in ('round_completed','activity_digest') and status<>'dead' group by kind) e),
 'limitations',jsonb_build_array('Исторические суммы до 25.09.2026 не подтверждены: показаны только раунды и активность.','Периоды рассчитаны по времени завершения раунда.')))) then raise exception 'Statistics mismatch'; end if;
end $pre$;
create table private.tv_collector_runs (
  task text primary key, signature jsonb not null, checked_at timestamptz not null
);
alter table private.tv_collector_runs enable row level security;
revoke all on private.tv_collector_runs from public,anon,authenticated,service_role;

create function private.tv_collect_if_changed(task_name text)
returns integer language plpgsql security invoker set search_path='' as $body$
declare
  sig jsonb; prev private.tv_collector_runs; n int; guard bigint;
begin
  guard := case task_name when 'events' then 748320261128 when 'editorial' then 748320261129 when 'records' then 748320261130 end;
  if guard is null then raise exception 'Invalid TV collector'; end if;
  if not pg_try_advisory_xact_lock(guard) then return 0; end if;
  -- Sample before collecting so concurrent changes can only cause extra work.
  select jsonb_build_array(
    (select collect_since from public.tv_event_config where singleton),
    (select stats_reset from pg_stat_database where datname=current_database()),
    case when task_name='editorial' then date_trunc('hour',now(),'UTC') end,
    (select jsonb_object_agg(c.relname,jsonb_build_array(c.oid,
      pg_stat_get_tuples_inserted(c.oid), pg_stat_get_tuples_updated(c.oid),
      pg_stat_get_tuples_deleted(c.oid)))
     from pg_class c where c.oid=any(case when task_name='events' then
      array['public.casino_rounds'::regclass,'public.wallet_transactions'::regclass,
        'public.advent_2026_openings'::regclass,'public.line_events'::regclass]
      else array['public.casino_rounds'::regclass] end)),
    pg_stat_get_tuples_deleted('public.tv_events'::regclass)
  ) into sig;
  select * into prev from private.tv_collector_runs where task=task_name;
  if current_setting('track_counts')='on' and prev.signature=sig
     and prev.checked_at between now()-interval '14 minutes' and now()
  then return 0; end if;
  n := case task_name when 'events' then public.tv_collect_events()
       when 'editorial' then public.tv_collect_editorial_events()
       when 'records' then public.tv_collect_records() end;
  insert into private.tv_collector_runs(task,signature,checked_at) values(task_name,sig,now())
  on conflict(task) do update set signature=excluded.signature,checked_at=excluded.checked_at;
  return n;
end $body$;
revoke all on function private.tv_collect_if_changed(text) from public,anon,authenticated,service_role;
do $test$
declare k text; v jsonb;
begin
 -- Run in a subtransaction and undo all sample writes.
 begin
 foreach k in array array['events','editorial','records'] loop
  perform private.tv_collect_if_changed(k);
  select signature into strict v from private.tv_collector_runs where task=k;
  if private.tv_collect_if_changed(k)<>0 then raise exception 'Unexpected duplicate events'; end if;
 end loop;
 raise sqlstate 'Z0001' using message='rollback test';
 exception when sqlstate 'Z0001' then null;
 end;
end $test$;
CREATE OR REPLACE FUNCTION public.tv_stats_snapshot_v2()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET work_mem TO '8MB'
AS $function$
with anchor as (select now() t,now() at time zone 'Asia/Nicosia' local_now),
bounds as (
 select 'today' name,date_trunc('day',local_now) at time zone 'Asia/Nicosia' lo,t hi from anchor
 union all select 'last_24h',t-interval '24 hours',t from anchor
 union all select 'week',date_trunc('week',local_now) at time zone 'Asia/Nicosia',t from anchor
 union all select 'month',date_trunc('month',local_now) at time zone 'Asia/Nicosia',t from anchor
 union all select 'all_time','-infinity'::timestamptz,t from anchor
), r as materialized (select min(ts) ts,game,player,sum(wagered) wagered,sum(paid) paid,
 count(*) n,count(*) filter(where source='legacy') legacy_n
 from private.tv_analytics_rounds cross join anchor
 group by game,player,(ts at time zone 'Asia/Nicosia')::date,
 (ts>=t-interval '24 hours'),(ts<=t),
 case when ts>=date_trunc('day',local_now) at time zone 'Asia/Nicosia'
 then extract(hour from ts at time zone 'Asia/Nicosia') end),
periods as (select b.name,private.tv_metrics(coalesce(sum(r.n),0)::bigint,count(distinct r.player),sum(r.wagered),sum(r.paid),coalesce(sum(r.legacy_n),0)::bigint) stats
 from bounds b left join r on r.ts>=b.lo and r.ts<=b.hi group by b.name),
g as (select b.name,r.game,private.tv_metrics(sum(r.n)::bigint,count(distinct player),sum(wagered),sum(paid),sum(r.legacy_n)::bigint) stats
 from bounds b join r on r.ts>=b.lo and r.ts<=b.hi group by b.name,r.game),
games as (select name,jsonb_agg(jsonb_build_object('game',game)||stats order by (stats->>'rounds')::bigint desc,game) items from g group by name),
h as (select extract(hour from ts at time zone 'Asia/Nicosia')::int hkey,sum(n)::bigint rounds,sum(wagered) wagered,sum(paid) paid
 from r,anchor where ts>=date_trunc('day',local_now) at time zone 'Asia/Nicosia' group by 1),
d as (select (ts at time zone 'Asia/Nicosia')::date as dkey,sum(n)::bigint rounds,sum(wagered) wagered,sum(paid) paid
 from r,anchor where ts>=((local_now::date-13)::timestamp at time zone 'Asia/Nicosia') group by 1)
select jsonb_build_object('version',2,'data_version','tv-analytics-2.0','generated_at',now(),'timezone','Asia/Nicosia','personal_data',false,
 'today',(select stats from periods where name='today'),'last_24h',(select stats from periods where name='last_24h'),
 'week',(select stats from periods where name='week'),'month',(select stats from periods where name='month'),'all_time',(select stats from periods where name='all_time'),
 'hourly',(select jsonb_agg(jsonb_build_object('hour',x,'rounds',coalesce(h.rounds,0),'wagered',coalesce(h.wagered,0),'paid',coalesce(h.paid,0),'player_net',coalesce(h.paid,0)-coalesce(h.wagered,0)) order by x) from generate_series(0,23) x left join h on h.hkey=x),
 'daily',(select jsonb_agg(jsonb_build_object('day',v.dkey,'rounds',coalesce(d.rounds,0),'wagered',coalesce(d.wagered,0),'paid',coalesce(d.paid,0),'player_net',coalesce(d.paid,0)-coalesce(d.wagered,0)) order by v.dkey) from (select local_now::date-x as dkey from anchor,generate_series(0,13) x) v left join d on d.dkey=v.dkey),
 'games',(select jsonb_object_agg(b.name,coalesce(games.items,'[]'::jsonb)) from bounds b left join games on games.name=b.name),
 'participants',null,
 'editorial_events',(select coalesce(jsonb_agg(jsonb_build_object('kind',kind,'count',n,'latest_at',latest)),'[]'::jsonb) from
 (select kind,count(*) n,max(occurred_at) latest from public.tv_events,anchor
 where occurred_at>=date_trunc('day',local_now) at time zone 'Asia/Nicosia' and occurred_at<=t
 and kind in ('round_completed','activity_digest') and status<>'dead' group by kind) e),
 'limitations',jsonb_build_array('Исторические суммы до 25.09.2026 не подтверждены: показаны только раунды и активность.','Периоды рассчитаны по времени завершения раунда.'));
$function$
;
select cron.alter_job(j.jobid,command:=format('select private.tv_collect_if_changed(%L);',m.task))
from cron.job j join (values('luzbet-tv-event-collector','events'),('luzbet-tv-editorial-collector','editorial'),('luzbet-tv-record-collector','records')) m(jobname,task) using(jobname)
where j.username=current_user and j.active;