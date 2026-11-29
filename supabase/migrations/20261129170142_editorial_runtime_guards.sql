-- Supplemental guards apply to the shared runner, preserving regular AI Lab behavior.
do $patch$
declare src text;needle text;
begin
 src:=pg_get_functiondef('private.tv_editorial_prepare(uuid,uuid,jsonb)'::regprocedure);
 needle:='update public.tv_editorial_plans set experiment_id=';
 src:=replace(src,needle,$guard$
 if r.dry_run then
 update public.tv_ai_generation_jobs g set snapshot=jsonb_set(snapshot,'{mock_script}',(select n.data->'script' from public.tv_universe_nodes n where n.data->>'editorial_kind'='fallback' and n.status='active' and n.approval='approved' order by md5(n.id::text||r.topic_id::text||r.title) limit 1)) where g.experiment_id=(q->>'id')::uuid;
 end if;
 if exists(select 1 from public.tv_ai_generation_jobs g where g.experiment_id=(q->>'id')::uuid and octet_length(g.snapshot::text)+6000>(g.snapshot->'model'->>'input_limit')::int) then raise exception 'input_limit';end if;
 update public.tv_ai_experiments e set quote=(select jsonb_agg(jsonb_build_object('snapshot',g.snapshot,'max_cost',g.max_cost)) from public.tv_ai_generation_jobs g where g.experiment_id=e.id) where e.id=(q->>'id')::uuid;
 q:=q||jsonb_build_object('quote',(select quote from public.tv_ai_experiments where id=(q->>'id')::uuid));
 $guard$||needle);execute src;
 src:=pg_get_functiondef('public.rpc_tv_editorial_dispatch_guard(jsonb)'::regprocedure);
 src:=replace(src,'if r.dry_run then',$guard$
 if r.topic_id is not null and not exists(select 1 from public.tv_universe_nodes where id=r.topic_id and status='active' and approval='approved' and version=r.source_version) then return false;end if;
 if r.arc_id is not null and not exists(select 1 from public.tv_universe_nodes where id=r.arc_id and status='active' and version=r.arc_version and data->>'state'='open') then return false;end if;
 if r.dry_run then$guard$);execute src;
 src:=pg_get_functiondef('public.tv_claim_editorial(integer)'::regprocedure);
 src:=replace(src,'order by priority desc,occurred_at limit',$guard$and not exists(select 1 from public.tv_events ev where ev.id=any(public.tv_editorial_items.event_ids) and ev.status='processing' and ev.lease_until>now()) order by priority desc,occurred_at limit$guard$);
 src:=replace(src,'returning i.*;',$guard$returning i.*;
 update public.tv_events ev set status='processing',lease_token=i.lease_token,lease_until=i.lease_until from public.tv_editorial_items i where i.status='processing' and i.lease_until>now() and ev.id=any(i.event_ids) and ev.status in ('pending','retry');$guard$);execute src;
 src:=pg_get_functiondef('private.tv_editorial_plan(uuid,jsonb)'::regprocedure);
 src:=replace(src,$quoted$and not exists(select 1 from public.tv_editorial_plans x where x.editorial_item_id=i.id$quoted$, $quoted$and not exists(select 1 from public.tv_events e where e.id=any(i.event_ids) and e.status='processing' and e.lease_until>now()) and not exists(select 1 from public.tv_editorial_plans x where x.editorial_item_id=i.id$quoted$);
 src:=replace(src,'if ev.id is not null then update',$guard$if ev.id is not null then update$guard$);
 src:=replace(src,'returning * into ev;end if;',$guard$returning * into ev;
 update public.tv_events set status='processing',lease_token=ev.lease_token,lease_until=ev.lease_until where id=any(ev.event_ids) and status in ('pending','retry');end if;$guard$);execute src;
 -- Raw event consumers cannot process a grouped item independently.
 src:=pg_get_functiondef('public.tv_claim_events(integer)'::regprocedure);
 src:=replace(src,'order by e.priority desc,e.available_at,e.id',$guard$and not exists(select 1 from public.tv_editorial_items i where e.id=any(i.event_ids) and i.status in ('pending','processing','done')) order by e.priority desc,e.available_at,e.id$guard$);execute src;
end $patch$;
