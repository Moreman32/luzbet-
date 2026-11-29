-- A revised/edited/fallback result retains the cost of earlier attempts of the same plan.
create function private.tv_editorial_plan_cost(plan_id uuid) returns numeric language sql stable security definer set search_path='' as $$
 select coalesce(sum(g.cost),0) from public.tv_editorial_plans p join public.tv_ai_generation_jobs g on g.experiment_id=p.experiment_id or g.id::text in(select jsonb_array_elements_text(coalesce(p.data->'previous_generations','[]'))) where p.id=plan_id
$$;
revoke all on function private.tv_editorial_plan_cost(uuid) from public,anon,authenticated;
do $patch$
declare src text;
begin
 src:=pg_get_functiondef('public.rpc_tv_editorial(text,jsonb)'::regprocedure);
 src:=replace(src,'g.cost,g.cost_status','private.tv_editorial_plan_cost(x.id) cost,g.cost_status');
 src:=replace(src,'sum(g.cost)','sum(private.tv_editorial_plan_cost(x.id))');src:=replace(src,'avg(g.cost)','avg(private.tv_editorial_plan_cost(x.id))');execute src;
 src:=pg_get_functiondef('public.rpc_tv_editorial_metrics(jsonb)'::regprocedure);
 src:=replace(src,'sum(g.cost)','sum(private.tv_editorial_plan_cost(x.id))');execute src;
end $patch$;
