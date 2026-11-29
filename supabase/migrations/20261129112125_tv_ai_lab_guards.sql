-- Guard all direct RPC paths and redact the shuffled blind quote.
create or replace function public.rpc_tv_ai_lab(p_action text,p jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare actor public.profiles;cfg public.tv_ai_settings;m public.tv_ai_models;n public.tv_universe_nodes;
 e public.tv_ai_experiments;j public.tv_ai_generation_jobs;ctx jsonb;plan jsonb:='[]';snap jsonb;pr jsonb;req jsonb;uid uuid;mid uuid;pid uuid;tc jsonb;topics jsonb;
 total numeric:=0;cap numeric;spent numeric;day_start timestamptz;month_start timestamptz;i int:=0;x jsonb;k text;v int;sc jsonb;checks jsonb;
begin
 actor:=private.require_staff('admin');
 if octet_length(p::text)>100000 then raise exception 'payload_too_large';end if;
 select * into cfg from public.tv_ai_settings where id;
 if p_action='list' then
 return jsonb_build_object('models',(select coalesce(jsonb_agg(to_jsonb(a) order by priority,name),'[]') from public.tv_ai_models a),
 'settings',to_jsonb(cfg),'presets',(select coalesce(jsonb_agg(to_jsonb(a)),'[]') from public.tv_ai_presets a),
 'test_cases',(select coalesce(jsonb_agg(to_jsonb(a) order by name),'[]') from public.tv_ai_test_cases a),
 'consents',(select coalesce(jsonb_agg(to_jsonb(a)),'[]') from public.tv_ai_employee_consent a));
 elsif p_action='save_model' then
 uid:=coalesce(nullif(p->>'id','')::uuid,gen_random_uuid());
 if exists(select 1 from public.tv_ai_models where id=uid and version<>(p->>'version')::int) then raise exception 'version_conflict';end if;
 insert into public.tv_ai_models(id,name,provider,model_id,endpoint_key,active,structured_json,input_limit,output_limit,temperature,top_p,timeout_ms,retries,priority,input_price,cached_price,output_price,price_date,price_source,token_parameter)
 values(uid,p->>'name',p->>'provider',p->>'model_id',p->>'endpoint_key',coalesce((p->>'active')::boolean,false),coalesce((p->>'structured_json')::boolean,true),coalesce((p->>'input_limit')::int,16000),coalesce((p->>'output_limit')::int,1200),nullif(p->>'temperature','')::numeric,nullif(p->>'top_p','')::numeric,coalesce((p->>'timeout_ms')::int,15000),coalesce((p->>'retries')::int,0),coalesce((p->>'priority')::int,10),coalesce((p->>'input_price')::numeric,0),coalesce((p->>'cached_price')::numeric,0),coalesce((p->>'output_price')::numeric,0),nullif(p->>'price_date','')::date,coalesce(p->>'price_source',''),coalesce(p->>'token_parameter','max_tokens'))
 on conflict(id) do update set name=excluded.name,provider=excluded.provider,model_id=excluded.model_id,endpoint_key=excluded.endpoint_key,active=excluded.active,structured_json=excluded.structured_json,input_limit=excluded.input_limit,output_limit=excluded.output_limit,temperature=excluded.temperature,top_p=excluded.top_p,timeout_ms=excluded.timeout_ms,retries=excluded.retries,priority=excluded.priority,input_price=excluded.input_price,cached_price=excluded.cached_price,output_price=excluded.output_price,price_date=excluded.price_date,price_source=excluded.price_source,token_parameter=excluded.token_parameter;
 return jsonb_build_object('id',uid);
 elsif p_action='settings' then
 update public.tv_ai_settings set daily_limit=(p->>'daily_limit')::numeric,monthly_limit=(p->>'monthly_limit')::numeric,request_limit=(p->>'request_limit')::numeric,external_corporate_allowed=coalesce((p->>'external_corporate_allowed')::boolean,false),primary_model=nullif(p->>'primary_model','')::uuid,fallback_model=nullif(p->>'fallback_model','')::uuid,routing=coalesce(p->'routing','{}') where id and version=(p->>'version')::int;
 if not found then raise exception 'version_conflict';end if;
 elsif p_action='consent' then
 insert into public.tv_ai_employee_consent values((p->>'employee_id')::uuid,(p->>'external_allowed')::boolean,p->>'reason') on conflict(employee_id) do update set external_allowed=excluded.external_allowed,reason=excluded.reason;
 elsif p_action='save_case' then
 insert into public.tv_ai_test_cases(id,name,category,topic,format_id,active) values(coalesce(nullif(p->>'id','')::uuid,gen_random_uuid()),p->>'name',p->>'category',p->>'topic',nullif(p->>'format_id','')::uuid,coalesce((p->>'active')::boolean,true)) on conflict(id) do update set name=excluded.name,category=excluded.category,topic=excluded.topic,format_id=excluded.format_id,active=excluded.active;
 elsif p_action='save_preset' then
 insert into public.tv_ai_presets values(coalesce(nullif(p->>'id','')::uuid,gen_random_uuid()),p->>'name',p->'config') on conflict(id) do update set name=excluded.name,config=excluded.config;
 elsif p_action='context' then return jsonb_build_object('context',private.tv_ai_context(p));
 elsif p_action='quote' then
 perform pg_advisory_xact_lock(2911202610::bigint);
 select * into e from public.tv_ai_experiments where request_key=(p->>'request_key')::uuid;
 if found then
 if e.created_by<>actor.id then raise exception 'forbidden';end if;
 return jsonb_build_object('id',e.id,'quote',case when e.mode='blind' then (select jsonb_agg(jsonb_build_object('snapshot',(value->'snapshot')-'model')) from jsonb_array_elements(e.quote)) else e.quote end,'max_cost',e.max_cost,'status',e.status);
 end if;
 if p->>'mode' not in ('single','models','prompts','blind') or jsonb_array_length(p->'model_ids') not between 1 and 4 or jsonb_array_length(p->'prompt_ids') not between 1 and 4 then raise exception 'invalid_selection';end if;
 topics:=jsonb_build_array(jsonb_build_object('topic',p->>'topic','format_id',p->>'format_id'));
 if jsonb_array_length(coalesce(p->'test_ids','[]'))>0 then
 if jsonb_array_length(p->'test_ids')>12 then raise exception 'too_many_cases';end if;
 select jsonb_agg(jsonb_build_object('id',t.id,'topic',t.topic,'format_id',coalesce(t.format_id,nullif(p->>'format_id','')::uuid),'category',t.category)) into topics from public.tv_ai_test_cases t where t.active and t.id in(select value::uuid from jsonb_array_elements_text(p->'test_ids'));
 end if;
 for tc in select value from jsonb_array_elements(topics) loop
 req:=p||tc;ctx:=private.tv_ai_context(req);
 select * into n from public.tv_universe_nodes where id=nullif(req->>'format_id','')::uuid and kind='format' and status='active' and approval='approved';
 if not found then raise exception 'format_required';end if;
 for mid in select value::uuid from jsonb_array_elements_text(p->'model_ids') loop
 select * into m from public.tv_ai_models where id=mid and active;
 if not found then raise exception 'model_inactive';end if;
 if m.provider<>'mock' and (m.price_date<current_date-90 or m.price_date>current_date) then raise exception 'price_stale';end if;
 for pid in select value::uuid from jsonb_array_elements_text(p->'prompt_ids') loop
 select to_jsonb(a) into pr from public.tv_universe_nodes a where id=pid and kind='prompt' and status='active' and approval='approved';
 if pr is null then raise exception 'prompt_required';end if;
 if not coalesce((p->>'corporate')::boolean,false) and (pr->>'visibility'<>'public_fiction' or cardinality(private.tv_universe_detect_mentions(pr::text||to_jsonb(n)::text))>0) then raise exception 'personal_context_forbidden';end if;
 if length(coalesce(req->>'topic','')) not between 1 and 2000 or octet_length(coalesce(p->'humor','{}')::text)>3000 then raise exception 'invalid_topic';end if;
 if nullif(p->>'parent_id','') is not null then
 select * into j from public.tv_ai_generation_jobs where id=(p->>'parent_id')::uuid and script is not null;
 if not found then raise exception 'no_script';end if;
 if cardinality(private.tv_universe_detect_mentions(j.script::text))>0 then raise exception 'personal_context_forbidden';end if;
 end if;
 snap:=jsonb_build_object('model',to_jsonb(m),'prompt',pr,'context',ctx,'format',to_jsonb(n),'topic',req->>'topic','humor',coalesce(p->'humor','{}'),'test_id',tc->'id','category',tc->'category','mock_scenario',coalesce(p->>'mock_scenario','success'),'parent_id',p->'parent_id','previous_script',j.script,'revision',left(coalesce(p->>'revision',''),1000),'pseudonymize',coalesce((p->>'pseudonymize')::boolean,true));
 if cardinality(private.tv_universe_detect_mentions(snap::text))>0 then
 if not coalesce((p->>'corporate')::boolean,false) or not cfg.external_corporate_allowed then raise exception 'personal_context_forbidden';end if;
 if exists(select 1 from unnest(private.tv_universe_detect_mentions(snap::text)) e(id) where not exists(select 1 from public.tv_ai_employee_consent c where c.employee_id=e.id and c.external_allowed)) then raise exception 'external_consent_required';end if;
 end if;
 -- UTF-8 byte upper bound plus protocol/schema allowance; output includes reasoning.
 if octet_length(snap::text)+6000>m.input_limit then raise exception 'input_limit';end if;
 cap:=ceil(((m.input_limit*m.input_price+m.output_limit*m.output_price)/1000000)*1000000000)/1000000000;
 if cap>cfg.request_limit then raise exception 'request_budget';end if;
 plan:=plan||jsonb_build_array(jsonb_build_object('snapshot',snap,'max_cost',cap));total:=total+cap;i:=i+1;
 if i>12 then raise exception 'too_many_cases';end if;
 end loop;end loop;end loop;
 if i=0 then raise exception 'empty_experiment';end if;
 if p->>'mode'='blind' then select jsonb_agg(value order by random()) into plan from jsonb_array_elements(plan);end if;
 insert into public.tv_ai_experiments(request_key,created_by,mode,request,quote,max_cost) values((p->>'request_key')::uuid,actor.id,p->>'mode',p,plan,total) returning * into e;
 i:=0;for x in select value from jsonb_array_elements(plan) loop
 i:=i+1;insert into public.tv_ai_generation_jobs(experiment_id,ordinal,model_id,snapshot,max_cost) values(e.id,i,(x->'snapshot'->'model'->>'id')::uuid,x->'snapshot',(x->>'max_cost')::numeric);end loop;
 return jsonb_build_object('id',e.id,'quote',case when e.mode='blind' then (select jsonb_agg(jsonb_build_object('snapshot',(value->'snapshot')-'model')) from jsonb_array_elements(plan)) else plan end,'max_cost',total,'status','quoted','expires_at',e.expires_at);
 elsif p_action='resume' then
 select * into e from public.tv_ai_experiments where id=(p->>'id')::uuid and created_by=actor.id and status='running';
 if not found then raise exception 'forbidden';end if;
 insert into public.tv_ai_audit(actor_id,action,entity_id) values(actor.id,p_action,e.id);
 return jsonb_build_object('id',e.id,'status','running');
 elsif p_action='run' then
 perform pg_advisory_xact_lock(2911202610::bigint);
 select * into e from public.tv_ai_experiments where id=(p->>'id')::uuid for update;
 if e.id is null or e.created_by<>actor.id then raise exception 'forbidden';end if;
 if e.status<>'quoted' then return jsonb_build_object('id',e.id,'status',e.status,'replayed',true);end if;
 if e.expires_at<now() then raise exception 'quote_expired';end if;
 if p->>'approved_max' is null or (p->>'approved_max')::numeric<e.max_cost then raise exception 'budget_approval_required';end if;
 day_start:=date_trunc('day',now() at time zone 'Asia/Nicosia') at time zone 'Asia/Nicosia';
 month_start:=date_trunc('month',now() at time zone 'Asia/Nicosia') at time zone 'Asia/Nicosia';
 -- Count all outstanding holds, even if made in a previous budget period.
 select coalesce(sum(reserved+case when created_at>=day_start then cost else 0 end),0) into spent from public.tv_ai_generation_jobs;
 if spent+e.max_cost>cfg.daily_limit then raise exception 'daily_budget';end if;
 select coalesce(sum(reserved+case when created_at>=month_start then cost else 0 end),0) into spent from public.tv_ai_generation_jobs;
 if spent+e.max_cost>cfg.monthly_limit then raise exception 'monthly_budget';end if;
 update public.tv_ai_generation_jobs set status='queued',reserved=max_cost where experiment_id=e.id and status='quoted';
 update public.tv_ai_experiments set status='running' where id=e.id;
 insert into public.tv_ai_audit(actor_id,action,entity_id) values(actor.id,p_action,e.id);
 return jsonb_build_object('id',e.id,'status','running');
 elsif p_action='results' then
 -- An expired in-flight lease is NEVER requeued: provider may have charged already.
 update public.tv_ai_generation_jobs set status='unknown',error='Исход запроса неизвестен. Резерв сохранён; повтор запрещён.',completed_at=now() where status='running' and lease_until<now();
 return jsonb_build_object('jobs',coalesce((select jsonb_agg(to_jsonb(z) order by z.created_at desc,z.ordinal) from (
 select j.id,j.experiment_id,j.ordinal,j.status,j.script,j.checks,j.error,j.created_at,j.started_at,j.completed_at,
 case when e.mode='blind' and not exists(select 1 from public.tv_ai_generation_reviews r where r.generation_id=j.id and r.reviewer=actor.id) then null else j.model_id end model_id,
 case when e.mode='blind' and not exists(select 1 from public.tv_ai_generation_reviews r where r.generation_id=j.id and r.reviewer=actor.id) then null else jsonb_build_object('model',j.snapshot->'model','prompt',j.snapshot->'prompt','format',j.snapshot->'format','topic',j.snapshot->'topic','category',j.snapshot->'category') end details,
 case when e.mode='blind' and not exists(select 1 from public.tv_ai_generation_reviews r where r.generation_id=j.id and r.reviewer=actor.id) then null else jsonb_build_object('usage',j.usage,'cost',j.cost,'reserved',j.reserved,'cost_status',j.cost_status,'max_cost',j.max_cost) end accounting,
 (select to_jsonb(r) from public.tv_ai_generation_reviews r where r.generation_id=j.id and r.reviewer=actor.id) review
 from public.tv_ai_generation_jobs j join public.tv_ai_experiments e on e.id=j.experiment_id
 where (nullif(p->>'experiment_id','') is null or e.id=(p->>'experiment_id')::uuid) order by j.created_at desc,j.ordinal limit 200) z),'[]'));
 elsif p_action='cancel' then
 perform pg_advisory_xact_lock(2911202610::bigint);
 update public.tv_ai_generation_jobs set status='cancelled',reserved=0,completed_at=now() where experiment_id=(p->>'id')::uuid and status in ('quoted','queued');
 -- In-flight jobs keep their lease and reservation; cancellation cannot undo billing.
 elsif p_action='review' then
 sc:=p->'scores';if jsonb_typeof(sc)<>'object' then raise exception 'invalid_scores';end if;
 foreach k in array array['humor','originality','russian','surprise','delivery','style','context','broadcast'] loop
 v:=(sc->>k)::int;if v is null or v not between 1 and 10 then raise exception 'invalid_scores';end if;
 end loop;
 select * into j from public.tv_ai_generation_jobs where id=(p->>'id')::uuid;
 if j.script is null then raise exception 'no_script';end if;
 if p->>'verdict'='ready' and j.status<>'succeeded' then raise exception 'invalid_script';end if;
 insert into public.tv_ai_generation_reviews values(j.id,actor.id,sc,p->>'verdict',nullif(p->>'liked','')::boolean,coalesce((p->>'favorite')::boolean,false),coalesce(p->>'comment',''),coalesce(p->>'reason',''),now()) on conflict(generation_id,reviewer) do update set scores=excluded.scores,verdict=excluded.verdict,liked=excluded.liked,favorite=excluded.favorite,comment=excluded.comment,reason=excluded.reason;
 elsif p_action='edit' then
 select * into j from public.tv_ai_generation_jobs where id=(p->>'id')::uuid;
 if j.id is null then raise exception 'not_found';end if;
 if not private.tv_ai_valid_script(p->'script',j.snapshot) then raise exception 'invalid_script';end if;
 checks:=private.tv_universe_check(jsonb_build_object('jokes',jsonb_build_array(p->'script'->>'body'),'employee_ids',to_jsonb(private.tv_universe_detect_mentions((p->'script')::text))));
 if checks->>'allowed'<>'true' or cardinality(private.tv_universe_detect_mentions((p->'script')::text))>0 then raise exception 'invalid_script';end if;
 -- Create a version, never mutate an already reviewed result.
 insert into public.tv_ai_generation_jobs(experiment_id,ordinal,model_id,snapshot,status,max_cost,script,checks,cost_status,completed_at)
 values(j.experiment_id,100000+(select count(*) from public.tv_ai_generation_jobs),j.model_id,j.snapshot||jsonb_build_object('parent_id',j.id,'manual_edit',true),'succeeded',0,p->'script',jsonb_build_object('valid',true,'editorial',checks),'manual',now()) returning id into uid;
 return jsonb_build_object('id',uid);
 elsif p_action='preview' then
 select * into j from public.tv_ai_generation_jobs where id=(p->>'id')::uuid and status='succeeded';
 if j.id is null then raise exception 'invalid_script';end if;
 delete from public.tv_ai_preview_sessions where expires_at<now();
 insert into public.tv_ai_preview_sessions(generation_id,created_by) values(j.id,actor.id) returning id into uid;
 return jsonb_build_object('id',uid);
 elsif p_action='get_preview' then
 select a.generation_id into uid from public.tv_ai_preview_sessions a where a.id=(p->>'id')::uuid and a.created_by=actor.id and a.expires_at>now();
 if uid is null then raise exception 'preview_expired';end if;
 return (select jsonb_build_object('script',script) from public.tv_ai_generation_jobs where id=uid);
 elsif p_action='expenses' then
 return jsonb_build_object('daily',(select coalesce(sum(cost),0) from public.tv_ai_generation_jobs where (created_at at time zone 'Asia/Nicosia')::date=(now() at time zone 'Asia/Nicosia')::date),
 'weekly',(select coalesce(sum(cost),0) from public.tv_ai_generation_jobs where created_at>=now()-interval '7 days'),
 'monthly',(select coalesce(sum(cost),0) from public.tv_ai_generation_jobs where date_trunc('month',created_at at time zone 'Asia/Nicosia')=date_trunc('month',now() at time zone 'Asia/Nicosia')),
 'reserved',(select coalesce(sum(reserved),0) from public.tv_ai_generation_jobs),
 'models',(select coalesce(jsonb_agg(q),'[]') from(select model_id,count(*) requests,sum(cost) cost,avg(cost) average from public.tv_ai_generation_jobs where started_at is not null group by model_id) q));
 elsif p_action='leaderboard' then
 return jsonb_build_object('rows',(select coalesce(jsonb_agg(q),'[]') from(
 select j.model_id,(j.snapshot->'model'->>'version')::int model_version,j.snapshot->'format'->>'id' format_id,j.snapshot->'prompt'->>'id' prompt_id,j.snapshot->'prompt'->>'version' prompt_version,j.snapshot->>'category' category,
 count(*) samples,count(r.generation_id) reviewed,avg((r.scores->>'humor')::numeric) score,percentile_cont(.5) within group(order by (r.scores->>'humor')::numeric) median,
 avg((r.scores->>'russian')::numeric) russian,avg((r.scores->>'originality')::numeric) originality,
 count(*) filter(where r.verdict='ready') approved,avg(case when r.verdict='ready' then 1 else 0 end) approval_rate,
 avg(case when j.status='succeeded' then 1 else 0 end) valid_rate,count(*) filter(where j.status in ('failed','invalid','unknown')) errors,
 avg(extract(epoch from j.completed_at-j.started_at)) latency,percentile_cont(.95) within group(order by extract(epoch from j.completed_at-j.started_at)) p95,
 avg(coalesce((j.usage->>'input_tokens')::numeric,0)+coalesce((j.usage->>'output_tokens')::numeric,0)) tokens,avg(j.cost) average_cost,sum(j.cost) total_cost,
 sum(j.cost)/nullif(count(*) filter(where r.verdict='ready'),0) approved_cost,1000*avg(j.cost) thousand_forecast
 from public.tv_ai_generation_jobs j left join public.tv_ai_generation_reviews r on r.generation_id=j.id and r.reviewer=actor.id
 where j.started_at is not null and (nullif(p->>'format_id','') is null or j.snapshot->'format'->>'id'=p->>'format_id') and (nullif(p->>'prompt_id','') is null or j.snapshot->'prompt'->>'id'=p->>'prompt_id') and (nullif(p->>'category','') is null or j.snapshot->>'category'=p->>'category')
 and not exists(select 1 from public.tv_ai_experiments e where e.id=j.experiment_id and e.mode='blind' and r.generation_id is null)
 group by j.model_id,j.snapshot->'model'->>'version',j.snapshot->'format'->>'id',j.snapshot->'prompt'->>'id',j.snapshot->'prompt'->>'version',j.snapshot->>'category') q));
 elsif p_action='purge' then
 -- Manual maintenance only. Never delete unsettled holds, favorite or approved results.
 delete from public.tv_ai_experiments e where e.created_at<now()-interval '90 days'
 and not exists(select 1 from public.tv_ai_generation_jobs j where j.experiment_id=e.id and (j.reserved>0 or j.status in ('running','queued','unknown') or exists(select 1 from public.tv_ai_generation_reviews r where r.generation_id=j.id and (r.favorite or r.verdict='ready'))));
 elsif p_action='audit' then return jsonb_build_object('audit',(select coalesce(jsonb_agg(q),'[]') from(select * from public.tv_ai_audit order by id desc limit 100) q));
 else raise exception 'unknown_action';end if;
 insert into public.tv_ai_audit(actor_id,action,entity_id,details) values(actor.id,p_action,nullif(p->>'id','')::uuid,p- 'script');
 return jsonb_build_object('ok',true);
end $$;

create or replace function public.rpc_tv_ai_worker(p_action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare j public.tv_ai_generation_jobs;uid uuid;checks jsonb;cost numeric;
begin
 perform pg_advisory_xact_lock(2911202610::bigint);
 if p_action='claim' then
 if (select count(*) from public.tv_ai_generation_jobs where status='running' and lease_until>now())>=2 then return null;end if;
 select * into j from public.tv_ai_generation_jobs where experiment_id=(p->>'experiment_id')::uuid and status='queued' order by ordinal for update skip locked limit 1;
 if j.id is null then return null;end if;
 update public.tv_ai_generation_jobs set status='running',started_at=now(),lease_token=gen_random_uuid(),lease_until=now()+interval '40 seconds',cost_status='pending' where id=j.id returning * into j;
 return to_jsonb(j);
 elsif p_action='finish' then
 select * into j from public.tv_ai_generation_jobs where id=(p->>'id')::uuid for update;
 if j.status not in ('running','unknown') or j.lease_token<>(p->>'lease_token')::uuid then return jsonb_build_object('replayed',true);end if;
 checks:=coalesce(p->'checks','{}');
 if p->>'status'='succeeded' and not private.tv_ai_valid_script(p->'script',j.snapshot) then raise exception 'invalid_script';end if;
 if p->'script' is not null and p->'script'<>'null'::jsonb then
 checks:=checks||jsonb_build_object('editorial',private.tv_universe_check(jsonb_build_object('jokes',jsonb_build_array(p->'script'->>'body'),'employee_ids',to_jsonb(private.tv_universe_detect_mentions((p->'script')::text)))));
 if cardinality(private.tv_universe_detect_mentions((p->'script')::text))>0 and not coalesce((j.snapshot->'context'->>'audience')='office',false) then checks:=checks||'{"personal_forbidden":true}';end if;
 end if;
 if exists(select 1 from unnest(private.tv_universe_detect_mentions((p->'script')::text)) e(id) where not exists(select 1 from jsonb_array_elements(coalesce(j.snapshot->'context'->'employees','[]')) allowed where allowed->>'id'=e.id::text)) then checks:=checks||'{"personal_forbidden":true}';end if;
 cost:=greatest(0,coalesce((p->>'cost')::numeric,j.max_cost));
 update public.tv_ai_generation_jobs set status=case when p->>'status'='succeeded' and (checks->'editorial'->>'allowed'='false' or checks->>'personal_forbidden'='true') then 'invalid' else p->>'status' end,
 script=p->'script',checks=checks,error=left(p->>'error',300),usage=coalesce(p->'usage','{}'),
 cost=case when p->>'status'='unknown' then 0 else cost end,reserved=case when p->>'status'='unknown' then j.max_cost else 0 end,cost_status=p->>'cost_status',completed_at=now() where id=j.id;
 if not exists(select 1 from public.tv_ai_generation_jobs where experiment_id=j.experiment_id and status in ('queued','running')) then update public.tv_ai_experiments set status='complete' where id=j.experiment_id;end if;
 return jsonb_build_object('ok',true);
 end if;raise exception 'unknown_action';
end $$;
