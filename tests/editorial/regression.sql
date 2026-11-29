-- No external AI calls. Every write, including mock generation/air acknowledgements, rolls back.
begin;
do $$
declare owner_id uuid;player_id uuid;t uuid;r jsonb;j jsonb;plan_id uuid;experiment uuid;preview_id uuid;script jsonb;before_memory int;before_jokes int;i bigint;ev bigint;ev2 bigint;event_plan uuid;r2 jsonb;cfg public.tv_editorial_settings;req uuid;
begin
 select id into owner_id from public.profiles where role='owner' and status='active' limit 1;select id into player_id from public.profiles where role='player' and status='active' limit 1;
 select count(*) into before_memory from public.tv_universe_story_memory;select count(*) into before_jokes from public.tv_universe_joke_history;
 if exists(select 1 from pg_tables where schemaname='public' and tablename like 'tv_editorial_%' and not rowsecurity) then raise exception 'RLS missing';end if;
 if has_table_privilege('authenticated','public.tv_editorial_plans','select') or has_function_privilege('authenticated','public.rpc_tv_editorial_worker(text,jsonb)','execute') or has_function_privilege('anon','public.rpc_tv_editorial_broadcast(text,jsonb)','execute') then raise exception 'grants leaked';end if;
 perform set_config('request.jwt.claims','{}',true);begin perform public.rpc_tv_editorial('list');raise exception 'anonymous bypass';exception when invalid_authorization_specification then null;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',player_id,'aal','aal2')::text,true);begin perform public.rpc_tv_editorial('list');raise exception 'player bypass';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'aal','aal1')::text,true);if (private.setting('admin_mfa_required','true'))::boolean then begin perform public.rpc_tv_editorial('list');raise exception 'MFA bypass';exception when insufficient_privilege then null;end;end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'aal','aal2')::text,true);
 if private.tv_ai_valid_script(null,'{}') or private.tv_ai_valid_script('null','{}') then raise exception 'null script accepted';end if;
 if (select count(*) from public.tv_universe_nodes where data->>'editorial_kind'='topic')<100 or (select count(*) from public.tv_universe_nodes where data->>'editorial_kind'='fallback')<50 then raise exception 'seed missing';end if;
 if (select sum(weight) from public.tv_universe_content_weights)<>100 then raise exception 'initial weights';end if;
 select * into cfg from public.tv_editorial_settings where id;
 cfg.weekdays:=array[1,2,3,4,5,6,7];cfg.outside_hours:=false;
 if not private.tv_editorial_window(cfg,'2026-12-07 07:30Z') or not private.tv_editorial_window(cfg,'2026-06-01 06:30Z') or private.tv_editorial_window(cfg,'2026-12-07 06:30Z') then raise exception 'DST/schedule failed';end if;
 if public.tv_editorial_schedule_tick()->>'skipped'<>'automation_off' then raise exception 'disabled cron sends request';end if;
 select id into t from public.tv_universe_nodes where data->>'editorial_kind'='topic' and status='active' limit 1;
 req:=gen_random_uuid();r:=public.rpc_tv_editorial('dry_run',jsonb_build_object('request_key',req,'topic_id',t));plan_id:=(r->>'plan_id')::uuid;experiment:=(r->>'id')::uuid;
 if plan_id is null or (r->>'max_cost')::numeric<>0 then raise exception 'free pipeline not prepared';end if;
 r2:=public.rpc_tv_editorial('dry_run',jsonb_build_object('request_key',req,'topic_id',t));if r2->>'plan_id'<>r->>'plan_id' or r2->>'id'<>r->>'id' then raise exception 'plan duplicate';end if;
 j:=public.rpc_tv_ai_worker('claim',jsonb_build_object('experiment_id',experiment));
 if not public.rpc_tv_editorial_dispatch_guard(jsonb_build_object('id',j->>'id')) then raise exception 'mock dispatch denied';end if;
 script:=j->'snapshot'->'mock_script';if script is null then raise exception 'varied mock script missing';end if;
 perform public.rpc_tv_ai_worker('finish',jsonb_build_object('id',j->>'id','lease_token',j->>'lease_token','status','succeeded','script',script,'checks','{"valid":true}'::jsonb,'usage','{"input_tokens":300,"output_tokens":140}'::jsonb,'cost',0,'cost_status','provider_reported'));
 r:=public.rpc_tv_editorial_worker('ingest',jsonb_build_object('id',plan_id));if r->>'status'<>'needs_review' then raise exception 'moderation missing: %',r;end if;
 perform public.rpc_tv_editorial('review',jsonb_build_object('id',plan_id,'verdict','ready','score',8,'comment','Synthetic QA'));
 r2:=public.rpc_tv_editorial('dry_run',jsonb_build_object('request_key',req,'topic_id',t));
 if r2->>'status'<>'ready' or (select status from public.tv_editorial_plans where id=plan_id)<>'ready' then raise exception 'replay demoted approved plan';end if;
 r:=public.rpc_tv_editorial('preview',jsonb_build_object('id',plan_id));preview_id:=(r->>'id')::uuid;if preview_id is null then raise exception 'preview missing';end if;
 if public.rpc_tv_ai_lab('get_preview',jsonb_build_object('id',preview_id))->'script'<>script then raise exception 'preview wrong version';end if;
 r:=public.rpc_tv_editorial_broadcast('reserve','{"dry_run":true,"audience":"public"}');if r->>'id'<>plan_id::text then raise exception 'dry reserve missing';end if;
 if public.rpc_tv_editorial_broadcast('reserve','{"dry_run":true,"audience":"public"}') is not null then raise exception 'double reservation';end if;
 begin perform public.rpc_tv_editorial_broadcast('ack',jsonb_build_object('id',plan_id,'token',gen_random_uuid(),'dry_run',true));raise exception 'fence bypass';exception when others then if sqlerrm<>'broadcast_fence' then raise;end if;end;
 perform public.rpc_tv_editorial_broadcast('ack',jsonb_build_object('id',plan_id,'token',r->>'token','dry_run',true));
 if public.rpc_tv_editorial_broadcast('ack',jsonb_build_object('id',plan_id,'token',r->>'token','dry_run',true))->>'replayed'<>'true' then raise exception 'ack not idempotent';end if;
 if public.rpc_tv_editorial_broadcast('reserve','{"audience":"public"}')->>'disabled'<>'true' then raise exception 'production publication enabled';end if;
 -- Topic weights are the same Universe settings; zero-weight categories disappear from planning.
 perform public.rpc_tv_editorial('weights',jsonb_build_object('weights',(select jsonb_agg(jsonb_build_object('category',category,'weight',case when category='mysql' then 1 else 0 end)) from public.tv_universe_content_weights)));
 r:=public.rpc_tv_editorial('dry_run',jsonb_build_object('request_key',gen_random_uuid()));
 if (select category from public.tv_editorial_plans where id=(r->>'plan_id')::uuid)<>'mysql' then raise exception 'weights ignored';end if;
 -- A user cannot approve paid automation with zero Lab budget.
 select * into cfg from public.tv_editorial_settings where id;
 begin perform public.rpc_tv_editorial('settings',to_jsonb(cfg)||jsonb_build_object('mode','auto','automatic_generation',true,'approve_paid_automation',true));raise exception 'zero budget automation bypass';exception when others then if sqlerrm<>'positive_lab_budget_required' then raise;end if;end;
 -- Personal editorial topics cannot bypass the separately disabled context policy.
 r:=public.rpc_tv_editorial('save_topic',jsonb_build_object('name','QA fictional personal topic','body','Только синтетические разрешённые персонажи для проверки запрета.','data','{"editorial_kind":"topic","category":"personal","weight":1,"cooldown_minutes":60,"formats":[]}'::jsonb));
 begin perform public.rpc_tv_editorial('dry_run',jsonb_build_object('request_key',gen_random_uuid(),'topic_id',r->>'id'));raise exception 'personal policy bypass';exception when others then if sqlerrm<>'personal_disabled' then raise;end if;end;
 -- Library validation uses the same SQL validator as generated scripts.
 if exists(select 1 from public.tv_universe_nodes n where n.data->>'editorial_kind'='fallback' and not private.tv_ai_valid_script(n.data->'script','{"context":{"audience":"public"}}')) then raise exception 'invalid reserve seed';end if;
 -- Edits and retries do not erase the cost of an earlier generation of this plan.
 r:=public.rpc_tv_editorial('dry_run',jsonb_build_object('request_key',gen_random_uuid()));
 plan_id:=(r->>'plan_id')::uuid;j:=public.rpc_tv_ai_worker('claim',jsonb_build_object('experiment_id',r->>'id'));
 perform public.rpc_tv_ai_worker('finish',jsonb_build_object('id',j->>'id','lease_token',j->>'lease_token','status','failed','cost',.001,'cost_status','usage_estimate','error','synthetic_cost_fixture'));
 perform public.rpc_tv_editorial_worker('ingest',jsonb_build_object('id',plan_id));
 perform public.rpc_tv_editorial('retry',jsonb_build_object('id',plan_id,'revision','Синтетическая переработка'));
 if private.tv_editorial_plan_cost(plan_id)<>.001 then raise exception 'retry erased prior cost';end if;
 update public.tv_ai_generation_jobs set cost=0 where id=(j->>'id')::uuid;
 -- Topic archive and source version are rechecked before provider dispatch.
 r:=public.rpc_tv_editorial('dry_run',jsonb_build_object('request_key',gen_random_uuid()));plan_id:=(r->>'plan_id')::uuid;
 update public.tv_universe_nodes set status='blocked' where id=(select topic_id from public.tv_editorial_plans where id=plan_id);
 if public.rpc_tv_editorial_dispatch_guard(jsonb_build_object('id',(select generation_id from public.tv_editorial_plans where id=plan_id))) then raise exception 'blocked topic dispatched';end if;
 -- A timeout is terminal for dispatch: hold remains and retry is forbidden.
 r:=public.rpc_tv_editorial('dry_run',jsonb_build_object('request_key',gen_random_uuid(),'mock_scenario','timeout'));plan_id:=(r->>'plan_id')::uuid;j:=public.rpc_tv_ai_worker('claim',jsonb_build_object('experiment_id',r->>'id'));
 perform public.rpc_tv_ai_worker('finish',jsonb_build_object('id',j->>'id','lease_token',j->>'lease_token','status','unknown','cost_status','unknown','error','provider_timeout'));
 perform public.rpc_tv_editorial_worker('ingest',jsonb_build_object('id',plan_id));
 begin perform public.rpc_tv_editorial('retry',jsonb_build_object('id',plan_id));raise exception 'unknown retry bypass';exception when others then if sqlerrm<>'unknown_billing_retry_forbidden' then raise;end if;end;
 -- Anonymous aggregate context never carries identities or raw payload secrets.
 insert into public.tv_events(event_key,kind,source_type,source_id,occurred_at,priority,payload) values('editorial-test:'||gen_random_uuid(),'balance_zero','synthetic','QA',now(),100,'{"user_id":"synthetic-private","display_name":"SECRET_NAME","secret":"QA_PAYLOAD"}') returning id into ev;
 insert into public.tv_events(event_key,kind,source_type,source_id,occurred_at,priority,payload) values('editorial-test:'||gen_random_uuid(),'achievement','synthetic','QA',now(),100,jsonb_build_object('user_id',owner_id,'display_name','SECRET_VISIBLE')) returning id into ev2;
 insert into public.tv_editorial_items(group_key,event_ids,priority,occurred_at) values('editorial-test:'||gen_random_uuid(),array[ev,ev2],100,now()) returning id into i;
 r:=public.tv_editorial_context(i);if r::text like '%SECRET_VISIBLE%' or r::text like '%SECRET_NAME%' or r::text like '%QA_PAYLOAD%' or r::text like '%synthetic-private%' then raise exception 'merged context leaked';end if;
 update public.tv_editorial_settings set event_enabled=true where id;
 update public.tv_universe_content_weights set weight=1 where category='luzbet';
 r2:=public.rpc_tv_editorial('dry_run',jsonb_build_object('request_key',gen_random_uuid()));event_plan:=(r2->>'plan_id')::uuid;
 if not exists(select 1 from public.tv_editorial_plans where id=event_plan and editorial_item_id=i and source='event') then raise exception 'interesting event not selected';end if;
 if (select jsonb_array_length(snapshot->'context'->'event_facts') from public.tv_ai_generation_jobs where experiment_id=(r2->>'id')::uuid)<>2 then raise exception 'group facts not attached';end if;
 perform public.rpc_tv_editorial('cancel',jsonb_build_object('id',event_plan));
 update public.tv_editorial_items set status='pending',available_at=now(),lease_token=null,lease_until=null,attempts=0 where id=i;
 update public.tv_events set status='pending',lease_token=null,lease_until=null where id in (ev,ev2);
 select to_jsonb(c) into r from public.tv_claim_editorial(10) c where id=i;
 if r is null then raise exception 'group claim missing';end if;
 if public.tv_finish_editorial(i,gen_random_uuid(),true) then raise exception 'event fencing bypass';end if;
 if not public.tv_finish_editorial(i,(r->>'lease_token')::uuid,false,'synthetic retry') then raise exception 'event finish failed';end if;
 if (select status from public.tv_events where id=ev)<>'retry' then raise exception 'raw/group mismatch';end if;
 update public.tv_editorial_plans set data=data||'{"engine":"editorial-1.0"}' where id=event_plan;
 update public.tv_editorial_items set status='processing',attempts=3,lease_until=now()-interval '1 minute' where id=i;perform public.tv_claim_editorial(1);
 if (select status from public.tv_editorial_items where id=i)<>'dead' then raise exception 'dead letter missing';end if;
 if exists(select 1 from public.tv_events where id in (ev,ev2) and status<>'dead') then raise exception 'dead-letter raw/group mismatch';end if;
 -- Fallback is validated and remains free, no provider is called.
 r:=public.rpc_tv_editorial('fallback',jsonb_build_object('dry_run',true,'request_key',gen_random_uuid()));if r->>'source'<>'fallback' then raise exception 'fallback absent: %',r;end if;
 if (select cost from public.tv_ai_generation_jobs where id=(r->>'generation_id')::uuid)<>0 then raise exception 'fallback billed';end if;
 -- Arc state is versioned. Paused arcs cannot produce continuations.
 select id into t from public.tv_universe_nodes where slug='editorial-arc-1';
 update public.tv_universe_nodes set data=data||'{"state":"paused"}' where id=t;
 begin perform public.rpc_tv_editorial('dry_run',jsonb_build_object('request_key',gen_random_uuid(),'arc_id',t));raise exception 'paused arc bypass';exception when others then if sqlerrm<>'arc_unavailable' then raise;end if;end;
 perform public.rpc_tv_editorial('notification_settings','{"types":["budget"],"interval_minutes":30}');
 perform private.tv_editorial_notice('budget','Синтетическое бюджетное уведомление');perform private.tv_editorial_notice('budget','Синтетическое бюджетное уведомление');
 if (select count(*) from public.tv_editorial_notices where kind='budget' and summary='Синтетическое бюджетное уведомление')<>1 then raise exception 'notice dedup failed';end if;
 perform public.rpc_tv_editorial('stop');if (select automatic_generation from public.tv_editorial_settings where id) then raise exception 'stop failed';end if;
 if public.tv_editorial_schedule_tick()->>'skipped'<>'automation_off' then raise exception 'stopped cron dispatched';end if;
 if (select count(*) from public.tv_universe_story_memory)<>before_memory or (select count(*) from public.tv_universe_joke_history)<>before_jokes then raise exception 'dry run polluted broadcast memory';end if;
end $$;
select 'Editorial regression passed; all writes rolled back' result;
rollback;
