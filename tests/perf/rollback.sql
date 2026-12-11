-- Run as ONE transaction after rolling back the UI. Only for v2.9.1 on top of #74.
set local lock_timeout='3s';
do $$
begin
 if (select md5(trim(prosrc)) from pg_proc where oid='private.ach_state(uuid)'::regprocedure) <> '0529cfbd0a40a73270425e7658690366'
 or (select md5(trim(prosrc)) from pg_proc where oid='public.tv_office_replays(uuid)'::regprocedure) <> 'cea2f574769c78a9b5bf6a829ea320d3'
 or (select md5(trim(prosrc)) from pg_proc where oid='private.ach_state_pre_perf(uuid)'::regprocedure) <> '008be091f4af1f6ec0ef5ccd389d1f2f'
 then raise exception 'Unexpected function versions, review rollback'; end if;
end $$;
drop trigger perf_finished on public.casino_rounds;
drop index public.perf_tv_finished;
drop function public.rpc_perf_batch(text,text,jsonb), public.rpc_perf_report(int), public.rpc_year_certificate();
drop function private.ach_state(uuid);
alter function private.ach_state_pre_perf(uuid) rename to ach_state;
drop function private.perf_read(uuid),private.perf_enqueue(),private.perf_merge(jsonb,jsonb),
 private.perf_delta(uuid,uuid[]),private.perf_series(uuid),private.perf_base(uuid,jsonb),private.perf_expanded(uuid,jsonb,jsonb);
drop table private.perf_pending, private.perf_progress, private.perf_limit;
alter index private.perf_time rename to perf_time_rollback;
alter table private.perf_samples rename to perf_samples_rollback;
create or replace function public.tv_office_replays(p_viewer uuid) returns jsonb language sql stable security invoker set search_path='' as $$
with permitted as (select 1 from public.tv_office_viewers v join public.profiles p on p.id=v.user_id where v.user_id=p_viewer and v.enabled and p.status='active'),
rounds as (select distinct on (r.game_slug) r.id,r.game_slug,r.finished_at,r.state,p.display_name,p.avatar from public.casino_rounds r join public.profiles p on p.id=r.user_id join public.tv_participant_consent c on c.user_id=p.id and c.enabled where r.status='finished' and p.status='active' order by r.game_slug,r.finished_at desc,r.id desc),
items as (select finished_at,jsonb_build_object('id',id,'game',game_slug,'finished_at',finished_at,'participant',jsonb_build_object('name',display_name,'avatar',avatar),'result',case game_slug
when 'roulette' then jsonb_build_object('number',state->'number','color',state->'color')
when 'dice' then jsonb_build_object('roll',state->'roll')
when 'blackjack' then jsonb_build_object('dealerTotal',state->'dealerTotal')
when 'mines' then jsonb_build_object('revealed_count',case when jsonb_typeof(state->'revealed')='array' then jsonb_array_length(state->'revealed') end)
when 'plinko' then jsonb_build_object('bucket',state->'bucket')
when 'horse' then jsonb_build_object('winner',state->'winner')
when 'higher_lower' then jsonb_build_object('steps',case when jsonb_typeof(state->'history')='array' then jsonb_array_length(state->'history') end)
when 'businka_slots' then jsonb_build_object('spins',case when jsonb_typeof(state->'spins')='array' then jsonb_array_length(state->'spins') end)
when 'crash' then jsonb_build_object('crash',state->'crash')
else '{}'::jsonb end) item from rounds)
select case when exists(select 1 from permitted) then coalesce((select jsonb_agg(item order by finished_at desc) from items),'[]'::jsonb) else null end;
$$;
revoke all on function public.tv_office_replays(uuid) from public,anon,authenticated;
grant execute on function public.tv_office_replays(uuid) to service_role;