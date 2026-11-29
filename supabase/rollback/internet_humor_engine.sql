-- Stage 15 rollback after deploying the prior tv-editorial and shared runner.
-- Preserves ideas, provenance, review/history and additive columns. Never CASCADE.
begin;
select private.tv_editorial_lock();
update public.tv_editorial_settings set humor_collection_enabled=false,external_idea_share=0 where id;
update public.tv_humor_sources set enabled=false,lease_token=null,lease_until=null;
update public.tv_editorial_plans set expires_at=least(expires_at,now()),reason='humor_rollback' where data->>'humor_version'='2' and status not in ('aired','cancelled','expired');
update public.tv_universe_nodes set status='archived' where tags @>array['humor-2'];
drop function public.tv_editorial_schedule_tick();
alter function private.tv_editorial_schedule_tick_v1() rename to tv_editorial_schedule_tick;
alter function private.tv_editorial_schedule_tick() set schema public;
drop function private.tv_editorial_ingest(uuid);
alter function private.tv_editorial_ingest_v1(uuid) rename to tv_editorial_ingest;
drop function public.rpc_tv_editorial_dispatch_guard(jsonb);
alter function public.rpc_tv_editorial_dispatch_guard_v1(jsonb) rename to rpc_tv_editorial_dispatch_guard;
drop function private.tv_editorial_retry(uuid,uuid,jsonb,boolean);
alter function private.tv_editorial_retry_v1(uuid,uuid,jsonb,boolean) rename to tv_editorial_retry;
drop function private.tv_editorial_prepare(uuid,uuid,jsonb);
alter function private.tv_editorial_prepare_v1(uuid,uuid,jsonb) rename to tv_editorial_prepare;
drop function private.tv_editorial_plan(uuid,jsonb);
alter function private.tv_editorial_plan_v1(uuid,jsonb) rename to tv_editorial_plan;
drop function public.rpc_tv_humor(text,jsonb),public.rpc_tv_humor_worker(text,jsonb);
drop function private.tv_humor_enrich_quote(public.tv_editorial_plans,jsonb),private.tv_humor_plan_allowed(public.tv_editorial_plans),private.tv_humor_quality(jsonb,text),private.tv_humor_eligible(public.tv_humor_ideas),private.tv_humor_url(text),private.tv_humor_safe_text(text);
commit;
