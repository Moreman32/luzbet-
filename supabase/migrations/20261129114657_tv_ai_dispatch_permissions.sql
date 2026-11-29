create or replace function public.rpc_tv_ai_worker(p_action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_variable
declare j public.tv_ai_generation_jobs;uid uuid;checks jsonb;cost numeric;
begin
 perform pg_advisory_xact_lock(2911202610::bigint);
 if p_action='claim' then
 if (select count(*) from public.tv_ai_generation_jobs where status='running' and lease_until>now())>=2 then return null;end if;
 select * into j from public.tv_ai_generation_jobs where experiment_id=(p->>'experiment_id')::uuid and status='queued' order by ordinal for update skip locked limit 1;
 if j.id is null then return null;end if;
 -- Recheck revocation immediately before dispatch, not only during quote creation.
 if not exists(select 1 from public.tv_ai_models where id=j.model_id and active)
 or (j.snapshot->'context'->>'audience'='office' and not (select external_corporate_allowed from public.tv_ai_settings where id))
 or exists(select 1 from unnest(private.tv_universe_detect_mentions(j.snapshot::text)) e(employee_id)
 where not exists(select 1 from public.tv_ai_employee_consent c join public.tv_universe_employees ue on ue.node_id=c.employee_id join public.tv_universe_nodes n on n.id=c.employee_id where c.employee_id=e.employee_id and c.external_allowed and ue.corporate_allowed and ue.mentions_enabled and n.status='active' and n.approval='approved')) then
 update public.tv_ai_generation_jobs set status='failed',reserved=0,cost_status='not_billed',error='Разрешение отозвано или модель выключена до отправки',completed_at=now() where id=j.id;
 return null;
 end if;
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
