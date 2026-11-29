do $patch$
declare src text;
begin
 src:=pg_get_functiondef('private.tv_editorial_plan(uuid,jsonb)'::regprocedure);
 src:=replace(src,'and i.priority>=40 and i.occurred_at',$q$and i.priority>=40
 and (select weight from public.tv_universe_content_weights where category='luzbet')>0
 and (i.priority>=70 or random()<least(1,(select weight::numeric/greatest(1,(select sum(weight) from public.tv_universe_content_weights)) from public.tv_universe_content_weights where category='luzbet')*(1+(select count(*) from public.tv_editorial_plans z where z.dry_run=dry and z.created_at>now()-interval '7 days'))/(1+(select count(*) from public.tv_editorial_plans z where z.dry_run=dry and z.source='event' and z.created_at>now()-interval '7 days'))))
 and i.occurred_at$q$);
 src:=replace(src,$q$if cat='personal' and not c.personal_enabled$q$,$q$
 if cat='lore' and arc.id is null and ev.id is null and not exists(select 1 from (select source from public.tv_editorial_plans z where z.dry_run=dry order by created_at desc limit 4) recent where source='arc') then
 select * into arc from public.tv_universe_nodes n where n.kind='arc' and n.status='active' and n.approval='approved' and n.visibility='public_fiction' and n.data->>'state'='open'
 and not exists(select 1 from public.tv_editorial_plans z where z.arc_id=n.id and z.dry_run=dry and z.status not in ('rejected','cancelled','expired','failed') and z.created_at>now()-make_interval(mins=>coalesce((n.data->>'cooldown_minutes')::int,1440))) order by coalesce((n.data->>'priority')::int,30) desc,random() limit 1;
 end if;
 if cat='personal' and not c.personal_enabled$q$);execute src;
 src:=pg_get_functiondef('private.tv_editorial_ingest(uuid)'::regprocedure);
 src:=replace(src,$q$if r.editorial_item_id is not null then perform public.tv_finish_editorial(r.editorial_item_id,(r.data->>'event_token')::uuid,valid,case when valid then null else 'editorial_validation' end);end if;$q$,$q$if r.editorial_item_id is not null then
 if not public.tv_finish_editorial(r.editorial_item_id,(r.data->>'event_token')::uuid,valid,case when valid then null else 'editorial_validation' end) then
 update public.tv_editorial_plans set status='needs_review',checks=checks||'{"event_lease_lost":true}',reason='Lease события истёк или сменился. Нужна новая редакционная проверка источника.' where id=r.id;
 newstatus:='needs_review';end if;end if;$q$);execute src;
end $patch$;

create function public.rpc_tv_editorial_metrics(p jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 perform private.require_staff('admin');
 select jsonb_build_object('proposed',count(*),'prepared',count(*) filter(where g.status='succeeded'),'approved',count(*) filter(where x.status in ('ready','scheduled','aired')),'aired',count(*) filter(where x.status='aired'),'rejected',count(*) filter(where x.status='rejected'),'fallback',count(*) filter(where x.source='fallback'),'cost',coalesce(sum(g.cost),0),'approved_cost',sum(g.cost)/nullif(count(*) filter(where x.status in ('ready','scheduled','aired')),0),'success_rate',count(*) filter(where g.status='succeeded')::numeric/nullif(count(*) filter(where g.started_at is not null),0),'repeat_rejections',count(*) filter(where jsonb_array_length(coalesce(x.checks->'prepared_conflicts','[]'))>0)) into result
 from public.tv_editorial_plans x left join public.tv_ai_generation_jobs g on g.id=x.generation_id where not x.dry_run and x.created_at>=now()-make_interval(days=>greatest(1,least(365,coalesce((p->>'days')::int,7))));
 return result;
end $$;
revoke all on function public.rpc_tv_editorial_metrics(jsonb) from public,anon;grant execute on function public.rpc_tv_editorial_metrics(jsonb) to authenticated;
