-- Hosted regression, no paid network calls; ALL data changes are rolled back.
begin;
do $$
declare owner_id uuid;player_id uuid;mid uuid;pid uuid;fid uuid;r jsonb;q jsonb;j jsonb;sid uuid;req jsonb;before_memory bigint;before_jokes bigint;before_mentions bigint;cap numeric;uid uuid;sql text;
begin
 select id into owner_id from public.profiles where role='owner' and status='active' limit 1;
 select id into player_id from public.profiles where role='player' and status='active' limit 1;
 if owner_id is null or player_id is null then raise exception 'test identities missing';end if;
 if exists(select 1 from pg_tables where schemaname='public' and tablename like 'tv_ai_%' and not rowsecurity) then raise exception 'RLS missing';end if;
 if has_table_privilege('anon','public.tv_ai_models','select') or has_table_privilege('authenticated','public.tv_ai_generation_jobs','select') or has_function_privilege('authenticated','public.rpc_tv_ai_worker(text,jsonb)','execute') then raise exception 'direct access leak';end if;
 perform set_config('request.jwt.claims','{}',true);
 begin perform public.rpc_tv_ai_lab('list');raise exception 'anonymous bypass';exception when invalid_authorization_specification then null;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',player_id,'aal','aal2','role','authenticated')::text,true);
 begin perform public.rpc_tv_ai_lab('list');raise exception 'player bypass';exception when insufficient_privilege then if sqlerrm<>'forbidden' then raise;end if;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'aal','aal1','role','authenticated')::text,true);
 if (private.setting('admin_mfa_required','true'))::boolean then begin perform public.rpc_tv_ai_lab('list');raise exception 'MFA bypass';exception when insufficient_privilege then if sqlerrm<>'mfa_required' then raise;end if;end;end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'aal','aal2','role','authenticated')::text,true);
 select count(*) into before_memory from public.tv_universe_story_memory;select count(*) into before_jokes from public.tv_universe_joke_history;select count(*) into before_mentions from public.tv_universe_mention_history;
 select id into mid from public.tv_ai_models where provider='mock' limit 1;
 select id into pid from public.tv_universe_nodes where slug='ai-lab-editor-v1';
 select id into fid from public.tv_universe_nodes where kind='format' and approval='approved' and status='active' and visibility='public_fiction' limit 1;
 req:=jsonb_build_object('request_key',gen_random_uuid(),'mode','single','model_ids',jsonb_build_array(mid),'prompt_ids',jsonb_build_array(pid),'format_id',fid,'context_mode','none','topic','Синтетическая лаборатория громкого молчания');
 q:=public.rpc_tv_ai_lab('quote',req);uid:=(q->>'id')::uuid;
 if (q->>'max_cost')::numeric<>0 then raise exception 'mock must be free';end if;
 r:=public.rpc_tv_ai_lab('quote',req);if r->>'id'<>q->>'id' then raise exception 'quote not idempotent';end if;
 if (select count(*) from public.tv_ai_generation_jobs where experiment_id=uid)<>1 then raise exception 'duplicate jobs';end if;
 begin perform public.rpc_tv_ai_lab('run',jsonb_build_object('id',uid));raise exception 'approval bypass';exception when others then if sqlerrm<>'budget_approval_required' then raise;end if;end;
 perform public.rpc_tv_ai_lab('run',jsonb_build_object('id',uid,'approved_max',0));perform public.rpc_tv_ai_lab('run',jsonb_build_object('id',uid,'approved_max',0));
 j:=public.rpc_tv_ai_worker('claim',jsonb_build_object('experiment_id',uid));
 if j is null then raise exception 'claim missing';end if;
 if public.rpc_tv_ai_worker('claim',jsonb_build_object('experiment_id',uid)) is not null then raise exception 'duplicate dispatch';end if;
 -- Wrong lease cannot settle a generation.
 perform public.rpc_tv_ai_worker('finish',jsonb_build_object('id',j->>'id','lease_token',gen_random_uuid(),'status','failed','cost',0,'cost_status','not_billed'));
 if (select status from public.tv_ai_generation_jobs where id=(j->>'id')::uuid)<>'running' then raise exception 'lease fencing failed';end if;
 perform public.rpc_tv_ai_worker('finish',jsonb_build_object('id',j->>'id','lease_token',j->>'lease_token','status','failed','cost',0,'cost_status','not_billed','error','synthetic_test'));
 perform public.rpc_tv_ai_worker('finish',jsonb_build_object('id',j->>'id','lease_token',j->>'lease_token','status','failed','cost',100,'cost_status','not_billed'));
 if (select cost from public.tv_ai_generation_jobs where id=(j->>'id')::uuid)<>0 then raise exception 'double settlement';end if;
 -- Nonzero price fixture is synthetic and NEVER sent to an API.
 insert into public.tv_ai_models(name,provider,model_id,endpoint_key,active,input_limit,output_limit,input_price,output_price,price_date,price_source)
 values('ROLLBACK ONLY: synthetic tariff','openai','synthetic-never-call','openai',true,64000,1200,1,2,current_date,'https://example.invalid/synthetic-test') returning id into mid;
 update public.tv_ai_settings set daily_limit=1,monthly_limit=1,request_limit=1 where id;
 req:=req||jsonb_build_object('request_key',gen_random_uuid(),'model_ids',jsonb_build_array(mid));
 q:=public.rpc_tv_ai_lab('quote',req);uid:=(q->>'id')::uuid;cap:=(q->>'max_cost')::numeric;
 update public.tv_ai_settings set daily_limit=cap,monthly_limit=cap where id;
 perform public.rpc_tv_ai_lab('run',jsonb_build_object('id',uid,'approved_max',cap));
 q:=public.rpc_tv_ai_lab('quote',req||jsonb_build_object('request_key',gen_random_uuid()));
 begin perform public.rpc_tv_ai_lab('run',jsonb_build_object('id',q->>'id','approved_max',cap));raise exception 'daily budget bypass';exception when others then if sqlerrm<>'daily_budget' then raise;end if;end;
 update public.tv_ai_settings set daily_limit=1 where id;
 begin perform public.rpc_tv_ai_lab('run',jsonb_build_object('id',q->>'id','approved_max',cap));raise exception 'monthly budget bypass';exception when others then if sqlerrm<>'monthly_budget' then raise;end if;end;
 perform public.rpc_tv_ai_lab('cancel',jsonb_build_object('id',uid));
 if (select sum(reserved) from public.tv_ai_generation_jobs where experiment_id=uid)<>0 then raise exception 'cancel did not release';end if;
 perform public.rpc_tv_ai_lab('run',jsonb_build_object('id',q->>'id','approved_max',cap));
 j:=public.rpc_tv_ai_worker('claim',jsonb_build_object('experiment_id',q->>'id'));
 perform public.rpc_tv_ai_lab('cancel',jsonb_build_object('id',q->>'id'));
 if (select reserved from public.tv_ai_generation_jobs where id=(j->>'id')::uuid)<>cap then raise exception 'inflight cancelled billing';end if;
 update public.tv_ai_generation_jobs set lease_until=now()-interval '1 minute' where id=(j->>'id')::uuid;
 perform public.rpc_tv_ai_lab('results');
 if (select status from public.tv_ai_generation_jobs where id=(j->>'id')::uuid)<>'unknown' or (select reserved from public.tv_ai_generation_jobs where id=(j->>'id')::uuid)<>cap then raise exception 'expired lease unsafe';end if;
 if public.rpc_tv_ai_worker('claim',jsonb_build_object('experiment_id',q->>'id')) is not null then raise exception 'unknown request redispatched';end if;
 -- Zero-cost blind quote is shuffled and mapping omitted from API output.
 select id into mid from public.tv_ai_models where provider='mock' limit 1;
 req:=req||jsonb_build_object('request_key',gen_random_uuid(),'model_ids',jsonb_build_array(mid),'mode','blind');
 q:=public.rpc_tv_ai_lab('quote',req);uid:=(q->>'id')::uuid;
 if q->'quote'->0->'snapshot'?'model' then raise exception 'blind quote identity leaked';end if;
 perform public.rpc_tv_ai_lab('run',jsonb_build_object('id',uid,'approved_max',0));
 j:=public.rpc_tv_ai_worker('claim',jsonb_build_object('experiment_id',uid));
 update public.tv_ai_generation_jobs set status='succeeded',reserved=0,completed_at=now(),script='{"headline":"Синтетический тест","body":"Вымышленный тест"}' where id=(j->>'id')::uuid;
 r:=public.rpc_tv_ai_lab('results',jsonb_build_object('experiment_id',uid));
 if r->'jobs'->0->'model_id'<>'null'::jsonb or r->'jobs'->0->'accounting'<>'null'::jsonb then raise exception 'blind result leaked';end if;
 r:=public.rpc_tv_ai_lab('preview',jsonb_build_object('id',j->>'id'));sid:=(r->>'id')::uuid;
 if public.rpc_tv_ai_lab('get_preview',jsonb_build_object('id',sid))->'script' is null then raise exception 'preview unavailable';end if;
 update public.tv_ai_preview_sessions set expires_at=now()-interval '1 second' where id=sid;
 begin perform public.rpc_tv_ai_lab('get_preview',jsonb_build_object('id',sid));raise exception 'preview expiry bypass';exception when others then if sqlerrm<>'preview_expired' then raise;end if;end;
 perform public.rpc_tv_ai_lab('review',jsonb_build_object('id',j->>'id','scores','{"humor":7,"originality":7,"russian":7,"surprise":7,"delivery":7,"style":7,"context":7,"broadcast":7}'::jsonb,'verdict','revise','favorite',true));
 r:=public.rpc_tv_ai_lab('results',jsonb_build_object('experiment_id',uid));if r->'jobs'->0->'model_id'='null'::jsonb then raise exception 'blind not revealed after review';end if;
 r:=public.rpc_tv_ai_lab('leaderboard');if jsonb_array_length(r->'rows')<1 then raise exception 'leaderboard missing';end if;
 begin perform public.rpc_tv_ai_lab('edit',jsonb_build_object('id',j->>'id','script','{"body":"<script>evil()</script>"}'::jsonb,'checks','{"valid":true}'::jsonb));raise exception 'direct RPC edit bypass';exception when others then if sqlerrm<>'invalid_script' then raise;end if;end;
 if (select count(*) from public.tv_universe_story_memory)<>before_memory or (select count(*) from public.tv_universe_joke_history)<>before_jokes or (select count(*) from public.tv_universe_mention_history)<>before_mentions then raise exception 'Lab polluted broadcast memory';end if;
 if (select count(*) from public.tv_ai_test_cases)<30 then raise exception 'test library missing';end if;
 -- Revoke export permission before dispatch and verify no provider can be claimed.
 req:=req||jsonb_build_object('request_key',gen_random_uuid(),'mode','single');q:=public.rpc_tv_ai_lab('quote',req);uid:=(q->>'id')::uuid;
 perform public.rpc_tv_ai_lab('run',jsonb_build_object('id',uid,'approved_max',0));
 update public.tv_ai_models set active=false where id=mid;
 if public.rpc_tv_ai_worker('claim',jsonb_build_object('experiment_id',uid)) is not null then raise exception 'inactive model dispatched';end if;
 if exists(select 1 from public.tv_ai_generation_jobs where experiment_id=uid and reserved<>0) then raise exception 'revocation hold not released';end if;
 update public.tv_ai_models set active=true where id=mid;
 -- External export is distinct from office display permission.
 begin perform public.rpc_tv_ai_lab('context','{"context_mode":"universe","topic":"synthetic","corporate":true,"context":{"category":"personal"}}');raise exception 'external consent bypass';exception when others then if sqlerrm<>'external_consent_required' then raise;end if;end;
 if not private.tv_ai_valid_script('{"schema_version":1,"headline":"Молчание превысило полномочия","subtitle":"Министерство тишины","summary":"Вымышленная новость для бесплатной проверки лаборатории.","body":"Министерство тишины зарегистрировало первый случай громкого молчания. Проверка установила: гражданин ничего не сказал, но сделал это с явным превышением полномочий. Ему предложено впредь молчать письменно.","segments":[{"text":"Министерство тишины зарегистрировало первый случай громкого молчания. Проверка установила: гражданин ничего не сказал, но сделал это с явным превышением полномочий. Ему предложено впредь молчать письменно.","fact_ids":[]}],"ticker":"САТИРА · Министерство просит соблюдать письменную тишину","duration_seconds":60,"program":"news","studio":"news","pose":"desk","emotion":"serious","intro":"news","characters":[],"employee_mentions":[],"fact_ids":[],"event_ids":[],"fiction":true,"priority":3,"audience":"public"}'::jsonb,'{"context":{"audience":"public","facts":[]}}'::jsonb) then raise exception 'valid script rejected by SQL';end if;
 if private.tv_ai_valid_script(('{"schema_version":1,"headline":"Молчание превысило полномочия","subtitle":"Министерство тишины","summary":"Вымышленная новость для бесплатной проверки лаборатории.","body":"Министерство тишины зарегистрировало первый случай громкого молчания. Проверка установила: гражданин ничего не сказал, но сделал это с явным превышением полномочий. Ему предложено впредь молчать письменно.","segments":[{"text":"Министерство тишины зарегистрировало первый случай громкого молчания. Проверка установила: гражданин ничего не сказал, но сделал это с явным превышением полномочий. Ему предложено впредь молчать письменно.","fact_ids":[]}],"ticker":"САТИРА · Министерство просит соблюдать письменную тишину","duration_seconds":60,"program":"news","studio":"news","pose":"desk","emotion":"serious","intro":"news","characters":[],"employee_mentions":[],"fact_ids":[],"event_ids":[],"fiction":true,"priority":3,"audience":"public"}'::jsonb)||'{"fact_ids":["unknown"]}'::jsonb,'{"context":{"audience":"public","facts":[]}}'::jsonb) then raise exception 'fabricated fact ID accepted';end if;
 if public.rpc_tv_ai_prompt_history(jsonb_build_object('id',pid))->'audit' is null then raise exception 'prompt history missing';end if;
 -- All budget and worker mutations acquire the SAME transaction-scoped lock.
 select pg_get_functiondef('public.rpc_tv_ai_worker(text,jsonb)'::regprocedure) into sql;
 if position('pg_advisory_xact_lock(2911202610' in sql)=0 then raise exception 'worker lacks budget lock';end if;
end $$;
select 'AI Lab regression passed; all writes rolled back' result;
rollback;
