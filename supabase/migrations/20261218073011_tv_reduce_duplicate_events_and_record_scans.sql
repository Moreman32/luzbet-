set local lock_timeout='2s';
do $guard$ begin
if pg_get_functiondef('public.tv_collect_events()'::regprocedure) is distinct from $old1$CREATE OR REPLACE FUNCTION public.tv_collect_events()
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare n integer; extra integer; cutoff timestamptz;
begin
 if not pg_try_advisory_xact_lock(748320261128::bigint) then return 0; end if;
 select collect_since into strict cutoff from public.tv_event_config where singleton;
 insert into public.tv_events(event_key,kind,source_type,source_id,occurred_at,priority,payload)
 select 'round:'||r.id,'round_completed','casino_rounds',r.id::text,r.finished_at,10,jsonb_build_object('game',r.game_slug,'visibility','internal','fact_type','completed_round')
 from public.casino_rounds r where r.status::text='finished' and r.finished_at between cutoff and now()
 union all
 select 'zero:'||w.id,'balance_zero','wallet_transactions',w.id::text,w.created_at,20,jsonb_build_object('visibility','restricted','fact_type','balance_zero')
 from public.wallet_transactions w join public.casino_rounds r on r.id=w.round_id and r.status::text='finished' and r.payout=0
 where w.created_at between cutoff and now() and w.balance_before>0 and w.balance_after=0 and w.type::text='bet'
 union all
 select 'advent:'||a.user_id||':'||a.day,'advent_opened','advent_2026_openings',a.user_id||':'||a.day,a.opened_at,40,jsonb_build_object('day',a.day,'visibility','internal','fact_type','advent_opened')
 from public.advent_2026_openings a where a.opened_at between cutoff and now()
 union all
 select 'line:'||l.id,'line_settled','line_events',l.id::text,l.settled_at,40,jsonb_build_object('kind',l.kind,'visibility','internal','fact_type','line_settled')
 from public.line_events l where l.settled_at between cutoff and now() and l.status='settled' and l.result is not null
 on conflict(event_key) do nothing;
 get diagnostics n=row_count;
 insert into public.tv_events(event_key,kind,source_type,source_id,occurred_at,priority,payload)
 select 'large:'||r.id,'large_result','casino_rounds',r.id::text,r.finished_at,50,
 jsonb_build_object('game',r.game_slug,'visibility','restricted','fact_type','large_virtual_result')
 from public.casino_rounds r where r.status::text='finished' and r.finished_at between cutoff and now() and r.bet_total>0 and r.payout::numeric-r.bet_total::numeric>=1000 and r.payout::numeric>=5*r.bet_total::numeric
 on conflict(event_key) do nothing;
 get diagnostics extra=row_count;
 return n+extra;
end $function$
$old1$ or pg_get_functiondef('public.tv_collect_records()'::regprocedure) is distinct from $old2$CREATE OR REPLACE FUNCTION public.tv_collect_records()
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare n integer; cutoff timestamptz;
begin
 if not pg_try_advisory_xact_lock(748320261130::bigint) then return 0; end if;
 select collect_since into strict cutoff from public.tv_event_config where singleton;
 insert into public.tv_events(event_key,kind,source_type,source_id,occurred_at,priority,payload)
 select 'record:'||r.id,'personal_record','casino_rounds',r.id::text,r.finished_at,60,jsonb_build_object('game',r.game_slug,'visibility','restricted','fact_type','personal_record')
 from public.casino_rounds r where r.status::text='finished' and r.finished_at between cutoff and now() and r.payout>r.bet_total
 and exists(select 1 from public.casino_rounds x where x.user_id=r.user_id and x.game_slug=r.game_slug and x.status::text='finished' and (x.finished_at,x.id)<(r.finished_at,r.id))
 and not exists(select 1 from public.casino_rounds x where x.user_id=r.user_id and x.game_slug=r.game_slug and x.status::text='finished' and (x.finished_at,x.id)<(r.finished_at,r.id) and x.payout::numeric-x.bet_total::numeric>=r.payout::numeric-r.bet_total::numeric)
 on conflict(event_key) do nothing;
 get diagnostics n=row_count;return n;
end $function$
$old2$ then raise exception 'collector definition changed'; end if;
end $guard$;
CREATE OR REPLACE FUNCTION public.tv_collect_events()
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare n integer; extra integer; cutoff timestamptz;
begin
 if not pg_try_advisory_xact_lock(748320261128::bigint) then return 0; end if;
 select collect_since into strict cutoff from public.tv_event_config where singleton;
 insert into public.tv_events(event_key,kind,source_type,source_id,occurred_at,priority,payload)
 select 'round:'||r.id,'round_completed','casino_rounds',r.id::text,r.finished_at,10,jsonb_build_object('game',r.game_slug,'visibility','internal','fact_type','completed_round')
 from public.casino_rounds r where r.status::text='finished' and r.finished_at between cutoff and now()
 and not exists (select 1 from public.tv_events e where e.event_key='round:'||r.id)
 union all
 select 'zero:'||w.id,'balance_zero','wallet_transactions',w.id::text,w.created_at,20,jsonb_build_object('visibility','restricted','fact_type','balance_zero')
 from public.wallet_transactions w join public.casino_rounds r on r.id=w.round_id and r.status::text='finished' and r.payout=0
 where w.created_at between cutoff and now() and w.balance_before>0 and w.balance_after=0 and w.type::text='bet'
 union all
 select 'advent:'||a.user_id||':'||a.day,'advent_opened','advent_2026_openings',a.user_id||':'||a.day,a.opened_at,40,jsonb_build_object('day',a.day,'visibility','internal','fact_type','advent_opened')
 from public.advent_2026_openings a where a.opened_at between cutoff and now()
 union all
 select 'line:'||l.id,'line_settled','line_events',l.id::text,l.settled_at,40,jsonb_build_object('kind',l.kind,'visibility','internal','fact_type','line_settled')
 from public.line_events l where l.settled_at between cutoff and now() and l.status='settled' and l.result is not null
 on conflict(event_key) do nothing;
 get diagnostics n=row_count;
 insert into public.tv_events(event_key,kind,source_type,source_id,occurred_at,priority,payload)
 select 'large:'||r.id,'large_result','casino_rounds',r.id::text,r.finished_at,50,
 jsonb_build_object('game',r.game_slug,'visibility','restricted','fact_type','large_virtual_result')
 from public.casino_rounds r where r.status::text='finished' and r.finished_at between cutoff and now() and not exists (select 1 from public.tv_events e where e.event_key='large:'||r.id) and r.bet_total>0 and r.payout::numeric-r.bet_total::numeric>=1000 and r.payout::numeric>=5*r.bet_total::numeric
 on conflict(event_key) do nothing;
 get diagnostics extra=row_count;
 return n+extra;
end $function$
;
CREATE OR REPLACE FUNCTION public.tv_collect_records()
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare n integer; cutoff timestamptz;
begin
 if not pg_try_advisory_xact_lock(748320261130::bigint) then return 0; end if;
 select collect_since into strict cutoff from public.tv_event_config where singleton;
 insert into public.tv_events(event_key,kind,source_type,source_id,occurred_at,priority,payload)
 select 'record:'||r.id,'personal_record','casino_rounds',r.id::text,r.finished_at,60,jsonb_build_object('game',r.game_slug,'visibility','restricted','fact_type','personal_record')
 from (
   select id,game_slug,finished_at,payout,bet_total,
     max(payout::numeric-bet_total::numeric) over (
       partition by user_id,game_slug order by finished_at,id
       rows between unbounded preceding and 1 preceding
     ) as prior_best
   from public.casino_rounds
   where status::text='finished' and finished_at is not null and finished_at<=now()
 ) r where r.finished_at between cutoff and now() and r.payout>r.bet_total
 and r.payout::numeric-r.bet_total::numeric > r.prior_best
 on conflict(event_key) do nothing;
 get diagnostics n=row_count;return n;
end $function$
;
select j.jobname,cron.alter_job(j.jobid,schedule:=v.s) from cron.job j join (values ('luzbet-tv-editorial-collector','1-59/5 * * * *'),('luzbet-tv-record-collector','2-59/5 * * * *'),('luzbet-tv-extended-collector','3-59/5 * * * *'),('luzbet-line-tick','4-59/5 * * * *')) v(n,s) on j.jobname=v.n where j.active and j.schedule='*/5 * * * *';