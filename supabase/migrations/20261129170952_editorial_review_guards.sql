do $patch$
declare src text;
begin
 src:=pg_get_functiondef('public.rpc_tv_editorial(text,jsonb)'::regprocedure);
 src:=replace(src,'or score not between 1 and 10','or score is null or score not between 1 and 10');
 src:=replace(src,$q$if p->'data'->>'state' not in ('open','paused','resolved') then$q$,$q$if exists(select 1 from jsonb_array_elements_text(coalesce(p->'data'->'characters','[]')) ch where not exists(select 1 from public.tv_universe_nodes where id=ch::uuid and kind='character' and classification='fiction' and visibility='public_fiction' and approval='approved' and status='active')) then raise exception 'invalid_arc_character';end if;
 if p->'data'->>'state' not in ('open','paused','resolved') then$q$);execute src;
 src:=pg_get_functiondef('private.tv_editorial_prepare(uuid,uuid,jsonb)'::regprocedure);
 src:=replace(src,$q$if r.dry_run then
 update public.tv_ai_generation_jobs g$q$,$q$if r.arc_id is not null then
 update public.tv_ai_generation_jobs g set snapshot=jsonb_set(snapshot,'{context,characters}',coalesce((select jsonb_agg(jsonb_build_object('id',n.id,'name',n.name,'text',n.body,'classification','fiction')) from public.tv_universe_nodes n where n.kind='character' and n.status='active' and n.approval='approved' and n.visibility='public_fiction' and n.id::text in(select jsonb_array_elements_text(coalesce(r.data->'arc_state'->'data'->'characters','[]')))),'[]')) where g.experiment_id=(q->>'id')::uuid;
 end if;
 if r.dry_run then
 update public.tv_ai_generation_jobs g$q$);execute src;
 src:=pg_get_functiondef('private.tv_editorial_ingest(uuid)'::regprocedure);
 src:=replace(src,'valid:=coalesce(private.tv_ai_valid_script',$q$
 select conflicts||coalesce(jsonb_agg(jsonb_build_object('id',x.id,'reason','character_or_organization_cooldown')),'[]') into conflicts from public.tv_editorial_plans x join public.tv_ai_generation_jobs other on other.id=x.generation_id where x.id<>r.id and x.dry_run=r.dry_run and x.status in ('ready','scheduled','needs_review','aired') and x.created_at>now()-make_interval(mins=>c.character_gap_minutes)
 and (exists(select 1 from jsonb_array_elements_text(coalesce(j.script->'characters','[]')) ch where coalesce(other.script->'characters','[]')?ch) or exists(select 1 from public.tv_universe_nodes n where n.kind in ('character','organization') and n.classification='fiction' and length(n.name)>4 and j.script->>'body' ilike '%'||n.name||'%' and other.script->>'body' ilike '%'||n.name||'%'));
 valid:=coalesce(private.tv_ai_valid_script$q$);execute src;
end $patch$;
