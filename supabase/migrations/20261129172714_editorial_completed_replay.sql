do $patch$
declare src text;
begin
 src:=pg_get_functiondef('public.rpc_tv_editorial(text,jsonb)'::regprocedure);
 src:=replace(src,$q$r:=jsonb_populate_record(null::public.tv_editorial_plans,q->'plan');q:=private.tv_editorial_prepare$q$,$q$r:=jsonb_populate_record(null::public.tv_editorial_plans,q->'plan');
 if coalesce((q->>'replayed')::boolean,false) then return jsonb_build_object('id',r.experiment_id,'plan_id',r.id,'status',r.status,'max_cost',coalesce((select max_cost from public.tv_ai_experiments where id=r.experiment_id),0),'replayed',true);end if;
 q:=private.tv_editorial_prepare$q$);execute src;
end $patch$;
