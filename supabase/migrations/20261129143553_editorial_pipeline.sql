create function private.tv_editorial_lock() returns void language plpgsql set search_path='' as $$begin perform pg_advisory_xact_lock(2911202610::bigint);perform pg_advisory_xact_lock(2911202611::bigint);end $$;
create function private.tv_editorial_window(c public.tv_editorial_settings,t timestamptz) returns boolean language sql stable set search_path='' as $$select c.outside_hours or (extract(isodow from t at time zone 'Asia/Nicosia')::int=any(c.weekdays) and (t at time zone 'Asia/Nicosia')::time>=c.starts and (t at time zone 'Asia/Nicosia')::time<c.ends)$$;
create function private.tv_editorial_notice(k text,msg text) returns void language sql security definer set search_path='' as $$insert into public.tv_editorial_notices(kind,summary) values(k,left(msg,300)) on conflict(kind,bucket_at) do update set count=public.tv_editorial_notices.count+1$$;

create function private.tv_editorial_plan(actor uuid,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare c public.tv_editorial_settings;t public.tv_universe_nodes;f public.tv_universe_nodes;arc public.tv_universe_nodes;ev public.tv_editorial_items;r public.tv_editorial_plans;dry boolean;automatic boolean;cat text;count_today int;actor_ok boolean;eid uuid;
begin
 perform private.tv_editorial_lock();select * into c from public.tv_editorial_settings where id;
 dry:=c.mode='mock' or coalesce((p->>'force_mock')::boolean,false);automatic:=coalesce((p->>'automatic')::boolean,false);
 select exists(select 1 from public.profiles where id=actor and status='active' and role in ('admin','owner')) into actor_ok;if not actor_ok then raise exception 'forbidden';end if;
 if c.mode='disabled' and not dry then return jsonb_build_object('skipped','disabled');end if;
 if automatic and not private.tv_editorial_window(c,now()) then return jsonb_build_object('skipped','outside_schedule');end if;
 if not automatic and not c.manual_outside_hours and not private.tv_editorial_window(c,now()) then raise exception 'outside_schedule';end if;
 if exists(select 1 from public.tv_editorial_plans where request_key=(p->>'request_key')::uuid) then return (select jsonb_build_object('plan',to_jsonb(x),'replayed',true) from public.tv_editorial_plans x where request_key=(p->>'request_key')::uuid);end if;
 update public.tv_editorial_plans set status='expired',reason='Истёк срок актуальности' where status in ('proposed','planned','ready','needs_review') and expires_at<now();
 select count(*) into count_today from public.tv_editorial_plans where dry_run=dry and (created_at at time zone 'Asia/Nicosia')::date=(now() at time zone 'Asia/Nicosia')::date and status not in ('cancelled','expired');
 if count_today>=c.max_daily then return jsonb_build_object('skipped','daily_count');end if;
 if automatic and ((select count(*) from public.tv_editorial_plans where dry_run=dry and status in ('proposed','planned','queued','generating','validating','needs_review','ready'))>=c.reserve_size or count_today>=c.target_daily) then return jsonb_build_object('skipped','stock_sufficient');end if;
 if automatic and exists(select 1 from public.tv_editorial_plans where dry_run=dry and created_at>now()-make_interval(mins=>c.min_interval_minutes)) then return jsonb_build_object('skipped','minimum_interval');end if;
 -- Events are selected from the existing aggregate queue. Dry run sees synthetic QA events only.
 if c.event_enabled and nullif(p->>'topic_id','') is null and nullif(p->>'arc_id','') is null then
 select * into ev from public.tv_editorial_items i where i.status='pending' and i.attempts<3 and i.available_at<=now() and i.priority>=40 and i.occurred_at>now()-make_interval(hours=>c.max_age_hours)
 and (not dry or not exists(select 1 from public.tv_events e where e.id=any(i.event_ids) and e.event_key not like 'editorial-test:%'))
 and not exists(select 1 from public.tv_editorial_plans x where x.editorial_item_id=i.id and x.dry_run=dry and x.status not in ('rejected','cancelled','expired'))
 order by i.priority desc,i.occurred_at limit 1 for update skip locked;
 end if;
 if nullif(p->>'arc_id','') is not null then
 select * into arc from public.tv_universe_nodes where id=(p->>'arc_id')::uuid and kind='arc' and approval='approved' and status='active' and coalesce(data->>'state','open')='open' and visibility='public_fiction';
 if not found then raise exception 'arc_unavailable';end if;
 elsif nullif(p->>'topic_id','') is not null then
 select * into t from public.tv_universe_nodes where id=(p->>'topic_id')::uuid and data->>'editorial_kind'='topic' and status='active' and approval='approved';if not found then raise exception 'topic_unavailable';end if;
 else
 -- Sibling-normalized weights multiply along the hierarchy; existing Universe root weights are authoritative.
 with recursive tree as (
 select n.id,n.data->>'category' cat,(n.data->>'weight')::numeric/nullif(sum((n.data->>'weight')::numeric) over(partition by n.data->>'category'),0) w,1 depth,array[n.id] path
 from public.tv_universe_nodes n where n.status='active' and n.approval='approved' and n.data->>'editorial_kind' in ('topic','topic_group') and nullif(n.data->>'parent_id','') is null
 union all
 select n.id,tr.cat,tr.w*(n.data->>'weight')::numeric/nullif((select sum((s.data->>'weight')::numeric) from public.tv_universe_nodes s where s.data->>'parent_id'=tr.id::text and s.status='active' and s.approval='approved'),0),tr.depth+1,tr.path||n.id
 from tree tr join public.tv_universe_nodes n on n.data->>'parent_id'=tr.id::text and n.status='active' and n.approval='approved' where tr.depth<6 and not n.id=any(tr.path)
 ) select n.* into t from tree tr join public.tv_universe_nodes n on n.id=tr.id join public.tv_universe_content_weights w on w.category=tr.cat
 where n.data->>'editorial_kind'='topic' and tr.w>0 and w.weight>0 and (tr.cat<>'personal' or c.personal_enabled)
 and not exists(select 1 from public.tv_editorial_plans z where z.topic_id=n.id and z.dry_run=dry and z.status not in ('cancelled','rejected','expired','failed') and z.created_at>now()-make_interval(mins=>coalesce((n.data->>'cooldown_minutes')::int,1440)))
 order by -ln(greatest(random(),.000001))/(tr.w*w.weight/(1+(select count(*) from public.tv_editorial_plans z where z.category=tr.cat and z.dry_run=dry and z.created_at>now()-interval '7 days' and z.status not in ('cancelled','rejected','expired','failed')))) limit 1;
 end if;
 if ev.id is null and t.id is null and arc.id is null then return jsonb_build_object('skipped','no_eligible_topic');end if;
 cat:=case when ev.id is not null then 'luzbet' when arc.id is not null then 'lore' else coalesce(t.data->>'category','absurd') end;
 if cat='personal' and not c.personal_enabled then raise exception 'personal_disabled';end if;
 if nullif(p->>'format_id','') is not null then select * into f from public.tv_universe_nodes where id=(p->>'format_id')::uuid and kind='format' and status='active' and approval='approved';
 else
 select * into f from public.tv_universe_nodes n where n.kind='format' and n.status='active' and n.approval='approved' and n.visibility='public_fiction'
 and (jsonb_array_length(coalesce(t.data->'formats','[]'))=0 or n.id::text in(select jsonb_array_elements_text(t.data->'formats')))
 order by (select count(*) from public.tv_editorial_plans z where z.format_id=n.id and z.created_at>now()-make_interval(mins=>c.format_gap_minutes)),random() limit 1;
 end if;
 if f.id is null then raise exception 'format_required';end if;
 if cat='personal' then
 select n.id into eid from public.tv_universe_nodes n join public.tv_universe_employees e on e.node_id=n.id join public.tv_ai_employee_consent ac on ac.employee_id=n.id and ac.external_allowed where n.status='active' and n.approval='approved' and e.corporate_allowed and e.mentions_enabled
 and (select count(*) from public.tv_universe_mention_history h where h.employee_id=n.id and h.used_at>now()-interval '7 days')<(select mention_limit from public.tv_universe_settings where id) limit 1;
 if eid is null then return jsonb_build_object('skipped','no_personal_consent');end if;
 end if;
 if ev.id is not null then update public.tv_editorial_items set status='processing',attempts=attempts+1,lease_token=gen_random_uuid(),lease_until=now()+interval '3 minutes' where id=ev.id returning * into ev;end if;
 insert into public.tv_editorial_plans(request_key,created_by,topic_id,category,format_id,source,editorial_item_id,arc_id,arc_version,source_version,title,instructions,priority,audience,dry_run,automatic,data,expires_at)
 values(coalesce(nullif(p->>'request_key','')::uuid,gen_random_uuid()),actor,t.id,cat,f.id,case when ev.id is not null then 'event' when arc.id is not null then 'arc' else 'topic' end,ev.id,arc.id,arc.version,t.version,
 left(coalesce(arc.name,t.name,'Анонимная хроника события '||ev.id),180),left(coalesce(t.body,'')||E'\n'||coalesce(t.data->>'instructions',''),3000),coalesce((p->>'priority')::int,ev.priority,30),case when cat='personal' then 'office' else 'public' end,dry,automatic,
 jsonb_build_object('event_token',ev.lease_token,'employee_ids',case when eid is not null then jsonb_build_array(eid) else '[]'::jsonb end,'mock_scenario',coalesce(p->>'mock_scenario','success'),'arc_state',to_jsonb(arc),'topic_version',to_jsonb(t)),now()+make_interval(hours=>c.max_age_hours)) returning * into r;
 insert into public.tv_editorial_audit(actor_id,action,plan_id) values(actor,'plan',r.id);
 update public.tv_editorial_health set last_plan=r.id where id;
 return jsonb_build_object('plan',to_jsonb(r));
end $$;

create function private.tv_editorial_prepare(plan_id uuid,actor uuid,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare c public.tv_editorial_settings;a public.tv_ai_settings;r public.tv_editorial_plans;m public.tv_ai_models;pid uuid;q jsonb;ctx jsonb;quote_req jsonb;route jsonb;eid uuid;fallback public.tv_universe_nodes;
begin
 perform private.tv_editorial_lock();select * into c from public.tv_editorial_settings where id;select * into a from public.tv_ai_settings where id;
 select * into r from public.tv_editorial_plans where id=plan_id for update;if r.id is null then raise exception 'not_found';end if;
 if r.experiment_id is not null then return jsonb_build_object('id',r.experiment_id,'max_cost',(select max_cost from public.tv_ai_experiments where id=r.experiment_id),'replayed',true);end if;
 if r.status not in ('proposed','planned') or r.expires_at<now() then raise exception 'plan_unavailable';end if;
 if c.mode='disabled' and not r.dry_run then raise exception 'disabled';end if;
 if r.automatic and not r.dry_run and (not c.automatic_generation or c.mode not in ('semi','auto') or c.owner_approved_by is null or c.owner_approved_at is null) then raise exception 'automation_not_approved';end if;
 if r.category='personal' and (not c.personal_enabled or not c.external_export or not a.external_corporate_allowed) then raise exception 'external_consent_required';end if;
 if r.source='event' and not r.dry_run and not c.external_export then raise exception 'external_export_disabled';end if;
 route:=coalesce(a.routing->r.format_id::text,a.routing->r.category,'{}');
 if r.dry_run then select * into m from public.tv_ai_models where provider='mock' and active order by priority limit 1;
 else select * into m from public.tv_ai_models where active and id=coalesce(nullif(p->>'model_id','')::uuid,nullif(route->>'primary','')::uuid,a.primary_model);end if;
 if m.id is null then raise exception 'model_unavailable';end if;
 select id into pid from public.tv_universe_nodes where kind='prompt' and status='active' and approval='approved' and visibility='public_fiction' and (data->>'format_id' is null or data->>'format_id'=r.format_id::text) order by (slug='ai-lab-editor-v1') desc,version desc limit 1;
 if pid is null then raise exception 'prompt_required';end if;
 quote_req:=jsonb_build_object('request_key',r.request_key,'mode','single','model_ids',jsonb_build_array(m.id),'prompt_ids',jsonb_build_array(pid),'format_id',r.format_id,'topic',left(r.title||'. '||r.instructions,2000),
 'context_mode',case when r.source='arc' or r.category='personal' then 'universe' else 'none' end,'corporate',r.category='personal','context',jsonb_build_object('category',r.category,'topic',coalesce(r.data->'arc_state'->>'name',r.title),'employee_ids',coalesce(r.data->'employee_ids','[]')),
 'humor',jsonb_build_object('absurd',6,'serious',9,'intellect',9,'jokes',2,'duration',60),'mock_scenario',r.data->>'mock_scenario');
 -- Complete budget reservation and quote creation remain the AI Lab implementations.
 q:=private.tv_ai_quote_for(actor,quote_req);
 if r.source='event' then
 ctx:=public.tv_editorial_context(r.editorial_item_id);
 update public.tv_ai_generation_jobs set snapshot=jsonb_set(snapshot,'{context,event_facts}',ctx->'facts') where experiment_id=(q->>'id')::uuid;
 end if;
 if r.source='arc' then update public.tv_ai_generation_jobs set snapshot=jsonb_set(snapshot,'{context,story_arcs}',jsonb_build_array(jsonb_build_object('id',r.arc_id,'name',r.data->'arc_state'->>'name','state',r.data->'arc_state'->>'body','data',r.data->'arc_state'->'data'))) where experiment_id=(q->>'id')::uuid;end if;
 update public.tv_editorial_plans set experiment_id=(q->>'id')::uuid,generation_id=(select id from public.tv_ai_generation_jobs where experiment_id=(q->>'id')::uuid order by ordinal limit 1),status='planned' where id=r.id;
 return q;
end $$;

create function public.rpc_tv_editorial_dispatch_guard(p jsonb) returns boolean language plpgsql security definer set search_path='' as $$
declare r public.tv_editorial_plans;c public.tv_editorial_settings;j public.tv_ai_generation_jobs;
begin
 perform private.tv_editorial_lock();select * into j from public.tv_ai_generation_jobs where id=(p->>'id')::uuid;
 select * into r from public.tv_editorial_plans where generation_id=j.id;
 if r.id is null then return true;end if;
 select * into c from public.tv_editorial_settings where id;
 if r.expires_at<now() or r.status in ('cancelled','rejected','expired','failed') then return false;end if;
 if r.dry_run then return j.snapshot->'model'->>'provider'='mock' and j.max_cost=0;end if;
 if c.mode='disabled' then return false;end if;
 if r.automatic and (not c.automatic_generation or c.mode not in ('semi','auto') or c.owner_approved_by is null or not exists(select 1 from public.profiles where id=c.owner_approved_by and role='owner' and status='active')) then return false;end if;
 if r.category='personal' and (not c.personal_enabled or not c.external_export) then return false;end if;
 if r.source='event' and (not c.event_enabled or not c.external_export) then return false;end if;
 if r.source='event' and not exists(select 1 from public.tv_editorial_items where id=r.editorial_item_id and occurred_at>now()-make_interval(hours=>c.max_age_hours)) then return false;end if;
 return true;
end $$;
revoke all on function public.rpc_tv_editorial_dispatch_guard(jsonb) from public,anon,authenticated;grant execute on function public.rpc_tv_editorial_dispatch_guard(jsonb) to service_role;

create function private.tv_editorial_ingest(plan_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare r public.tv_editorial_plans;j public.tv_ai_generation_jobs;c public.tv_editorial_settings;ck jsonb;conflicts jsonb;valid boolean;newstatus text;
begin
 perform private.tv_editorial_lock();select * into r from public.tv_editorial_plans where id=plan_id for update;select * into c from public.tv_editorial_settings where id;
 if r.generation_id is null then return jsonb_build_object('status',r.status);end if;
 if r.status in ('ready','aired','rejected','expired','cancelled','needs_review','failed','scheduled') then return jsonb_build_object('status',r.status);end if;
 select * into j from public.tv_ai_generation_jobs where id=r.generation_id;
 if j.status='running' and j.lease_until<now() then update public.tv_ai_generation_jobs set status='unknown',error='expired_lease_reserve_retained',completed_at=now() where id=j.id returning * into j;end if;
 if j.status in ('quoted','queued','running') then update public.tv_editorial_plans set status=case when j.status='quoted' then 'planned' when j.status='queued' then 'queued' else 'generating' end where id=r.id;return jsonb_build_object('status',j.status);end if;
 if j.status<>'succeeded' then
 update public.tv_editorial_plans set status='failed',reason=left(coalesce(j.error,j.status),500),completed_at=now() where id=r.id;
 if j.status='unknown' then perform private.tv_editorial_notice('unknown_billing','Неизвестный исход AI-вызова. Резерв сохранён.');else perform private.tv_editorial_notice('provider_error','Ошибка AI-провайдера. Требуется проверка редакции.');end if;
 if r.editorial_item_id is not null then perform public.tv_finish_editorial(r.editorial_item_id,(r.data->>'event_token')::uuid,false,'generation_failed');end if;
 return jsonb_build_object('status','failed','allow_fallback',j.status in ('failed','invalid'));
 end if;
 update public.tv_editorial_plans set status='validating' where id=r.id;
 ck:=private.tv_universe_check(jsonb_build_object('jokes',jsonb_build_array(j.script->>'body'),'employee_ids',to_jsonb(private.tv_universe_detect_mentions(j.script::text))));
 select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'reason','text_or_ending_similarity')),'[]') into conflicts from public.tv_editorial_plans x join public.tv_ai_generation_jobs other on other.id=x.generation_id where x.id<>r.id and x.dry_run=r.dry_run and x.status in ('ready','scheduled','aired','needs_review','generating') and x.created_at>now()-make_interval(days=>c.idea_days)
 and (private.tv_universe_similarity(other.script->>'body',j.script->>'body')>=.7 or private.tv_universe_similarity(right(other.script->>'body',120),right(j.script->>'body',120))>=.7);
 valid:=coalesce(private.tv_ai_valid_script(j.script,j.snapshot),false) and ck->>'allowed'='true' and jsonb_array_length(conflicts)=0;
 if r.editorial_item_id is not null and not exists(select 1 from public.tv_editorial_items where id=r.editorial_item_id and occurred_at>now()-make_interval(hours=>c.max_age_hours)) then valid:=false;ck:=ck||'{"stale_event":true}';end if;
 if r.arc_id is not null and not exists(select 1 from public.tv_universe_nodes where id=r.arc_id and version=r.arc_version and status='active' and data->>'state'='open') then ck:=ck||'{"arc_changed":true}';end if;
 newstatus:=case when not valid then 'rejected' when c.review_all or c.mode<>'auto' or r.audience='office' or ck->>'arc_changed'='true' then 'needs_review' else 'ready' end;
 update public.tv_editorial_plans set status=newstatus,checks=ck||jsonb_build_object('valid',valid,'prepared_conflicts',conflicts,'semantic_review_required',true),completed_at=now(),reason=case when not valid then 'Структура, редакционные ограничения или повтор подготовленного материала' else '' end where id=r.id;
 if r.editorial_item_id is not null then perform public.tv_finish_editorial(r.editorial_item_id,(r.data->>'event_token')::uuid,valid,case when valid then null else 'editorial_validation' end);end if;
 if newstatus='needs_review' then perform private.tv_editorial_notice('needs_review','Есть материалы, ожидающие редакторской проверки.');end if;
 update public.tv_editorial_health set last_success=now(),last_error=null where id;
 return jsonb_build_object('status',newstatus);
end $$;

-- Private reserve library also enters existing AI generation history (source=manual, cost=0).
create function private.tv_editorial_fallback(actor uuid,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare c public.tv_editorial_settings;n public.tv_universe_nodes;f public.tv_universe_nodes;m public.tv_ai_models;pr uuid;r public.tv_editorial_plans;q jsonb;snap jsonb;dry boolean;
begin
 perform private.tv_editorial_lock();select * into c from public.tv_editorial_settings where id;dry:=coalesce((p->>'dry_run')::boolean,true);
 if not c.fallback_enabled then return jsonb_build_object('skipped','fallback_disabled');end if;
 select * into n from public.tv_universe_nodes x where x.kind='lore' and x.data->>'editorial_kind'='fallback' and x.status='active' and x.approval='approved' and x.visibility='public_fiction'
 and (nullif(p->>'fallback_id','') is null or x.id=(p->>'fallback_id')::uuid)
 and not exists(select 1 from public.tv_editorial_plans z where z.topic_id=x.id and z.dry_run=dry and z.status not in ('cancelled','rejected','expired','failed') and z.created_at>now()-make_interval(mins=>coalesce((x.data->>'cooldown_minutes')::int,43200)))
 order by random() limit 1;
 if n.id is null then return jsonb_build_object('skipped','no_fallback_dashboard_preferred');end if;
 select * into f from public.tv_universe_nodes where id=(n.data->>'format_id')::uuid and kind='format' and status='active' and approval='approved';
 select * into m from public.tv_ai_models where provider='mock' and active limit 1;select id into pr from public.tv_universe_nodes where slug='ai-lab-editor-v1';
 if f.id is null or m.id is null or pr is null then raise exception 'fallback_configuration';end if;
 q:=private.tv_ai_quote_for(actor,jsonb_build_object('request_key',coalesce(nullif(p->>'request_key','')::uuid,gen_random_uuid()),'mode','single','model_ids',jsonb_build_array(m.id),'prompt_ids',jsonb_build_array(pr),'format_id',f.id,'topic',n.name,'context_mode','none'));
 select snapshot into snap from public.tv_ai_generation_jobs where experiment_id=(q->>'id')::uuid limit 1;
 if not private.tv_ai_valid_script(n.data->'script',snap) or cardinality(private.tv_universe_detect_mentions((n.data->'script')::text))>0 then raise exception 'invalid_script';end if;
 update public.tv_ai_generation_jobs set status='succeeded',script=n.data->'script',checks='{"valid":true,"source":"fallback"}',cost_status='manual',completed_at=now(),snapshot=snapshot||jsonb_build_object('editorial_source','fallback','source_node',n.id) where experiment_id=(q->>'id')::uuid;
 update public.tv_ai_experiments set status='complete' where id=(q->>'id')::uuid;
 insert into public.tv_editorial_plans(request_key,created_by,topic_id,category,format_id,source,title,dry_run,experiment_id,generation_id,source_version,status,expires_at)
 values((select request_key from public.tv_ai_experiments where id=(q->>'id')::uuid),actor,n.id,'absurd',f.id,'fallback',n.name,dry,(q->>'id')::uuid,(select id from public.tv_ai_generation_jobs where experiment_id=(q->>'id')::uuid limit 1),n.version,'validating',now()+make_interval(hours=>c.max_age_hours)) returning * into r;
 perform private.tv_editorial_ingest(r.id);return jsonb_build_object('plan_id',r.id,'generation_id',r.generation_id,'source','fallback');
end $$;

revoke all on function private.tv_editorial_lock(),private.tv_editorial_window(public.tv_editorial_settings,timestamptz),private.tv_editorial_notice(text,text),private.tv_editorial_plan(uuid,jsonb),private.tv_editorial_prepare(uuid,uuid,jsonb),private.tv_editorial_ingest(uuid),private.tv_editorial_fallback(uuid,jsonb) from public,anon,authenticated;
