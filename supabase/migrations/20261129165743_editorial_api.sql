create function private.tv_editorial_retry(plan_id uuid,actor uuid,p jsonb,is_auto boolean default false) returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare r public.tv_editorial_plans;j public.tv_ai_generation_jobs;c public.tv_editorial_settings;a public.tv_ai_settings;m public.tv_ai_models;q jsonb;req jsonb;cap numeric;
begin
 perform private.tv_editorial_lock();select * into r from public.tv_editorial_plans where id=plan_id for update;select * into j from public.tv_ai_generation_jobs where id=r.generation_id;select * into c from public.tv_editorial_settings where id;select * into a from public.tv_ai_settings where id;
 if j.status='unknown' or (j.status='running' and j.lease_until<now()) or j.reserved>0 then raise exception 'unknown_billing_retry_forbidden';end if;
 if r.status not in ('failed','rejected','needs_review','ready') or r.attempts>=2 then raise exception 'retry_unavailable';end if;
 if is_auto then
 if not c.model_fallback or not c.automatic_generation or c.owner_approved_by is null or r.dry_run or j.status not in ('failed','invalid') or r.attempts>0 then raise exception 'fallback_not_allowed';end if;
 select * into m from public.tv_ai_models where id=coalesce(nullif(a.routing->r.format_id::text->>'fallback','')::uuid,nullif(a.routing->r.category->>'fallback','')::uuid,a.fallback_model) and active and id<>j.model_id;
 cap:=(m.input_limit*m.input_price+m.output_limit*m.output_price)/1000000;
 if m.id is null or cap>j.max_cost then raise exception 'fallback_more_expensive';end if;
 else select * into m from public.tv_ai_models where id=coalesce(nullif(p->>'model_id','')::uuid,j.model_id) and active;end if;
 if m.id is null or (r.dry_run and m.provider<>'mock') then raise exception 'model_unavailable';end if;
 select request into req from public.tv_ai_experiments where id=j.experiment_id;
 req:=req||jsonb_build_object('request_key',gen_random_uuid(),'model_ids',jsonb_build_array(m.id),'revision',left(coalesce(p->>'revision','Переработай идею и концовку, сохраняя факты.'),1000));
 if j.script is not null and not is_auto then req:=req||jsonb_build_object('parent_id',j.id);end if;
 q:=private.tv_ai_quote_for(actor,req);
 update public.tv_editorial_plans set experiment_id=(q->>'id')::uuid,generation_id=(select id from public.tv_ai_generation_jobs where experiment_id=(q->>'id')::uuid limit 1),status='planned',attempts=attempts+1,data=jsonb_set(data,'{previous_generations}',coalesce(data->'previous_generations','[]')||jsonb_build_array(j.id)) where id=r.id;
 return q;
end $$;

create function public.rpc_tv_editorial(p_action text,p jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare actor public.profiles;c public.tv_editorial_settings;r public.tv_editorial_plans;j public.tv_ai_generation_jobs;n public.tv_universe_nodes;q jsonb;x jsonb;node_id uuid;cat text;parent uuid;score int;verdict text;
begin
 actor:=private.require_staff('admin');if octet_length(p::text)>100000 then raise exception 'payload_too_large';end if;
 select * into c from public.tv_editorial_settings where id;
 if p_action='list' then
 return jsonb_build_object('settings',to_jsonb(c),'health',(select to_jsonb(h) from public.tv_editorial_health h where id),
 'plans',(select coalesce(jsonb_agg(q order by q.created_at desc),'[]') from(select x.*,g.script,g.error,g.usage,g.cost,g.cost_status,g.model_id,g.status generation_status,m.name model_name from public.tv_editorial_plans x left join public.tv_ai_generation_jobs g on g.id=x.generation_id left join public.tv_ai_models m on m.id=g.model_id order by x.created_at desc limit 200) q),
 'topics',(select coalesce(jsonb_agg(to_jsonb(n)||jsonb_build_object('uses',(select count(*) from public.tv_editorial_plans z where z.topic_id=n.id),'last_used',(select max(created_at) from public.tv_editorial_plans z where z.topic_id=n.id),'quality',(select avg(v.score) from public.tv_editorial_reviews v join public.tv_editorial_plans z on z.id=v.plan_id where z.topic_id=n.id)) order by n.name),'[]') from public.tv_universe_nodes n where n.data->>'editorial_kind' in ('topic','topic_group','fallback')),
 'arcs',(select coalesce(jsonb_agg(to_jsonb(n)),'[]') from public.tv_universe_nodes n where kind='arc'),
 'weights',(select jsonb_agg(to_jsonb(w)) from public.tv_universe_content_weights w),'models',(select jsonb_agg(to_jsonb(m)) from public.tv_ai_models m),'ai_settings',(select to_jsonb(s) from public.tv_ai_settings s where id),
 'notices',(select coalesce(jsonb_agg(q),'[]') from(select id,kind,bucket_at,count,summary,status from public.tv_editorial_notices order by bucket_at desc limit 100) q));
 elsif p_action='plan' or p_action='dry_run' then
 q:=private.tv_editorial_plan(actor.id,p||jsonb_build_object('automatic',false,'force_mock',p_action='dry_run'));
 if p_action='dry_run' and q->'plan'->>'id' is not null then
 r:=jsonb_populate_record(null::public.tv_editorial_plans,q->'plan');q:=private.tv_editorial_prepare(r.id,actor.id,'{}');perform private.tv_ai_start_for(actor.id,jsonb_build_object('id',q->>'id','approved_max',0));
 update public.tv_editorial_plans set status='queued' where id=r.id;
 return q||jsonb_build_object('plan_id',r.id,'status','running');
 end if;return q;
 elsif p_action='quote' then return private.tv_editorial_prepare((p->>'id')::uuid,actor.id,p);
 elsif p_action='run' then
 perform private.tv_editorial_lock();select * into r from public.tv_editorial_plans where id=(p->>'id')::uuid for update;
 if r.id is null or r.experiment_id is null then raise exception 'quote_required';end if;
 if c.mode='disabled' and not r.dry_run then raise exception 'disabled';end if;
 q:=private.tv_ai_start_for(r.created_by,jsonb_build_object('id',r.experiment_id,'approved_max',p->'approved_max'));
 update public.tv_editorial_plans set status='queued' where id=r.id and status='planned';return q||jsonb_build_object('plan_id',r.id);
 elsif p_action='refresh' then
 for r in select * from public.tv_editorial_plans where status in ('planned','queued','generating','validating') loop perform private.tv_editorial_ingest(r.id);end loop;return jsonb_build_object('ok',true);
 elsif p_action='retry' then return private.tv_editorial_retry((p->>'id')::uuid,actor.id,p,false);
 elsif p_action='fallback' then return private.tv_editorial_fallback(actor.id,p);
 elsif p_action='stop' then
 perform private.tv_editorial_lock();update public.tv_editorial_settings set automatic_generation=false,owner_approved_by=null,owner_approved_at=null where id;
 for r in select * from public.tv_editorial_plans where automatic and status in ('planned','queued','proposed') loop
 if r.experiment_id is not null then perform public.rpc_tv_ai_lab('cancel',jsonb_build_object('id',r.experiment_id));end if;
 update public.tv_editorial_plans set status='cancelled',reason='Аварийная остановка автоматизации' where id=r.id;
 end loop;
 elsif p_action='settings' then
 perform private.tv_editorial_lock();
 if coalesce((p->>'publication_enabled')::boolean,false) then raise exception 'broadcast_stage_disabled';end if;
 if coalesce((p->>'automatic_generation')::boolean,false) and p->>'mode' in ('semi','auto') then perform private.require_staff('owner');
 if not coalesce((p->>'approve_paid_automation')::boolean,false) then raise exception 'owner_automation_approval_required';end if;
 if (select daily_limit<=0 or monthly_limit<=0 from public.tv_ai_settings where id) then raise exception 'positive_lab_budget_required';end if;
 end if;
 update public.tv_editorial_settings set mode=p->>'mode',automatic_generation=coalesce((p->>'automatic_generation')::boolean,false),event_enabled=coalesce((p->>'event_enabled')::boolean,false),personal_enabled=coalesce((p->>'personal_enabled')::boolean,false),external_export=coalesce((p->>'external_export')::boolean,false),fallback_enabled=coalesce((p->>'fallback_enabled')::boolean,true),model_fallback=coalesce((p->>'model_fallback')::boolean,false),
 starts=(p->>'starts')::time,ends=(p->>'ends')::time,weekdays=array(select value::int from jsonb_array_elements_text(p->'weekdays')),min_interval_minutes=(p->>'min_interval_minutes')::int,max_interval_minutes=(p->>'max_interval_minutes')::int,target_daily=(p->>'target_daily')::int,max_daily=(p->>'max_daily')::int,reserve_size=(p->>'reserve_size')::int,max_age_hours=(p->>'max_age_hours')::int,event_poll_minutes=(p->>'event_poll_minutes')::int,outside_hours=coalesce((p->>'outside_hours')::boolean,false),manual_outside_hours=coalesce((p->>'manual_outside_hours')::boolean,true),review_all=coalesce((p->>'review_all')::boolean,true),idea_days=coalesce((p->>'idea_days')::int,7),format_gap_minutes=coalesce((p->>'format_gap_minutes')::int,15),character_gap_minutes=coalesce((p->>'character_gap_minutes')::int,60),
 owner_approved_by=case when (p->>'automatic_generation')::boolean and p->>'mode' in ('semi','auto') then actor.id end,owner_approved_at=case when (p->>'automatic_generation')::boolean and p->>'mode' in ('semi','auto') then now() end,automation_actor=actor.id where id and version=(p->>'version')::int;
 if not found then raise exception 'version_conflict';end if;
 elsif p_action='weights' then
 if exists(select 1 from jsonb_array_elements(p->'weights') x where (x->>'weight')::int not between 0 and 1000) or (select sum((x->>'weight')::int) from jsonb_array_elements(p->'weights') x)<=0 then raise exception 'invalid_weights';end if;
 update public.tv_universe_content_weights w set weight=(x->>'weight')::int from jsonb_array_elements(p->'weights') x where w.category=x->>'category';
 elsif p_action='save_topic' then
 node_id:=coalesce(nullif(p->>'id','')::uuid,gen_random_uuid());cat:=p->'data'->>'category';parent:=nullif(p->'data'->>'parent_id','')::uuid;
 if p->'data'->>'editorial_kind' not in ('topic','topic_group','fallback') then raise exception 'invalid_topic';end if;
 if p->'data'->>'editorial_kind'<>'fallback' and (not exists(select 1 from public.tv_universe_content_weights where category=cat) or coalesce((p->'data'->>'weight')::int,-1) not between 0 and 1000 or coalesce((p->'data'->>'cooldown_minutes')::int,-1) not between 1 and 525600) then raise exception 'invalid_topic';end if;
 if parent is not null then
 if not exists(select 1 from public.tv_universe_nodes where id=parent and data->>'editorial_kind'='topic_group' and data->>'category'=cat) then raise exception 'invalid_parent';end if;
 if exists(with recursive chain as(select parent id,0 d union all select nullif(n.data->>'parent_id','')::uuid,ch.d+1 from chain ch join public.tv_universe_nodes n on n.id=ch.id where ch.id is not null and ch.d<20) select 1 from chain where id=node_id or d>=20) then raise exception 'topic_cycle';end if;
 end if;
 if p->'data'->>'editorial_kind'='fallback' then
 if not private.tv_ai_valid_script(p->'data'->'script','{"context":{"audience":"public"}}') or cardinality(private.tv_universe_detect_mentions((p->'data'->'script')::text))>0 then raise exception 'invalid_script';end if;
 end if;
 if exists(select 1 from jsonb_array_elements_text(coalesce(p->'data'->'formats','[]')) f where not exists(select 1 from public.tv_universe_nodes where id=f::uuid and kind='format')) then raise exception 'invalid_format';end if;
 q:=public.rpc_tv_universe('save',jsonb_build_object('id',node_id,'version',coalesce((p->>'version')::int,0),'kind','lore','name',p->>'name','body',coalesce(p->>'body',''),'data',p->'data','classification','fiction','visibility','public_fiction','approval','approved','status',coalesce(p->>'status','active'),'source','Editorial Editor','tags',jsonb_build_array('editorial-topics')));return q;
 elsif p_action='save_arc' then
 if p->'data'->>'state' not in ('open','paused','resolved') then raise exception 'invalid_arc_state';end if;
 return public.rpc_tv_universe('save',p||jsonb_build_object('kind','arc','classification','fiction','visibility','public_fiction','approval','approved','source','Story Engine'));
 elsif p_action='review' then
 perform private.tv_editorial_lock();select * into r from public.tv_editorial_plans where id=(p->>'id')::uuid for update;select * into j from public.tv_ai_generation_jobs where id=r.generation_id;
 verdict:=p->>'verdict';score:=(p->>'score')::int;
 if verdict not in ('ready','rejected','needs_review') or score not between 1 and 10 or r.status in ('aired','scheduled') then raise exception 'invalid_review';end if;
 if verdict='ready' then
 if j.status<>'succeeded' or r.expires_at<now() or not private.tv_ai_valid_script(j.script,j.snapshot) or not coalesce((r.checks->>'valid')::boolean,false) then raise exception 'invalid_script';end if;
 if r.arc_id is not null and not exists(select 1 from public.tv_universe_nodes where id=r.arc_id and version=r.arc_version and data->>'state'='open') then raise exception 'arc_version_conflict';end if;
 end if;
 insert into public.tv_editorial_reviews values(r.id,actor.id,score,verdict,left(coalesce(p->>'comment',''),2000),now()) on conflict(plan_id,reviewer) do update set score=excluded.score,verdict=excluded.verdict,comment=excluded.comment,created_at=now();
 update public.tv_editorial_plans set status=verdict,priority=coalesce((p->>'priority')::int,priority),comment=left(coalesce(p->>'comment',''),2000),reason=left(coalesce(p->>'reason',''),500) where id=r.id;
 elsif p_action='edit' then
 perform private.tv_editorial_lock();select * into r from public.tv_editorial_plans where id=(p->>'id')::uuid for update;
 if r.status in ('aired','scheduled') then raise exception 'plan_unavailable';end if;
 q:=public.rpc_tv_ai_lab('edit',jsonb_build_object('id',r.generation_id,'script',p->'script'));
 update public.tv_editorial_plans set generation_id=(q->>'id')::uuid,status='validating',comment=coalesce(p->>'comment','') where id=r.id;
 return private.tv_editorial_ingest(r.id);
 elsif p_action='preview' then
 select generation_id into node_id from public.tv_editorial_plans where id=(p->>'id')::uuid;return public.rpc_tv_ai_lab('preview',jsonb_build_object('id',node_id));
 elsif p_action='cancel' then
 select * into r from public.tv_editorial_plans where id=(p->>'id')::uuid;
 if r.status in ('aired','scheduled') then raise exception 'plan_unavailable';end if;
 if r.experiment_id is not null then perform public.rpc_tv_ai_lab('cancel',jsonb_build_object('id',r.experiment_id));end if;
 update public.tv_editorial_plans set status='cancelled',reason='Решение редактора' where id=r.id;
 elsif p_action='monitor' then
 return jsonb_build_object('collectors',public.tv_collector_health(),'health',(select to_jsonb(h) from public.tv_editorial_health h where id),'stuck',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from public.tv_editorial_plans x where status in ('generating','queued') and created_at<now()-interval '5 minutes'),
 'dead_events',(select count(*) from public.tv_editorial_items where status='dead'),'notices',(select coalesce(jsonb_agg(to_jsonb(n)),'[]') from public.tv_editorial_notices n where status='pending'));
 elsif p_action='stats' then
 return jsonb_build_object('groups',(select coalesce(jsonb_agg(q),'[]') from(select x.category,x.source,x.status,x.dry_run,x.format_id,g.model_id,count(*) samples,sum(g.cost) cost,avg(g.cost) average_cost,avg(v.score) humor from public.tv_editorial_plans x left join public.tv_ai_generation_jobs g on g.id=x.generation_id left join lateral(select avg(score) score from public.tv_editorial_reviews where plan_id=x.id) v on true where x.created_at>=now()-make_interval(days=>greatest(1,least(365,coalesce((p->>'days')::int,7)))) group by x.category,x.source,x.status,x.dry_run,x.format_id,g.model_id) q),
 'budget',public.rpc_tv_ai_lab('expenses'),'events',(select jsonb_build_object('processed',count(*) filter(where status='done'),'dead',count(*) filter(where status='dead'),'pending',count(*) filter(where status='pending')) from public.tv_editorial_items));
 elsif p_action='notice_ack' then update public.tv_editorial_notices set status='acknowledged' where id=(p->>'id')::uuid;
 elsif p_action='audit' then return jsonb_build_object('audit',(select coalesce(jsonb_agg(q),'[]') from(select * from public.tv_editorial_audit order by id desc limit 200) q));
 else raise exception 'unknown_action';end if;
 insert into public.tv_editorial_audit(actor_id,action,plan_id,details) values(actor.id,p_action,case when p_action in ('review','edit','cancel','preview') then nullif(p->>'id','')::uuid end,jsonb_build_object('version',p->'version'));
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.rpc_tv_editorial(text,jsonb) from public,anon;grant execute on function public.rpc_tv_editorial(text,jsonb) to authenticated;

create function public.rpc_tv_editorial_worker(p_action text,p jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare c public.tv_editorial_settings;r public.tv_editorial_plans;q jsonb;actor uuid;st text;
begin
 perform private.tv_editorial_lock();select * into c from public.tv_editorial_settings where id;actor:=c.automation_actor;
 if p_action='tick' then
 update public.tv_editorial_health set last_tick=now(),run_count=run_count+1 where id;
 -- Reconcile known local status before planning; never redispatch an unknown AI job.
 for r in select * from public.tv_editorial_plans where status in ('queued','generating','validating') loop perform private.tv_editorial_ingest(r.id);end loop;
 update public.tv_editorial_plans set status='needs_review',reason='Неизвестно, состоялся ли показ; автоматический повтор запрещён' where status='scheduled' and broadcast_until<now();
 if c.mode='disabled' or (not c.automatic_generation and c.mode<>'manual') then return jsonb_build_object('skipped','automation_off');end if;
 if actor is null then return jsonb_build_object('skipped','no_actor');end if;
 if c.mode in ('semi','auto') and c.owner_approved_by is null then return jsonb_build_object('skipped','owner_approval_missing');end if;
 q:=private.tv_editorial_plan(actor,jsonb_build_object('automatic',true,'request_key',gen_random_uuid()));
 if q->'plan'->>'id' is null then return q;end if;
 r:=jsonb_populate_record(null::public.tv_editorial_plans,q->'plan');
 if c.mode='manual' then return q;end if;
 begin
 q:=private.tv_editorial_prepare(r.id,actor,'{}');perform private.tv_ai_start_for(actor,jsonb_build_object('id',q->>'id','approved_max',q->'max_cost'));
 update public.tv_editorial_plans set status='queued' where id=r.id;
 return q||jsonb_build_object('plan_id',r.id,'status','running');
 exception when others then
 st:=case when sqlerrm like '%budget%' then 'budget' when sqlerrm like '%model%' then 'model' else 'preparation' end;
 update public.tv_editorial_plans set status='failed',reason=st,completed_at=now() where id=r.id;
 update public.tv_editorial_health set last_error=st where id;perform private.tv_editorial_notice(st,'Редакция не смогла подготовить выпуск: '||st);
 if c.fallback_enabled then return private.tv_editorial_fallback(actor,jsonb_build_object('dry_run',r.dry_run));end if;
 return jsonb_build_object('error',st);
 end;
 elsif p_action='ingest' then return private.tv_editorial_ingest((p->>'id')::uuid);
 elsif p_action='fallback_model' then
 select * into r from public.tv_editorial_plans where id=(p->>'id')::uuid;
 q:=private.tv_editorial_retry(r.id,r.created_by,'{}',true);perform private.tv_ai_start_for(r.created_by,jsonb_build_object('id',q->>'id','approved_max',q->'max_cost'));
 update public.tv_editorial_plans set status='queued' where id=r.id;return q||jsonb_build_object('plan_id',r.id,'status','running');
 elsif p_action='ready_work' then
 return jsonb_build_object('plans',(select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'experiment_id',x.experiment_id)),'[]') from public.tv_editorial_plans x where status in ('queued','generating') and not exists(select 1 from public.tv_ai_generation_jobs j where j.id=x.generation_id and j.status='unknown')));
 else raise exception 'unknown_action';end if;
end $$;
revoke all on function public.rpc_tv_editorial_worker(text,jsonb) from public,anon,authenticated;grant execute on function public.rpc_tv_editorial_worker(text,jsonb) to service_role;
revoke all on function private.tv_editorial_retry(uuid,uuid,jsonb,boolean) from public,anon,authenticated;
