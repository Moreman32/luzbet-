-- Hosted regression uses real contracts. All synthetic rows and all memory changes roll back.
-- No provider, worker, gameplay RPC or ledger DML is invoked.
begin;
do $$
declare owner_id uuid;sid uuid;installation uuid;d jsonb;r jsonb;v jsonb;held jsonb;before_memory int;before_jokes int;ev bigint;player uuid;old_version bigint;lease jsonb;
begin
 select id into strict owner_id from public.profiles where role='owner' and status='active' limit 1;
 select count(*) into before_memory from public.tv_universe_story_memory;select count(*) into before_jokes from public.tv_universe_joke_history;
 if (select enabled or free_enabled from public.tv_broadcast_channel where id) then raise exception 'QA requires disabled channel';end if;
 if (select publication_enabled or automatic_generation from public.tv_editorial_settings where id) or (select daily_limit>0 or monthly_limit>0 from public.tv_ai_settings where id) then raise exception 'paid/automatic publication not disabled';end if;
 if exists(select 1 from pg_tables where schemaname='public' and tablename like 'tv_broadcast_%' and not rowsecurity) then raise exception 'RLS missing';end if;
 if has_table_privilege('anon','public.tv_broadcast_devices','select') or has_function_privilege('authenticated','public.rpc_tv_broadcast_device(text,text,jsonb)','execute') or has_function_privilege('anon','public.rpc_tv_broadcast_connect(uuid,text)','execute') then raise exception 'privilege leak';end if;
 perform set_config('request.jwt.claims','{}',true);
 begin perform public.rpc_tv_broadcast('list');raise exception 'anonymous bypass';exception when invalid_authorization_specification then null;end;
 select id into player from public.profiles where role='player' and status='active' limit 1;
 if player is not null then
 perform set_config('request.jwt.claims',jsonb_build_object('sub',player,'aal','aal2')::text,true);
 begin perform public.rpc_tv_broadcast('list');raise exception 'player admin bypass';exception when insufficient_privilege then null;end;
 end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'aal','aal1')::text,true);
 if (private.setting('admin_mfa_required','true'))::boolean then begin perform public.rpc_tv_broadcast('list');raise exception 'MFA bypass';exception when insufficient_privilege then null;end;end if;
 sid:=gen_random_uuid();installation:=gen_random_uuid();
 insert into auth.sessions(id,user_id,not_after) values(sid,owner_id,now()+interval '1 hour');
 perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'aal','aal2','session_id',sid)::text,true);
 d:=public.rpc_tv_broadcast_connect(installation);
 if length(d->>'token')<>64 then raise exception 'automatic enrollment failed';end if;
 if public.rpc_tv_broadcast_connect(installation,d->>'token')->>'device_id'<>d->>'device_id' then raise exception 'reload duplicated device';end if;
 select version into old_version from public.tv_broadcast_channel where id;
 perform public.rpc_tv_broadcast('command',jsonb_build_object('command','enable_free','request_key',gen_random_uuid(),'version',old_version));
 if (select publication_enabled or automatic_generation from public.tv_editorial_settings where id) then raise exception 'free button enabled editorial automation';end if;
 r:=public.rpc_tv_broadcast_device(d->>'token','heartbeat','{"visible":true}');
 v:=r->'current';
 if v->>'kind'<>'news' then raise exception 'actual free fallback did not reach TV: %',r;end if;
 if (v->>'duration')::int not between 600 and 900 or v->'script'->>'body' is null or v ? 'lease' then raise exception 'duration/text/token contract';end if;
 if public.rpc_tv_broadcast_snapshot()->'current'->>'id'<>v->>'id' then raise exception 'reload changed episode';end if;
 if (select count(*) from public.tv_universe_story_memory)<>before_memory then raise exception 'delivery wrote memory';end if;
 lease:=(select current->'lease' from public.tv_broadcast_channel where id);
 begin perform public.rpc_tv_editorial_broadcast('renew',jsonb_set(lease,'{token}',to_jsonb(gen_random_uuid())));raise exception 'fence bypass';exception when others then if sqlerrm<>'broadcast_fence' then raise;end if;end;
 insert into public.tv_events(event_key,kind,source_type,source_id,occurred_at,priority,payload,status)
 values('broadcast-qa:'||gen_random_uuid(),'rare_achievement','tv_qa',gen_random_uuid()::text,now(),100,'{}','done') returning id into ev;
 r:=public.rpc_tv_broadcast_snapshot();
 if r->'current'->>'kind'<>'breaking' then raise exception 'breaking not selected';end if;
 held:=(select suspended from public.tv_broadcast_channel where id);
 if held->>'id'<>v->>'id' then raise exception 'suspended wrong material';end if;
 update public.tv_broadcast_channel set current=jsonb_set(current,'{ends_at}',to_jsonb(now()-interval '1 second')) where id;
 r:=public.rpc_tv_broadcast_snapshot();
 if r->'current'->>'id'<>held->>'id' or abs(extract(epoch from (r->'current'->>'ends_at')::timestamptz-now())-(held->>'remaining')::int)>1 then raise exception 'resume lost remaining time';end if;
 update public.tv_broadcast_channel set settings=jsonb_set(settings,'{weekdays}','[]'),manual_until=null where id;
 if public.rpc_tv_broadcast_snapshot()->'current'->>'id'<>v->>'id' then raise exception 'closing schedule cut the reading hold';end if;
 -- Managed time evidence: no real 15-minute display is claimed by this regression.
 insert into public.tv_broadcast_receipts(history_id,device_id,last_seen,seconds) values((v->>'id')::uuid,(d->>'device_id')::uuid,now(),(v->>'duration')::int) on conflict(history_id,device_id) do update set seconds=excluded.seconds;
 update public.tv_broadcast_channel set current=jsonb_set(current,'{ends_at}',to_jsonb(now()-interval '1 second')) where id;
 perform public.rpc_tv_broadcast_snapshot();
 if (select count(*) from public.tv_universe_story_memory)<>before_memory+1 or (select count(*) from public.tv_universe_joke_history)<>before_jokes+1 then raise exception 'actual ack did not record exactly one show';end if;
 perform public.rpc_tv_broadcast_snapshot();
 if (select count(*) from public.tv_universe_story_memory)<>before_memory+1 then raise exception 'duplicate global memory';end if;
 if public.rpc_tv_editorial_broadcast('ack',lease)->>'replayed'<>'true' then raise exception 'ack not idempotent';end if;
 update auth.sessions set not_after=now()-interval '1 second' where id=sid;
 begin perform public.rpc_tv_broadcast_device(d->>'token','heartbeat');raise exception 'expired Auth session bypass';exception when others then if sqlerrm<>'device_forbidden' then raise;end if;end;
 update auth.sessions set not_after=now()+interval '1 hour' where id=sid;
 update public.tv_broadcast_devices set revoked_at=now() where id=(d->>'device_id')::uuid;
 begin perform public.rpc_tv_broadcast_connect(installation,d->>'token');raise exception 'revoked device auto-enrollment bypass';exception when others then if sqlerrm<>'device_revoked' then raise;end if;end;
 perform public.rpc_tv_broadcast('command',jsonb_build_object('command','stop','request_key',gen_random_uuid(),'version',(select version from public.tv_broadcast_channel where id)));
 if public.rpc_tv_broadcast_snapshot()->'current'<>'null'::jsonb then raise exception 'stop failed';end if;
 raise notice 'Broadcast hosted regression passed: real fallback, reserve, renew, ack, memory, resume, auth/session/MFA/RLS.';
end $$;
rollback;
