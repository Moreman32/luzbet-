do $patch$
declare src text;
begin
 src:=pg_get_functiondef('private.tv_editorial_plan(uuid,jsonb)'::regprocedure);
 src:=replace(src,'make_interval(mins=>c.min_interval_minutes)', 'make_interval(mins=>least(c.max_interval_minutes,greatest(c.min_interval_minutes,(extract(epoch from c.ends-c.starts)/60/c.target_daily)::int)))');execute src;
 src:=pg_get_functiondef('private.tv_editorial_prepare(uuid,uuid,jsonb)'::regprocedure);
 src:=replace(src,$quoted$if m.id is null then raise exception 'model_unavailable';end if;$quoted$,$guard$if m.id is null then raise exception 'model_unavailable';end if;
 if not r.dry_run and m.provider='mock' then raise exception 'mock_requires_dry_run';end if;$guard$);execute src;
 src:=pg_get_functiondef('private.tv_editorial_ingest(uuid)'::regprocedure);
 src:=replace(src,$quoted$when c.review_all or c.mode<>'auto'$quoted$, $quoted$when r.arc_id is not null or c.review_all or c.mode<>'auto'$quoted$);execute src;
 src:=pg_get_functiondef('public.rpc_tv_editorial_worker(text,jsonb)'::regprocedure);
 src:=replace(src,$quoted$if q->'plan'->>'id' is null then return q;end if;$quoted$,$guard$if q->'plan'->>'id' is null then
 if q->>'skipped'='no_eligible_topic' and c.fallback_enabled then return private.tv_editorial_fallback(actor,jsonb_build_object('dry_run',c.mode='mock'));end if;
 return q;end if;$guard$);execute src;
end $patch$;
