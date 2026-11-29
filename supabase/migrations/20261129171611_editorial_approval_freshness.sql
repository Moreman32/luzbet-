do $patch$
declare src text;
begin
 src:=pg_get_functiondef('public.rpc_tv_editorial(text,jsonb)'::regprocedure);
 src:=replace(src,$q$if verdict='ready' then$q$,$q$if verdict='ready' then
 if r.topic_id is not null and not exists(select 1 from public.tv_universe_nodes where id=r.topic_id and status='active' and approval='approved') then raise exception 'topic_unavailable';end if;
 if r.editorial_item_id is not null and not exists(select 1 from public.tv_editorial_items where id=r.editorial_item_id and occurred_at>now()-make_interval(hours=>c.max_age_hours)) then raise exception 'stale_event';end if;
 if not coalesce((private.tv_universe_check(jsonb_build_object('jokes',jsonb_build_array(j.script->>'body'),'employee_ids',coalesce(j.script->'employee_mentions','[]')||to_jsonb(private.tv_universe_detect_mentions(j.script::text))))->>'allowed')::boolean,false) then raise exception 'editorial_restriction';end if;
$q$);execute src;
end $patch$;
