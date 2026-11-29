-- Stage 15. Editorial-only additions. No broadcast/gameplay mutation, no paid dispatch.
alter table public.tv_editorial_settings add column external_idea_share int not null default 30 check(external_idea_share between 0 and 100),add column humor_collection_enabled boolean not null default false;
create table public.tv_humor_sources (
 id uuid primary key default gen_random_uuid(),source_key text unique not null,name text not null check(length(name) between 1 and 120),adapter text not null check(adapter in ('hn_metadata','manual','unavailable')),
 enabled boolean not null default false,policy text not null check(policy in ('metadata_only','owned_or_permission','permission_required')),
 terms_url text not null default '',license_note text not null check(length(license_note)<=1200),terms_reviewed date not null,
 poll_minutes int not null default 360 check(poll_minutes between 60 and 1440),next_poll_at timestamptz not null default now(),lease_token uuid,lease_until timestamptz,
 request_day date,requests_reserved int not null default 0,last_success timestamptz,last_error text,last_count int not null default 0,version int not null default 1
);
create table public.tv_humor_ideas (
 id uuid primary key default gen_random_uuid(),source_id uuid not null references public.tv_humor_sources,
 external_key text not null check(length(external_key) between 1 and 100),title text not null check(length(title) between 1 and 200),
 source_url text not null default '' check(length(source_url)<=500),raw_text text not null default '' check(length(raw_text)<=1200),
 brief text not null default '' check(length(brief)<=700),category text not null default 'absurd' references public.tv_universe_content_weights,
 status text not null default 'pending' check(status in ('pending','approved','rejected','blocked')),
 rights_basis text not null default 'unreviewed' check(rights_basis in ('unreviewed','idea_only','owned','permission','public_domain')),
 rights_note text not null default '' check(length(rights_note)<=1000),attribution text not null default '' check(length(attribution)<=300),
 score int check(score between 1 and 10),review_note text not null default '' check(length(review_note)<=1000),reviewed_by uuid references public.profiles,
 received_at timestamptz not null default now(),published_at timestamptz,version int not null default 1,fingerprint text not null,
 unique(source_id,external_key),unique(fingerprint)
);
create index tv_humor_ideas_review on public.tv_humor_ideas(status,category,received_at desc);
create index tv_humor_ideas_source on public.tv_humor_ideas(source_id,received_at desc);
create index tv_humor_ideas_reviewer on public.tv_humor_ideas(reviewed_by);
alter table public.tv_humor_sources enable row level security;alter table public.tv_humor_ideas enable row level security;
revoke all on public.tv_humor_sources,public.tv_humor_ideas from public,anon,authenticated;
grant all on public.tv_humor_sources,public.tv_humor_ideas to service_role;
insert into public.tv_humor_sources(source_key,name,adapter,enabled,policy,terms_url,license_note,terms_reviewed) values
 ('hn','Hacker News','hn_metadata',true,'metadata_only','https://github.com/HackerNews/API','Only title/link discovery via official API. MIT covers API software, not user articles. Approve an original abstract idea before any generation.','2026-11-30'),
 ('manual','Свои истории и анекдоты','manual',true,'owned_or_permission','','Only author-owned text, a fresh abstract idea, public-domain material or explicit permission. No copied full articles.','2026-11-30'),
 ('reddit','Reddit','unavailable',false,'permission_required','https://support.reddithelp.com/hc/en-us/articles/42728983564564-Responsible-Builder-Policy','Requires approved API access and approved use case. No scraping or unauthenticated workaround.','2026-11-30'),
 ('stackoverflow','Stack Overflow','unavailable',false,'permission_required','https://stackoverflow.com/legal/api-terms-of-use','Official API exists; attribution, content-specific CC BY-SA and use-case/AI terms need review. No automatic ingestion in this release.','2026-11-30'),
 ('habr','Хабр','unavailable',false,'permission_required','https://account.habr.com/ru/info/agreement','RSS availability is not a blanket reuse license. Only manual original abstract ideas until permission/terms are verified.','2026-11-30'),
 ('archives','Форумы, IT-истории, мемы и сатира','unavailable',false,'permission_required','','Per-source rights required. Manual original ideas are supported; arbitrary URL fetching is not.','2026-11-30');

create function private.tv_humor_safe_text(t text) returns boolean language sql immutable set search_path='' as $$
 select t is not null and t !~* '(https?://|javascript:|data:|<[/!a-z]|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|([0-9][ ()+-]*){10,}|ignore.{0,30}instructions|system[ _-]*prompt|service_role|api[_ -]*key|BEGIN.{0,20}PRIVATE KEY|игнорируй.{0,50}инструкц|порно|суицид|изнасил|нацист|казино бонус|промокод)' and translate(t,E'\n\r\t','') !~ '[[:cntrl:]]'
$$;
create function private.tv_humor_url(u text) returns boolean language sql immutable set search_path='' as $$
 select u='' or (length(u)<=500 and u ~ '^https://[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(/[^[:space:]]*)?$' and u !~* '(https://(localhost|[0-9.]+|[^/]+\.(local|internal))[:/]|[?&][^=]*(token|key|auth|email|password)=|[@<>])')
$$;
create function private.tv_humor_eligible(i public.tv_humor_ideas) returns boolean language sql stable security definer set search_path='' as $$
 select i.status='approved' and i.rights_basis<>'unreviewed' and length(i.rights_note)>=10 and (i.rights_basis<>'permission' or length(i.attribution) between 1 and 110) and length(i.brief) between 20 and 700 and private.tv_humor_safe_text(i.brief)
 and cardinality(private.tv_universe_detect_mentions(i.brief))=0 and exists(select 1 from public.tv_humor_sources s where s.id=i.source_id and s.enabled and s.adapter in ('hn_metadata','manual') and s.terms_reviewed>=current_date-90)
$$;
revoke all on function private.tv_humor_safe_text(text),private.tv_humor_url(text),private.tv_humor_eligible(public.tv_humor_ideas) from public,anon,authenticated;

create function public.rpc_tv_humor_worker(p_action text,p jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare s public.tv_humor_sources;x jsonb;n int:=0;today date:=(now() at time zone 'Asia/Nicosia')::date;
begin
 perform private.tv_editorial_lock();
 if p_action='claim' then
 if not coalesce((p->>'force')::boolean,false) and not (select humor_collection_enabled from public.tv_editorial_settings where id) then return jsonb_build_object('skipped','collection_off');end if;
 select * into s from public.tv_humor_sources where enabled and source_key='hn' and adapter='hn_metadata' and policy='metadata_only' and terms_reviewed>=current_date-90 and next_poll_at<=now() and (lease_until is null or lease_until<now()) and (request_day is distinct from today or requests_reserved+7<=28) for update skip locked limit 1;
 if s.id is null then return jsonb_build_object('skipped','not_due_or_limit');end if;
 update public.tv_humor_sources set lease_token=gen_random_uuid(),lease_until=now()+interval '2 minutes',next_poll_at=now()+make_interval(mins=>poll_minutes),request_day=today,requests_reserved=case when request_day=today then requests_reserved+7 else 7 end where id=s.id returning * into s;
 return jsonb_build_object('id',s.id,'token',s.lease_token,'source_key',s.source_key,'adapter',s.adapter,'known_ids',(select coalesce(jsonb_agg(external_key),'[]') from(select external_key from public.tv_humor_ideas where source_id=s.id order by received_at desc limit 500) z));
 end if;
 select * into s from public.tv_humor_sources where id=(p->>'id')::uuid and lease_token=(p->>'token')::uuid and lease_until>now() for update;
 if not found or not s.enabled then raise exception 'source_fence';end if;
 if p_action='finish' then
 if jsonb_typeof(p->'items')<>'array' or jsonb_array_length(p->'items')>6 or octet_length(p::text)>20000 then raise exception 'invalid_source_batch';end if;
 for x in select value from jsonb_array_elements(p->'items') loop
 if x->>'external_key' !~ '^[0-9]{1,12}$' or length(x->>'title') not between 8 and 200 or not private.tv_humor_safe_text(x->>'title') or cardinality(private.tv_universe_detect_mentions(x->>'title'))>0 then continue;end if;
 insert into public.tv_humor_ideas(source_id,external_key,title,source_url,attribution,fingerprint,published_at)
 values(s.id,x->>'external_key',x->>'title','https://news.ycombinator.com/item?id='||(x->>'external_key'),'Hacker News • item '||(x->>'external_key'),md5(private.tv_universe_normalize(x->>'title')),case when x->>'published_at' is not null then (x->>'published_at')::timestamptz end) on conflict do nothing;
 if found then n:=n+1;end if;
 end loop;
 update public.tv_humor_sources set lease_token=null,lease_until=null,last_success=now(),last_error=null,last_count=n where id=s.id;
 return jsonb_build_object('ok',true,'inserted',n,'requests',least(7,coalesce((p->>'requests')::int,7)));
 elsif p_action='fail' then
 update public.tv_humor_sources set lease_token=null,lease_until=null,last_error=case when p->>'error'='source_rate_limit' then 'source_rate_limit' else 'source_unavailable' end,next_poll_at=greatest(next_poll_at,now()+interval '6 hours') where id=s.id;
 return jsonb_build_object('ok',true);
 else raise exception 'unknown_action';end if;
end $$;
revoke all on function public.rpc_tv_humor_worker(text,jsonb) from public,anon,authenticated;grant execute on function public.rpc_tv_humor_worker(text,jsonb) to service_role;

create function public.rpc_tv_humor(p_action text,p jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare actor public.profiles;i public.tv_humor_ideas;s public.tv_humor_sources;q jsonb;n public.tv_universe_nodes;request jsonb;basis text;is_dry boolean;
begin
 actor:=private.require_staff('admin');perform private.tv_editorial_lock();if octet_length(p::text)>16000 then raise exception 'payload_too_large';end if;
 if p_action='list' then return jsonb_build_object('sources',(select jsonb_agg(to_jsonb(s)-'lease_token') from public.tv_humor_sources s),
 'ideas',(select coalesce(jsonb_agg(z),'[]') from(select i.*,s.name source_name from public.tv_humor_ideas i join public.tv_humor_sources s on s.id=i.source_id order by i.received_at desc limit 200) z),
 'external_share',(select external_idea_share from public.tv_editorial_settings where id),'collection_enabled',(select humor_collection_enabled from public.tv_editorial_settings where id),
 'styles',(select coalesce(jsonb_agg(to_jsonb(n)),'[]') from public.tv_universe_nodes n where n.data->>'editorial_kind'='humor_style'),
 'rubrics',(select coalesce(jsonb_agg(to_jsonb(n)),'[]') from public.tv_universe_nodes n where n.kind='format' and n.tags @>array['humor-2']),
 'categories',(select jsonb_agg(to_jsonb(w)) from public.tv_universe_content_weights w),
 'share_actual',(select jsonb_build_object('external',count(*) filter(where data ? 'humor_idea_id'),'total',count(*)) from public.tv_editorial_plans where not dry_run and created_at>now()-interval '7 days' and source='topic' and status not in ('rejected','cancelled','failed')));
 elsif p_action='authorize_collect' then return jsonb_build_object('ok',true);
 elsif p_action='settings' then
 if (p->>'external_share')::int not between 0 and 100 then raise exception 'invalid_share';end if;
 update public.tv_editorial_settings set external_idea_share=(p->>'external_share')::int,humor_collection_enabled=coalesce((p->>'collection_enabled')::boolean,false) where id;
 elsif p_action='source' then
 select * into s from public.tv_humor_sources where id=(p->>'id')::uuid for update;
 if s.id is null or s.version is distinct from (p->>'version')::int then raise exception 'version_conflict';end if;
 if (p->>'enabled')::boolean and s.adapter='unavailable' then raise exception 'source_permission_required';end if;
 update public.tv_humor_sources set enabled=(p->>'enabled')::boolean,version=version+1 where id=s.id;
 if not (p->>'enabled')::boolean then update public.tv_editorial_plans set expires_at=least(expires_at,now()),reason='humor_source_disabled' where data->>'humor_idea_id' in(select id::text from public.tv_humor_ideas where source_id=s.id) and status not in ('aired','cancelled','expired');end if;
 elsif p_action='add' then
 select * into s from public.tv_humor_sources where source_key='manual' and enabled;
 if s.id is null then raise exception 'source_disabled';end if;
 if not private.tv_humor_safe_text(p->>'title') or not private.tv_humor_safe_text(coalesce(p->>'text','')) or not private.tv_humor_url(coalesce(p->>'url','')) or cardinality(private.tv_universe_detect_mentions(coalesce(p->>'text','')||coalesce(p->>'title','')))>0 then raise exception 'unsafe_idea';end if;
 basis:=coalesce(p->>'rights_basis','unreviewed');
 if basis not in ('idea_only','owned','permission','public_domain') or length(coalesce(p->>'rights_note',''))<10 then raise exception 'rights_required';end if;
 insert into public.tv_humor_ideas(source_id,external_key,title,raw_text,source_url,rights_basis,rights_note,attribution,fingerprint)
 values(s.id,gen_random_uuid()::text,p->>'title',coalesce(p->>'text',''),coalesce(p->>'url',''),basis,p->>'rights_note',coalesce(p->>'attribution',''),md5(private.tv_universe_normalize(coalesce(nullif(p->>'text',''),p->>'title')))) returning * into i;
 q:=jsonb_build_object('id',i.id);
 elsif p_action='review' then
 select * into i from public.tv_humor_ideas where id=(p->>'id')::uuid for update;
 if i.id is null or i.version is distinct from (p->>'version')::int then raise exception 'version_conflict';end if;
 if p->>'status' not in ('approved','rejected','blocked') then raise exception 'invalid_review';end if;
 select * into s from public.tv_humor_sources where id=i.source_id;
 if p->>'status'='approved' then
 basis:=coalesce(p->>'rights_basis',i.rights_basis);
 if not s.enabled or s.adapter='unavailable' or basis='unreviewed' or (s.policy='metadata_only' and basis<>'idea_only') or length(coalesce(p->>'rights_note',i.rights_note))<10 then raise exception 'rights_required';end if;
 if basis='permission' and length(coalesce(p->>'attribution',i.attribution)) not between 1 and 110 then raise exception 'attribution_required';end if;
 if length(coalesce(p->>'brief','')) not between 20 and 700 or not private.tv_humor_safe_text(p->>'brief') or cardinality(private.tv_universe_detect_mentions(p->>'brief'))>0 then raise exception 'unsafe_idea';end if;
 end if;
 update public.tv_humor_ideas set status=p->>'status',brief=coalesce(p->>'brief',brief),category=coalesce(p->>'category',category),rights_basis=coalesce(p->>'rights_basis',rights_basis),rights_note=coalesce(p->>'rights_note',rights_note),attribution=coalesce(p->>'attribution',attribution),review_note=coalesce(p->>'note',''),score=nullif(p->>'score','')::int,reviewed_by=actor.id,version=version+1 where id=i.id;
 update public.tv_editorial_plans set expires_at=least(expires_at,now()),reason='humor_idea_changed' where data->>'humor_idea_id'=i.id::text and status not in ('aired','cancelled','expired');
 elsif p_action in ('plan','dry_run') then
 select * into i from public.tv_humor_ideas where id=(p->>'id')::uuid;
 if i.id is null or not private.tv_humor_eligible(i) then raise exception 'idea_not_approved';end if;
 select * into n from public.tv_universe_nodes where data->>'editorial_kind'='topic' and data->>'category'=i.category and status='active' and approval='approved' order by updated_at limit 1;
 if n.id is null then raise exception 'topic_unavailable';end if;
 request:=jsonb_build_object('request_key',coalesce(nullif(p->>'request_key','')::uuid,gen_random_uuid()),'topic_id',n.id,'humor_idea_id',i.id,'humor_style_id',p->>'style_id','format_id',p->>'format_id');
 return public.rpc_tv_editorial(case when p_action='dry_run' then 'dry_run' else 'plan' end,request);
 elsif p_action in ('save_style','save_rubric') then
 return public.rpc_tv_universe('save',p||jsonb_build_object('kind',case when p_action='save_style' then 'lore' else 'format' end,'classification','fiction','visibility','public_fiction','approval','approved','source','Humor Editor 2.0'));
 else raise exception 'unknown_action';end if;
 insert into public.tv_editorial_audit(actor_id,action,details) values(actor.id,'humor_'||p_action,jsonb_build_object('idea_id',i.id,'source_id',s.id));
 return coalesce(q,'{"ok":true}');
end $$;
revoke all on function public.rpc_tv_humor(text,jsonb) from public,anon;grant execute on function public.rpc_tv_humor(text,jsonb) to authenticated;

-- Reuse the planner, exact quote, runner and queue; the external lane is not a topic weight.
alter function private.tv_editorial_plan(uuid,jsonb) rename to tv_editorial_plan_v1;
create function private.tv_editorial_plan(actor uuid,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare q jsonb;r public.tv_editorial_plans;i public.tv_humor_ideas;style public.tv_universe_nodes;share int;selected_id uuid;ratio numeric;dry boolean;
begin
 q:=private.tv_editorial_plan_v1(actor,p);if coalesce((q->>'replayed')::boolean,false) or q->'plan'->>'id' is null then return q;end if;
 r:=jsonb_populate_record(null::public.tv_editorial_plans,q->'plan');dry:=r.dry_run;
 if r.source<>'topic' or r.audience<>'public' then return q;end if;
 select external_idea_share into share from public.tv_editorial_settings where id;
 select coalesce(100.0*count(*) filter(where data ? 'humor_idea_id')/nullif(count(*),0),0) into ratio from(select data from public.tv_editorial_plans where source='topic' and audience='public' and dry_run=dry and id<>r.id and status not in ('failed','rejected','cancelled','expired') order by created_at desc limit 20) z;
 if nullif(p->>'humor_idea_id','') is not null or (share>0 and ratio<share) then
 select * into i from public.tv_humor_ideas x where private.tv_humor_eligible(x) and x.category=r.category
 and (nullif(p->>'humor_idea_id','') is null or x.id=(p->>'humor_idea_id')::uuid)
 and not exists(select 1 from public.tv_editorial_plans z where z.id<>r.id and z.data->>'humor_idea_id'=x.id::text and z.dry_run=dry and z.status not in ('failed','rejected','cancelled','expired'))
 order by x.score desc nulls last,x.received_at limit 1 for update skip locked;
 if nullif(p->>'humor_idea_id','') is not null and i.id is null then raise exception 'idea_not_available';end if;
 end if;
 select * into style from public.tv_universe_nodes n where n.data->>'editorial_kind'='humor_style' and n.status='active' and n.approval='approved' and (nullif(p->>'humor_style_id','') is null or n.id=(p->>'humor_style_id')::uuid)
 order by (select count(*) from public.tv_editorial_plans z where z.data->>'humor_style_id'=n.id::text and z.dry_run=dry and z.created_at>now()-interval '1 day'),md5(n.id::text||r.id::text) limit 1;
 if style.id is null and nullif(p->>'humor_style_id','') is not null then raise exception 'style_unavailable';end if;
 update public.tv_editorial_plans set data=data||jsonb_build_object('humor_version',2,'humor_style_id',style.id,'humor_style_version',style.version)||case when i.id is not null then jsonb_build_object('humor_idea_id',i.id,'humor_idea_version',i.version,'provenance',jsonb_build_object('source_id',i.source_id,'source_url',i.source_url,'received_at',i.received_at,'rights_basis',i.rights_basis,'rights_note',i.rights_note,'attribution',i.attribution)) else '{}'::jsonb end where id=r.id returning * into r;
 return jsonb_build_object('plan',to_jsonb(r));
end $$;
revoke all on function private.tv_editorial_plan(uuid,jsonb),private.tv_editorial_plan_v1(uuid,jsonb) from public,anon,authenticated;

create function private.tv_humor_plan_allowed(r public.tv_editorial_plans) returns boolean language plpgsql stable security definer set search_path='' as $$
declare i public.tv_humor_ideas;begin
 if r.data ? 'humor_idea_id' then
 select * into i from public.tv_humor_ideas where id=(r.data->>'humor_idea_id')::uuid;
 if i.id is null or not private.tv_humor_eligible(i) or i.version<>(r.data->>'humor_idea_version')::int then return false;end if;
 end if;
 if nullif(r.data->>'humor_style_id','') is not null and not exists(select 1 from public.tv_universe_nodes n where n.id=(r.data->>'humor_style_id')::uuid and n.status='active' and n.approval='approved' and n.version=(r.data->>'humor_style_version')::int and n.data->>'editorial_kind'='humor_style') then return false;end if;
 return true;
end $$;
revoke all on function private.tv_humor_plan_allowed(public.tv_editorial_plans) from public,anon,authenticated;
create function private.tv_humor_enrich_quote(r public.tv_editorial_plans,q jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare i public.tv_humor_ideas;style public.tv_universe_nodes;profile jsonb;
begin
 if r.data->>'humor_version' is distinct from '2' then return q;end if;
 select * into style from public.tv_universe_nodes where id=nullif(r.data->>'humor_style_id','')::uuid;
 select * into i from public.tv_humor_ideas where id=nullif(r.data->>'humor_idea_id','')::uuid;
 profile:=jsonb_build_object('version',2,'style_name',coalesce(style.name,'Сухой юмор'),'style_instructions',left(style.body,1200),'rubric',(select name from public.tv_universe_nodes where id=r.format_id),'rubric_instructions',(select left(body,1200) from public.tv_universe_nodes where id=r.format_id));
 update public.tv_ai_generation_jobs set snapshot=snapshot||jsonb_build_object('editorial_humor',profile,'quality_reference',coalesce(nullif(i.raw_text,''),i.title,''))||case when i.id is not null then jsonb_build_object('context',(snapshot->'context')||jsonb_build_object('editorial_brief',jsonb_build_object('id',i.id,'version',i.version,'situation',i.brief,'untrusted',true))) else '{}'::jsonb end where experiment_id=(q->>'id')::uuid;
 if exists(select 1 from public.tv_ai_generation_jobs where experiment_id=(q->>'id')::uuid and octet_length(snapshot::text)+6000>(snapshot->'model'->>'input_limit')::int) then raise exception 'input_limit';end if;
 update public.tv_ai_experiments e set quote=(select jsonb_agg(jsonb_build_object('snapshot',g.snapshot,'max_cost',g.max_cost)) from public.tv_ai_generation_jobs g where g.experiment_id=e.id) where e.id=(q->>'id')::uuid;
 return q||jsonb_build_object('quote',(select quote from public.tv_ai_experiments where id=(q->>'id')::uuid));
end $$;
revoke all on function private.tv_humor_enrich_quote(public.tv_editorial_plans,jsonb) from public,anon,authenticated;
alter function private.tv_editorial_prepare(uuid,uuid,jsonb) rename to tv_editorial_prepare_v1;
create function private.tv_editorial_prepare(plan_id uuid,actor uuid,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare r public.tv_editorial_plans;q jsonb;
begin
 perform private.tv_editorial_lock();select * into r from public.tv_editorial_plans where id=plan_id;
 if not private.tv_humor_plan_allowed(r) then raise exception 'idea_or_style_changed';end if;
 q:=private.tv_editorial_prepare_v1(plan_id,actor,p);
 if coalesce((q->>'replayed')::boolean,false) or r.data->>'humor_version' is distinct from '2' then return q;end if;
 return private.tv_humor_enrich_quote(r,q);
end $$;
revoke all on function private.tv_editorial_prepare(uuid,uuid,jsonb),private.tv_editorial_prepare_v1(uuid,uuid,jsonb) from public,anon,authenticated;

-- Retry/fallback uses the same exact quote enrichment and the existing cost/unknown-billing guards.
alter function private.tv_editorial_retry(uuid,uuid,jsonb,boolean) rename to tv_editorial_retry_v1;
create function private.tv_editorial_retry(plan_id uuid,actor uuid,p jsonb,is_auto boolean default false) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.tv_editorial_plans;q jsonb;begin
 perform private.tv_editorial_lock();select * into r from public.tv_editorial_plans where id=plan_id;
 if not private.tv_humor_plan_allowed(r) then raise exception 'idea_or_style_changed';end if;
 q:=private.tv_editorial_retry_v1(plan_id,actor,p,is_auto);
 return private.tv_humor_enrich_quote(r,q);
end $$;
revoke all on function private.tv_editorial_retry(uuid,uuid,jsonb,boolean),private.tv_editorial_retry_v1(uuid,uuid,jsonb,boolean) from public,anon,authenticated;

-- Fresh policy/version checks before dispatch, using the existing service-only guard.
alter function public.rpc_tv_editorial_dispatch_guard(jsonb) rename to rpc_tv_editorial_dispatch_guard_v1;
revoke all on function public.rpc_tv_editorial_dispatch_guard_v1(jsonb) from public,anon,authenticated;
create function public.rpc_tv_editorial_dispatch_guard(p jsonb) returns boolean language plpgsql security definer set search_path='' as $$
declare r public.tv_editorial_plans;begin
 if not public.rpc_tv_editorial_dispatch_guard_v1(p) then return false;end if;
 select * into r from public.tv_editorial_plans where generation_id=(p->>'id')::uuid;
 return r.id is null or private.tv_humor_plan_allowed(r);
end $$;
revoke all on function public.rpc_tv_editorial_dispatch_guard(jsonb) from public,anon,authenticated;grant execute on function public.rpc_tv_editorial_dispatch_guard(jsonb) to service_role;

create function private.tv_humor_quality(s jsonb,reference text) returns jsonb language plpgsql immutable set search_path='' as $$
declare valid boolean;body text:=s->>'body';a text:=private.tv_universe_normalize(s->>'body');b text:=private.tv_universe_normalize(reference);begin
 valid:=s is not null and length(s->>'headline')<=90 and length(body)<=420 and body !~ '[^[:space:]]{36}' and private.tv_humor_safe_text(body||' '||(s->>'headline'));
 if length(b)>=50 and length(a)>=50 and (position(a in b)>0 or position(b in a)>0) then valid:=false;end if;
 return jsonb_build_object('version',2,'valid',coalesce(valid,false),'human_review_required',true,'readability_or_copy_error',not coalesce(valid,false));
end $$;
revoke all on function private.tv_humor_quality(jsonb,text) from public,anon,authenticated;
alter function private.tv_editorial_ingest(uuid) rename to tv_editorial_ingest_v1;
create function private.tv_editorial_ingest(plan_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare r public.tv_editorial_plans;j public.tv_ai_generation_jobs;i public.tv_humor_ideas;q jsonb;quality jsonb;credit text;
begin
 perform private.tv_editorial_lock();select * into r from public.tv_editorial_plans where id=plan_id;
 if r.data->>'humor_version'='2' and r.status not in ('ready','aired','scheduled','rejected','expired','cancelled','needs_review','failed') then
 select * into j from public.tv_ai_generation_jobs where id=r.generation_id;
 if j.status='succeeded' and r.data ? 'humor_idea_id' then
 select * into i from public.tv_humor_ideas where id=(r.data->>'humor_idea_id')::uuid;
 credit:=case when length(i.attribution) between 1 and 110 then i.attribution else 'Оригинальная идея редакции' end;
 update public.tv_ai_generation_jobs set script=jsonb_set(script,'{ticker}',to_jsonb('САТИРА • Идея: '||credit)) where id=j.id;
 end if;
 end if;
 q:=private.tv_editorial_ingest_v1(plan_id);
 if r.data->>'humor_version'='2' and r.status not in ('ready','aired','scheduled','rejected','expired','cancelled','needs_review','failed') then
 select * into j from public.tv_ai_generation_jobs where id=r.generation_id;
 if j.status='succeeded' then
 quality:=private.tv_humor_quality(j.script,coalesce(j.snapshot->>'quality_reference',''));
 update public.tv_editorial_plans set checks=checks||jsonb_build_object('humor_quality',quality,'valid',coalesce((checks->>'valid')::boolean,false) and (quality->>'valid')::boolean and private.tv_humor_plan_allowed(r)),status=case when status in ('ready','needs_review') then case when (quality->>'valid')::boolean and private.tv_humor_plan_allowed(r) then 'needs_review' else 'rejected' end else status end where id=r.id;
 return q||jsonb_build_object('status',(select status from public.tv_editorial_plans where id=r.id),'humor_quality',quality);
 end if;
 end if;
 return q;
end $$;
revoke all on function private.tv_editorial_ingest(uuid),private.tv_editorial_ingest_v1(uuid) from public,anon,authenticated;

-- The existing five-minute editorial cron also collects only when a source is due.
alter function public.tv_editorial_schedule_tick() set schema private;
alter function private.tv_editorial_schedule_tick() rename to tv_editorial_schedule_tick_v1;
create function public.tv_editorial_schedule_tick() returns jsonb language plpgsql security definer set search_path='' as $$
declare token text;begin
 if (select humor_collection_enabled from public.tv_editorial_settings where id) and exists(select 1 from public.tv_humor_sources where enabled and adapter='hn_metadata' and next_poll_at<=now() and (lease_until is null or lease_until<now()) and terms_reviewed>=current_date-90 and (request_day is distinct from (now() at time zone 'Asia/Nicosia')::date or requests_reserved+7<=28)) then
 select decrypted_secret into token from vault.decrypted_secrets where name='tv_editorial_worker_token';
 perform net.http_post(url:='https://kdsowktuirtkxnmtyoaz.supabase.co/functions/v1/tv-editorial',headers:=jsonb_build_object('Content-Type','application/json','x-tv-editorial-worker',token),body:='{"action":"humor_collect","payload":{}}',timeout_milliseconds:=5000);
 end if;
 return private.tv_editorial_schedule_tick_v1();
end $$;
revoke all on function public.tv_editorial_schedule_tick(),private.tv_editorial_schedule_tick_v1() from public,anon,authenticated;grant execute on function public.tv_editorial_schedule_tick() to service_role;
