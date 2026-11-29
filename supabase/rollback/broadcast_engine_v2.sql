-- Non-destructive emergency rollback. Stop channel first; preserve all audit/history.
begin;
do $$begin if exists(select 1 from cron.job where jobname='luzbet-tv-broadcast') then perform cron.unschedule('luzbet-tv-broadcast');end if;end $$;
do $$declare c public.tv_broadcast_channel;begin select * into c from public.tv_broadcast_channel where id;perform private.tv_broadcast_finish(c.current,now(),true);perform private.tv_broadcast_finish(c.suspended,now(),true);end $$;
update public.tv_broadcast_channel set enabled=false,free_enabled=false,control='stopped',current=null,suspended=null;
revoke all on function public.rpc_tv_broadcast(text,jsonb),public.rpc_tv_broadcast_connect(uuid,text) from authenticated;
revoke all on function public.rpc_tv_broadcast_device(text,text,jsonb),public.rpc_tv_broadcast_snapshot() from service_role;
CREATE OR REPLACE FUNCTION public.rpc_tv_editorial_broadcast(p_action text, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
declare r public.tv_editorial_plans;c public.tv_editorial_settings;j public.tv_ai_generation_jobs;story_id uuid;dry boolean;mentions uuid[];
begin
 perform private.tv_editorial_lock();select * into c from public.tv_editorial_settings where id;dry:=coalesce((p->>'dry_run')::boolean,false);
 if not dry and not c.publication_enabled then return jsonb_build_object('disabled',true);end if;
 if p_action='reserve' then
 select * into r from public.tv_editorial_plans where status='ready' and dry_run=dry and audience=coalesce(p->>'audience','public') and expires_at>now() order by priority desc,created_at for update skip locked limit 1;
 if r.id is null then return null;end if;
 select * into j from public.tv_ai_generation_jobs where id=r.generation_id;
 if j.status<>'succeeded' or not coalesce(private.tv_ai_valid_script(j.script,j.snapshot),false) then raise exception 'invalid_script';end if;
 update public.tv_editorial_plans set status='scheduled',broadcast_token=gen_random_uuid(),broadcast_until=now()+make_interval(secs=>greatest(120,(j.script->>'duration_seconds')::int+60)) where id=r.id returning * into r;
 return jsonb_build_object('version',1,'id',r.id,'token',r.broadcast_token,'expires_at',r.broadcast_until,'script',j.script,'dry_run',dry);
 elsif p_action='ack' then
 select * into r from public.tv_editorial_plans where id=(p->>'id')::uuid for update;
 if r.dry_run<>dry or r.broadcast_token is distinct from (p->>'token')::uuid then raise exception 'broadcast_fence';end if;
 if r.status='aired' then return jsonb_build_object('replayed',true);end if;
 if r.status<>'scheduled' or r.broadcast_until<now() then raise exception 'broadcast_fence';end if;
 select * into j from public.tv_ai_generation_jobs where id=r.generation_id;
 mentions:=private.tv_universe_detect_mentions(j.script::text);
 if not dry then
 if cardinality(mentions)>0 or r.audience<>'public' then raise exception 'personal_broadcast_requires_next_stage';end if;
 -- This is the ONLY editorial write to broadcast memory, only after fenced show acknowledgement.
 if not (private.tv_universe_check(jsonb_build_object('jokes',jsonb_build_array(j.script->>'body'),'employee_ids',to_jsonb(mentions)))->>'allowed')::boolean then raise exception 'editorial_restriction';end if;
 insert into public.tv_universe_story_memory(request_key,title,summary,format_id,editorial_item_id,audience,classification,created_by) values(r.id,j.script->>'headline',j.script->>'summary',r.format_id,r.editorial_item_id,r.audience,'fiction',r.created_by) on conflict(request_key) do nothing returning id into story_id;
 if story_id is not null then insert into public.tv_universe_joke_history(story_id,text,normalized,fingerprint) values(story_id,j.script->>'body',private.tv_universe_normalize(j.script->>'body'),md5(private.tv_universe_normalize(j.script->>'body')));end if;
 if r.arc_id is not null then
 update public.tv_universe_nodes set data=data||jsonb_build_object('episode',coalesce((data->>'episode')::int,1)+1,'last_continuation',now(),'history',private.tv_editorial_arc_history(data->'history',jsonb_build_object('plan_id',r.id,'summary',j.script->>'summary','aired_at',now()))) where id=r.arc_id and version=r.arc_version and data->>'state'='open';
 if not found then raise exception 'arc_version_conflict';end if;
 end if;
 end if;
 update public.tv_editorial_plans set status='aired',aired_at=now() where id=r.id;
 return jsonb_build_object('ok',true,'dry_run',dry);
 else raise exception 'unknown_action';end if;
end $function$;
commit;
-- No tables or business data are deleted. Revert TV frontend to the previous release separately.
