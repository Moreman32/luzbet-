create function private.tv_editorial_arc_history(current_history jsonb,entry jsonb) returns jsonb language sql immutable set search_path='' as $$select coalesce(jsonb_agg(v order by i),'[]') from(select value v,ordinality i from jsonb_array_elements(coalesce(current_history,'[]')||jsonb_build_array(entry)) with ordinality order by ordinality desc limit 20) q$$;
revoke all on function private.tv_editorial_arc_history(jsonb,jsonb) from public,anon,authenticated;
do $patch$
declare src text;
begin
 src:=pg_get_functiondef('public.rpc_tv_editorial_broadcast(text,jsonb)'::regprocedure);
 src:=replace(src,$q$coalesce(data->'history','[]')||jsonb_build_array(jsonb_build_object('plan_id',r.id,'summary',j.script->>'summary','aired_at',now()))$q$,$q$private.tv_editorial_arc_history(data->'history',jsonb_build_object('plan_id',r.id,'summary',j.script->>'summary','aired_at',now()))$q$);execute src;
 -- Expiry maintenance is scoped to leases explicitly owned by this engine; no legacy backlog sweep.
 src:=pg_get_functiondef('private.tv_editorial_plan(uuid,jsonb)'::regprocedure);
 src:=replace(src,$q$jsonb_build_object('event_token',ev.lease_token$q$,$q$jsonb_build_object('engine','editorial-1.0','event_token',ev.lease_token$q$);execute src;
 src:=pg_get_functiondef('public.tv_claim_editorial(integer)'::regprocedure);
 src:=replace(src,$q$where status in ('pending','processing') and (occurred_at<now()-interval '24 hours' or (attempts>=3 and lease_until<now()))$q$,$q$where status in ('pending','processing') and attempts>=3 and lease_until<now() and exists(select 1 from public.tv_editorial_plans p where p.editorial_item_id=public.tv_editorial_items.id and p.data->>'engine'='editorial-1.0')$q$);execute src;
 src:=pg_get_functiondef('public.rpc_tv_editorial_worker(text,jsonb)'::regprocedure);
 src:=replace(src,$q$-- Reconcile known local status$q$,$q$
 update public.tv_editorial_items i set status='dead',last_error='owned_lease_attempt_limit',completed_at=now() where i.status='processing' and i.attempts>=3 and i.lease_until<now() and exists(select 1 from public.tv_editorial_plans p where p.editorial_item_id=i.id and p.data->>'engine'='editorial-1.0');
 -- Reconcile known local status$q$);execute src;
end $patch$;
