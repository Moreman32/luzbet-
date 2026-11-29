-- Service-only contract for Broadcast Engine 2.0. Current TV scheduler never calls this.
create function public.rpc_tv_editorial_broadcast(p_action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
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
 update public.tv_universe_nodes set data=data||jsonb_build_object('episode',coalesce((data->>'episode')::int,1)+1,'last_continuation',now(),'history',coalesce(data->'history','[]')||jsonb_build_array(jsonb_build_object('plan_id',r.id,'summary',j.script->>'summary','aired_at',now()))) where id=r.arc_id and version=r.arc_version and data->>'state'='open';
 if not found then raise exception 'arc_version_conflict';end if;
 end if;
 end if;
 update public.tv_editorial_plans set status='aired',aired_at=now() where id=r.id;
 return jsonb_build_object('ok',true,'dry_run',dry);
 else raise exception 'unknown_action';end if;
end $$;
revoke all on function public.rpc_tv_editorial_broadcast(text,jsonb) from public,anon,authenticated;grant execute on function public.rpc_tv_editorial_broadcast(text,jsonb) to service_role;

-- A random scheduler credential lives only in Vault and the worker request header.
do $$begin if not exists(select 1 from vault.decrypted_secrets where name='tv_editorial_worker_token') then perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'tv_editorial_worker_token','Internal editorial scheduler authentication');end if;end $$;
create function public.rpc_tv_editorial_cron_auth(p_token text) returns boolean language sql stable security definer set search_path='' as $$select length(p_token)=64 and exists(select 1 from vault.decrypted_secrets where name='tv_editorial_worker_token' and extensions.digest(decrypted_secret,'sha256')=extensions.digest(p_token,'sha256'))$$;
revoke all on function public.rpc_tv_editorial_cron_auth(text) from public,anon,authenticated;grant execute on function public.rpc_tv_editorial_cron_auth(text) to service_role;
create function public.tv_editorial_schedule_tick() returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.tv_editorial_settings;token text;rid bigint;
begin
 select * into c from public.tv_editorial_settings where id;
 if c.mode='disabled' or (not c.automatic_generation and c.mode<>'manual') then return jsonb_build_object('skipped','automation_off');end if;
 if not private.tv_editorial_window(c,now()) then return jsonb_build_object('skipped','outside_schedule');end if;
 if c.mode in ('semi','auto') and (c.owner_approved_by is null or (select daily_limit<=0 or monthly_limit<=0 from public.tv_ai_settings where id)) then return jsonb_build_object('skipped','budget_or_approval');end if;
 if exists(select 1 from public.tv_editorial_health where id and last_tick>now()-make_interval(mins=>c.event_poll_minutes)) then return jsonb_build_object('skipped','poll_interval');end if;
 select decrypted_secret into token from vault.decrypted_secrets where name='tv_editorial_worker_token';
 select net.http_post(url:='https://kdsowktuirtkxnmtyoaz.supabase.co/functions/v1/tv-editorial',headers:=jsonb_build_object('Content-Type','application/json','x-tv-editorial-worker',token),body:='{"action":"tick","payload":{}}',timeout_milliseconds:=5000) into rid;
 return jsonb_build_object('scheduled',true,'request_id',rid);
end $$;
revoke all on function public.tv_editorial_schedule_tick() from public,anon,authenticated;grant execute on function public.tv_editorial_schedule_tick() to service_role;
select cron.schedule('luzbet-tv-ai-editorial','*/5 * * * *','select public.tv_editorial_schedule_tick();');
