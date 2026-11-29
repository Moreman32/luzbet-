-- Topics/fallbacks remain Universe lore nodes; arcs use the existing arc kind.
create table public.tv_editorial_settings (
 id boolean primary key default true check(id),mode text not null default 'disabled' check(mode in ('disabled','mock','manual','semi','auto')),
 automatic_generation boolean not null default false,event_enabled boolean not null default false,personal_enabled boolean not null default false,external_export boolean not null default false,
 fallback_enabled boolean not null default true,model_fallback boolean not null default false,publication_enabled boolean not null default false,
 starts time not null default '09:00',ends time not null default '18:00',weekdays int[] not null default '{1,2,3,4,5}',
 min_interval_minutes int not null default 30 check(min_interval_minutes between 1 and 1440),max_interval_minutes int not null default 90 check(max_interval_minutes between 1 and 1440),
 target_daily int not null default 12 check(target_daily between 1 and 100),max_daily int not null default 24 check(max_daily between 1 and 200),reserve_size int not null default 6 check(reserve_size between 1 and 50),max_age_hours int not null default 24 check(max_age_hours between 1 and 168),
 event_poll_minutes int not null default 5 check(event_poll_minutes between 1 and 60),outside_hours boolean not null default false,manual_outside_hours boolean not null default true,review_all boolean not null default true,
 idea_days int not null default 7 check(idea_days between 1 and 90),format_gap_minutes int not null default 15 check(format_gap_minutes between 0 and 1440),character_gap_minutes int not null default 60 check(character_gap_minutes between 0 and 10080),
 owner_approved_by uuid references public.profiles,owner_approved_at timestamptz,automation_actor uuid references public.profiles,
 version int not null default 1,updated_at timestamptz not null default now(),check(starts<ends),check(min_interval_minutes<=max_interval_minutes),check(target_daily<=max_daily),check(weekdays<@array[1,2,3,4,5,6,7] and cardinality(weekdays)>0)
);
insert into public.tv_editorial_settings(id) values(true);
create table public.tv_editorial_plans (
 id uuid primary key default gen_random_uuid(),request_key uuid not null unique,created_by uuid not null references public.profiles,
 topic_id uuid references public.tv_universe_nodes,category text not null references public.tv_universe_content_weights,format_id uuid not null references public.tv_universe_nodes,
 source text not null check(source in ('topic','event','arc','fallback','manual')),editorial_item_id bigint references public.tv_editorial_items,
 arc_id uuid references public.tv_universe_nodes,arc_version int,source_version int,
 title text not null check(length(title) between 1 and 180),instructions text not null default '' check(length(instructions)<=3000),
 priority int not null default 30 check(priority between 0 and 100),audience text not null default 'public' check(audience in ('public','office')),dry_run boolean not null default false,
 automatic boolean not null default false,status text not null default 'proposed' check(status in ('proposed','planned','queued','generating','validating','needs_review','ready','scheduled','aired','rejected','expired','cancelled','failed')),
 experiment_id uuid references public.tv_ai_experiments,generation_id uuid references public.tv_ai_generation_jobs,
 data jsonb not null default '{}' check(octet_length(data::text)<=16000),checks jsonb not null default '{}',comment text not null default '' check(length(comment)<=2000),reason text not null default '' check(length(reason)<=500),
 lease_token uuid,lease_until timestamptz,attempts int not null default 0 check(attempts between 0 and 3),broadcast_token uuid,broadcast_until timestamptz,
 created_at timestamptz not null default now(),expires_at timestamptz not null default now()+interval '24 hours',completed_at timestamptz,aired_at timestamptz
);
create unique index tv_editorial_event_once on public.tv_editorial_plans(editorial_item_id,dry_run) where editorial_item_id is not null and status not in ('cancelled','rejected','expired');
create index tv_editorial_plans_queue on public.tv_editorial_plans(status,dry_run,priority desc,created_at);
create index tv_editorial_plans_topic on public.tv_editorial_plans(topic_id,created_at desc);
create index tv_editorial_plans_generation on public.tv_editorial_plans(generation_id);
create index tv_editorial_plans_arc on public.tv_editorial_plans(arc_id,created_at desc);
create table public.tv_editorial_reviews (
 plan_id uuid not null references public.tv_editorial_plans,reviewer uuid not null references public.profiles,score int check(score between 1 and 10),verdict text not null check(verdict in ('ready','rejected','needs_review')),comment text not null default '' check(length(comment)<=2000),created_at timestamptz not null default now(),primary key(plan_id,reviewer)
);
create table public.tv_editorial_health (id boolean primary key default true check(id),last_tick timestamptz,last_success timestamptz,last_plan uuid references public.tv_editorial_plans,last_error text,run_count bigint not null default 0);
insert into public.tv_editorial_health(id) values(true);
create table public.tv_editorial_notices (id uuid primary key default gen_random_uuid(),kind text not null,bucket_at timestamptz not null default date_trunc('hour',now()),count int not null default 1,summary text not null check(length(summary)<=300),status text not null default 'pending' check(status in ('pending','acknowledged')),unique(kind,bucket_at));
create table public.tv_editorial_audit (id bigint generated always as identity primary key,actor_id uuid,action text not null,plan_id uuid references public.tv_editorial_plans,details jsonb not null default '{}',created_at timestamptz not null default now());
do $$ declare t text;begin foreach t in array array['settings','plans','reviews','health','notices','audit'] loop
 execute format('alter table public.tv_editorial_%I enable row level security',t);execute format('revoke all on public.tv_editorial_%I from public,anon,authenticated',t);execute format('grant all on public.tv_editorial_%I to service_role',t);end loop;end $$;
revoke all on sequence public.tv_editorial_audit_id_seq from public,anon,authenticated;grant all on sequence public.tv_editorial_audit_id_seq to service_role;
create trigger tv_editorial_settings_version before update on public.tv_editorial_settings for each row execute function private.tv_universe_version();
create trigger tv_editorial_settings_audit after update on public.tv_editorial_settings for each row execute function private.tv_universe_audit_change();

-- Extract the already-tested Lab quote/reserve implementations into PRIVATE shared helpers.
-- Existing admin APIs retain require_staff/MFA, and delegate to these exact implementations.
do $extract$
declare src text;decl text;q text;r text;qs int;qe int;rs int;re int;header text;
begin
 src:=pg_get_functiondef('public.rpc_tv_ai_lab(text,jsonb)'::regprocedure);
 decl:=substring(src from position('declare actor' in src) for position(E'\nbegin\n actor:=' in src)-position('declare actor' in src));
 if decl is null or length(decl)<100 then raise exception 'lab_declarations_not_found';end if;
 qs:=position('elsif p_action=''quote'' then' in src)+length('elsif p_action=''quote'' then');qe:=position('elsif p_action=''resume'' then' in src);
 rs:=position('elsif p_action=''run'' then' in src)+length('elsif p_action=''run'' then');re:=position('elsif p_action=''results'' then' in src);
 if qs<50 or qe<qs or rs<qe or re<rs then raise exception 'lab_sections_not_found';end if;
 q:=substring(src from qs for qe-qs);r:=substring(src from rs for re-rs);
 header:=E'\n#variable_conflict use_column\n'||replace(decl,'declare actor','declare p_action text;actor')||E'\nbegin\nselect * into actor from public.profiles where id=p_actor and status=''active'' and role in (''admin'',''owner'');if not found then raise exception ''forbidden'';end if;\nselect * into cfg from public.tv_ai_settings where id;\n';
 execute 'create function private.tv_ai_quote_for(p_actor uuid,p jsonb) returns jsonb language plpgsql security definer set search_path='''''||' as $body$'||header||'p_action:=''quote'';'||q||'end $body$';
 execute 'create function private.tv_ai_start_for(p_actor uuid,p jsonb) returns jsonb language plpgsql security definer set search_path='''''||' as $body$'||header||'p_action:=''run'';'||r||'end $body$';
 src:=replace(src,q,E'\n return private.tv_ai_quote_for(actor.id,p);\n ');src:=replace(src,r,E'\n return private.tv_ai_start_for(actor.id,p);\n ');execute src;
end $extract$;
revoke all on function private.tv_ai_quote_for(uuid,jsonb),private.tv_ai_start_for(uuid,jsonb) from public,anon,authenticated;

-- Existing aggregate event queue gets leases, not a parallel queue of the same events.
alter table public.tv_editorial_items add column attempts int not null default 0,add column lease_token uuid,add column lease_until timestamptz,add column available_at timestamptz not null default now(),add column last_error text,add column completed_at timestamptz;
create index tv_editorial_items_claim on public.tv_editorial_items(status,available_at,priority desc);
create or replace function public.tv_editorial_context(p_item bigint) returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('version',1,'item_id',i.id,'priority',i.priority,'occurred_at',i.occurred_at,'anonymous_group',true,
 'facts',coalesce((select jsonb_agg(jsonb_build_object('id',e.id::text,'kind',e.kind,'occurred_at',e.occurred_at,'classification','game_fact','game',case when e.source_type='casino_rounds' then r.game_slug end,'participant',null)) from public.tv_events e left join public.casino_rounds r on e.source_type='casino_rounds' and r.id::text=e.source_id where e.id=any(i.event_ids) and e.status<>'dead'),'[]'::jsonb),
 'editorial_rule','Анонимная группа целиком: без личных результатов, имён, payload и побуждений играть.') from public.tv_editorial_items i where i.id=p_item;
$$;
create function public.tv_claim_editorial(p_limit int default 1) returns setof public.tv_editorial_items language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(2911202611::bigint);
 update public.tv_editorial_items set status='dead',last_error='stale_or_attempt_limit',completed_at=now() where status in ('pending','processing') and (occurred_at<now()-interval '24 hours' or (attempts>=3 and lease_until<now()));
 return query with c as(select id from public.tv_editorial_items where attempts<3 and occurred_at>=now()-interval '24 hours' and available_at<=now() and (status='pending' or (status='processing' and lease_until<now())) order by priority desc,occurred_at limit greatest(1,least(10,p_limit)) for update skip locked)
 update public.tv_editorial_items i set status='processing',attempts=i.attempts+1,lease_token=gen_random_uuid(),lease_until=now()+interval '3 minutes' from c where i.id=c.id returning i.*;
end $$;
create function public.tv_finish_editorial(p_id bigint,p_token uuid,p_success boolean,p_error text default null) returns boolean language plpgsql security definer set search_path='' as $$
declare i public.tv_editorial_items;
begin
 perform pg_advisory_xact_lock(2911202611::bigint);
 select * into i from public.tv_editorial_items where id=p_id and status='processing' and lease_token=p_token and lease_until>now() for update;
 if not found then return false;end if;
 update public.tv_editorial_items set status=case when p_success then 'done' when attempts>=3 then 'dead' else 'pending' end,available_at=now()+interval '5 minutes',lease_until=null,lease_token=null,last_error=case when p_success then null else left(p_error,300) end,completed_at=case when p_success or attempts>=3 then now() end where id=i.id;
 update public.tv_events set status=case when p_success then 'done' when i.attempts>=3 then 'dead' else 'retry' end,available_at=now()+interval '5 minutes',lease_token=null,lease_until=null,completed_at=case when p_success or i.attempts>=3 then now() end where id=any(i.event_ids) and status in ('pending','retry','processing');
 return true;
end $$;
revoke all on function public.tv_claim_editorial(int),public.tv_finish_editorial(bigint,uuid,boolean,text) from public,anon,authenticated;grant execute on function public.tv_claim_editorial(int),public.tv_finish_editorial(bigint,uuid,boolean,text) to service_role;
