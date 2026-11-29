-- Synchronize raw/group dead-letter status ONLY for event leases explicitly owned by this engine.
-- This changes a future claim handler; it does not sweep or rewrite existing event rows at deployment.
do $patch$
declare src text;
begin
 src:=pg_get_functiondef('public.tv_claim_editorial(integer)'::regprocedure);
 src:=replace(src,'return query with c as(',$q$
 update public.tv_events e set status='dead',completed_at=now(),lease_token=null,lease_until=null where e.status in ('pending','retry','processing') and exists(select 1 from public.tv_editorial_items i where i.status='dead' and e.id=any(i.event_ids) and exists(select 1 from public.tv_editorial_plans p where p.editorial_item_id=i.id and p.data->>'engine'='editorial-1.0'));
 return query with c as($q$);execute src;
end $patch$;
