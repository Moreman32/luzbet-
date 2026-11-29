-- Broadcast Engine 2.0: disabled until owner explicitly enables publication.
create table public.tv_broadcast_channel (
 id boolean primary key default true check(id), version bigint not null default 1,
 enabled boolean not null default false, free_enabled boolean not null default false,
 owner_id uuid references public.profiles, control text not null default 'running' check(control in ('running','paused','stopped','maintenance')),
 settings jsonb not null default '{"news_min":600,"news_max":900,"dashboard_min":480,"dashboard_max":720,"page_seconds":180,"breaking_seconds":90,"special_seconds":240,"replay_seconds":90,"replay_enabled":false,"intro_seconds":15,"blink_min":3,"blink_max":8,"reaction_min":60,"reaction_max":180,"pose_min":30,"pose_max":90,"ticker_seconds":45,"weekdays":[1,2,3,4,5],"starts":"09:00","ends":"18:00","exceptions":{},"breaking_enabled":true,"outside_breaking":false,"event_min":100000,"event_age":600,"event_gap":300}' check(octet_length(settings::text)<12000),
 manual_until timestamptz,current jsonb, suspended jsonb, updated_at timestamptz not null default now(), last_error text
);
insert into public.tv_broadcast_channel(id) values(true);
create table public.tv_broadcast_devices (
 id uuid primary key default gen_random_uuid(),name text not null check(length(name) between 1 and 80),
 token_hash text unique not null, created_by uuid not null references public.profiles,
 created_at timestamptz not null default now(),expires_at timestamptz not null default now()+interval '30 days',revoked_at timestamptz,
 last_seen timestamptz,last_stats_at timestamptz,uptime_seconds int not null default 0,client_version text, resolution text,current_id uuid,replay_slot uuid,replay_id text,replay_seen text[] not null default '{}',connected_at timestamptz not null default now()
);
create table public.tv_broadcast_history (
 id uuid primary key,kind text not null, plan_id uuid references public.tv_editorial_plans,source text not null,
 started_at timestamptz not null,ended_at timestamptz,duration_seconds int not null,
 result text not null default 'reserved' check(result in ('reserved','started','interrupted','resumed','completed','cancelled','unknown')),
 interruptions int not null default 0,event_id bigint references public.tv_events,error text
);
create table public.tv_broadcast_receipts (
 history_id uuid references public.tv_broadcast_history,device_id uuid references public.tv_broadcast_devices,
 last_seen timestamptz not null, seconds numeric not null default 0, primary key(history_id,device_id)
);
create table public.tv_broadcast_audit (
 id uuid primary key,actor_id uuid references public.profiles,action text not null,details jsonb not null default '{}',created_at timestamptz not null default now()
);
create index tv_broadcast_devices_online on public.tv_broadcast_devices(last_seen) where revoked_at is null;
create index tv_broadcast_history_recent on public.tv_broadcast_history(started_at desc);
create unique index tv_broadcast_event_once on public.tv_broadcast_history(event_id) where event_id is not null;
do $$declare t text;begin foreach t in array array['channel','devices','history','receipts','audit'] loop
 execute format('alter table public.tv_broadcast_%I enable row level security',t);
 execute format('revoke all on public.tv_broadcast_%I from public,anon,authenticated',t);
 execute format('grant all on public.tv_broadcast_%I to service_role',t);
 end loop;end $$;

create function private.tv_broadcast_window(s jsonb,t timestamptz) returns boolean language sql stable set search_path='' as $$
 select case when s->'exceptions' ? ((t at time zone 'Asia/Nicosia')::date)::text then coalesce((s->'exceptions'->>((t at time zone 'Asia/Nicosia')::date)::text)::boolean,false)
 else s->'weekdays' @> to_jsonb(extract(isodow from t at time zone 'Asia/Nicosia')::int) end
 and (t at time zone 'Asia/Nicosia')::time >= (s->>'starts')::time and (t at time zone 'Asia/Nicosia')::time < (s->>'ends')::time
$$;
create function private.tv_broadcast_duration(s jsonb,k text) returns int language sql volatile set search_path='' as $$
 select (s->>(k||'_min'))::int+floor(random()*((s->>(k||'_max'))::int-(s->>(k||'_min'))::int+1))::int
$$;
create function private.tv_broadcast_safe(plan uuid) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(r.audience='public' and not r.dry_run and r.expires_at>now() and j.status='succeeded'
 and private.tv_ai_valid_script(j.script,j.snapshot) and j.script->>'audience'='public' and length(j.script->>'headline')<=90 and length(j.script->>'body')<=420 and (j.script->>'body') !~ '[^[:space:]]{36}'
 and cardinality(private.tv_universe_detect_mentions(j.script::text))=0
 and coalesce(jsonb_array_length(j.script->'employee_mentions'),0)=0
 and (r.source='fallback' or j.snapshot->'model'->>'provider'<>'mock')
 and (r.topic_id is null or exists(select 1 from public.tv_universe_nodes n where n.id=r.topic_id and n.status='active' and n.approval='approved' and n.version=r.source_version and n.visibility='public_fiction'))
 and (r.arc_id is null or exists(select 1 from public.tv_universe_nodes n where n.id=r.arc_id and n.version=r.arc_version and n.status='active' and n.data->>'state'='open'))
 and (private.tv_universe_check(jsonb_build_object('jokes',jsonb_build_array(j.script->>'body'),'employee_ids','[]'::jsonb))->>'allowed')::boolean,false)
 from public.tv_editorial_plans r join public.tv_ai_generation_jobs j on j.id=r.generation_id where r.id=plan
$$;
-- Extend the existing contract, retaining its single memory writer and dry-run semantics.
do $$declare src text;begin
 src:=pg_get_functiondef('public.rpc_tv_editorial_broadcast(text,jsonb)'::regprocedure);
 src:=replace(src,$needle$if not dry and not c.publication_enabled then return jsonb_build_object('disabled',true);end if;$needle$,$guard$if not dry and not c.publication_enabled and not exists(select 1 from public.tv_broadcast_channel where id and enabled and free_enabled) then return jsonb_build_object('disabled',true);end if;$guard$);
 src:=replace(src,$needle$and audience=coalesce(p->>'audience','public')$needle$, $needle$and audience=coalesce(p->>'audience','public') and (dry or private.tv_broadcast_safe(id)) and (dry or c.publication_enabled or source='fallback') and (nullif(p->>'plan_id','') is null or id=(p->>'plan_id')::uuid)$needle$);
 src:=replace(src,$needle$greatest(120,(j.script->>'duration_seconds')::int+60)$needle$,$needle$greatest(120,least(3600,coalesce((p->>'hold_seconds')::int,(j.script->>'duration_seconds')::int))+180)$needle$);
 src:=replace(src,$needle$elsif p_action='ack' then$needle$,$q$elsif p_action='renew' then
 update public.tv_editorial_plans set broadcast_until=now()+interval '20 minutes' where id=(p->>'id')::uuid and broadcast_token=(p->>'token')::uuid and status='scheduled' and broadcast_until>now();
 if not found then raise exception 'broadcast_fence';end if;return jsonb_build_object('ok',true);
 elsif p_action='ack' then$q$);
 execute src;
end $$;

create function private.tv_broadcast_finish(c jsonb,t timestamptz,cancel boolean default false) returns void language plpgsql security definer set search_path='' as $$
declare good boolean;err text;begin
 if c is null then return;end if;
 good:=not cancel and exists(select 1 from public.tv_broadcast_receipts where history_id=(c->>'id')::uuid and seconds>=(c->>'duration')::int*.9);
 if c ? 'lease' then
 if good and coalesce(private.tv_broadcast_safe((c->'lease'->>'id')::uuid),false) then
 begin perform public.rpc_tv_editorial_broadcast('ack',c->'lease');exception when others then good:=false;err:='ack_failed';perform private.tv_editorial_notice('broadcast_ack','Не удалось подтвердить эфир: требуется проверка архива.');end;
 else good:=false;end if;
 end if;
 update public.tv_broadcast_history set ended_at=t,result=case when cancel then 'cancelled' when good then 'completed' else 'unknown' end,error=err where id=(c->>'id')::uuid;
 if c ? 'lease' and not good then update public.tv_editorial_plans set reason=case when cancel then 'broadcast_cancelled' else 'broadcast_unknown' end where id=(c->'lease'->>'id')::uuid and status='scheduled';end if;
 -- Unknown or cancelled reservations never re-enter the ready queue automatically.
end $$;

create function private.tv_broadcast_dashboard(s jsonb,t timestamptz) returns jsonb language plpgsql security definer set search_path='' as $$
declare v jsonb;d int;begin
 d:=private.tv_broadcast_duration(s,'dashboard');v:=jsonb_build_object('id',gen_random_uuid(),'kind','dashboard','duration',d,'started_at',t,'ends_at',t+make_interval(secs=>d),'page',0,'page_offset',0);
 insert into public.tv_broadcast_history(id,kind,source,started_at,duration_seconds) values((v->>'id')::uuid,'dashboard','statistics',t,d);return v;
end $$;

create function private.tv_broadcast_hold(v jsonb,s jsonb,t timestamptz) returns jsonb language sql stable set search_path='' as $$select v||jsonb_build_object('remaining',greatest(1,ceil(extract(epoch from (v->>'ends_at')::timestamptz-t))::int),'page',floor((extract(epoch from t-coalesce((v->>'segment_started_at')::timestamptz,(v->>'started_at')::timestamptz))+coalesce((v->>'page_offset')::int,0))/(s->>'page_seconds')::int)::int+coalesce((v->>'page')::int,0),'page_offset',mod(floor(extract(epoch from t-coalesce((v->>'segment_started_at')::timestamptz,(v->>'started_at')::timestamptz)))::int+coalesce((v->>'page_offset')::int,0),(s->>'page_seconds')::int))$$;
revoke all on function private.tv_broadcast_hold(jsonb,jsonb,timestamptz) from public,anon,authenticated;

create function private.tv_broadcast_tick(t timestamptz default now()) returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare c public.tv_broadcast_channel;s jsonb;v jsonb;l jsonb;q jsonb;d int;candidate uuid;ev public.tv_events;online boolean;iswork boolean;event_body text;event_net numeric;
begin
 perform private.tv_editorial_lock();select * into c from public.tv_broadcast_channel where id for update;s:=c.settings;v:=c.current;
 if not c.enabled or c.control in ('stopped','maintenance') then return jsonb_build_object('server_time',t,'version',c.version,'control',c.control,'current',null,'settings',s);end if;
 if c.control='paused' and v ? 'lease' and not coalesce(private.tv_broadcast_safe((v->'lease'->>'id')::uuid),false) then perform private.tv_broadcast_finish(v,t,true);v:=null;update public.tv_broadcast_channel set current=null where id;end if;
 if c.control='paused' then return jsonb_build_object('server_time',t,'version',c.version,'control',c.control,'current',v-'lease','settings',s);end if;
 online:=exists(select 1 from public.tv_broadcast_devices where revoked_at is null and expires_at>t and last_seen>t-interval '30 seconds');
 iswork:=private.tv_broadcast_window(s,t) or coalesce(c.manual_until>t,false);
 -- Current consent/source checks run before every delivery, including resume.
 if v ? 'lease' and not coalesce(private.tv_broadcast_safe((v->'lease'->>'id')::uuid),false) then
 perform private.tv_broadcast_finish(v,t,true);v:=null;
 end if;
 if v->>'kind'='dashboard' and iswork and not private.tv_broadcast_window(s,(v->>'started_at')::timestamptz) then v:=jsonb_set(v,'{ends_at}',to_jsonb(t));end if;
 if not iswork and v->>'kind' in ('news','special','replay') then perform private.tv_broadcast_finish(v,t,true);v:=null;end if;
 if v is not null and (v->>'ends_at')::timestamptz<=t then
 perform private.tv_broadcast_finish(v,t);
 if c.suspended is not null then
 v:=c.suspended;c.suspended:=null;
 if not(v ? 'lease') or coalesce(private.tv_broadcast_safe((v->'lease'->>'id')::uuid),false) then
 v:=v||jsonb_build_object('ends_at',t+make_interval(secs=>(v->>'remaining')::int),'segment_started_at',t,'resumed',true);
 update public.tv_broadcast_history set result='resumed' where id=(v->>'id')::uuid;
 else perform private.tv_broadcast_finish(v,t,true);v:=private.tv_broadcast_dashboard(s,t);end if;
 elsif v->>'kind'='dashboard' and iswork and online then
 if coalesce((s->>'replay_enabled')::boolean,false) and (select kind='news' from public.tv_broadcast_history where kind in ('news','replay') and ended_at is not null order by ended_at desc limit 1) then
 d:=(s->>'replay_seconds')::int;v:=jsonb_build_object('id',gen_random_uuid(),'kind','replay','duration',d,'started_at',t,'ends_at',t+make_interval(secs=>d));
 insert into public.tv_broadcast_history(id,kind,source,started_at,duration_seconds) values((v->>'id')::uuid,'replay','tv_replay',t,d);
 else
 d:=private.tv_broadcast_duration(s,'news');l:=public.rpc_tv_editorial_broadcast('reserve',jsonb_build_object('audience','public','hold_seconds',d));
 if l->>'id' is null and c.free_enabled and exists(select 1 from public.profiles where id=c.owner_id and role='owner' and status='active') then
 q:=private.tv_editorial_fallback(c.owner_id,'{"dry_run":false}');candidate:=(q->>'plan_id')::uuid;
 if candidate is not null and (select checks->>'valid'='true' from public.tv_editorial_plans where id=candidate) and coalesce(private.tv_broadcast_safe(candidate),false) then
 update public.tv_editorial_plans set status='ready' where id=candidate and source='fallback' and status='needs_review';
 l:=public.rpc_tv_editorial_broadcast('reserve',jsonb_build_object('audience','public','hold_seconds',d,'plan_id',candidate));end if;
 end if;
 if l->>'id' is not null then
 v:=jsonb_build_object('id',gen_random_uuid(),'kind','news','duration',d,'started_at',t,'ends_at',t+make_interval(secs=>d),'lease',l,'script',l->'script','intro_until',t+make_interval(secs=>(s->>'intro_seconds')::int));
 insert into public.tv_broadcast_history(id,kind,plan_id,source,started_at,duration_seconds) values((v->>'id')::uuid,'news',(l->>'id')::uuid,'editorial',t,d);
 else v:=private.tv_broadcast_dashboard(s,t);c.last_error:='no_ready_material';perform private.tv_editorial_notice('broadcast_stock','Нет готового материала: канал продолжает статистику.');end if;
 end if;
 else v:=private.tv_broadcast_dashboard(s,t);end if;
 end if;
 if v is null then v:=private.tv_broadcast_dashboard(s,t);end if;
 -- One suspended frame only; subsequent urgent events wait, deduplication is global.
 if online and coalesce((s->>'breaking_enabled')::boolean,false) and (iswork or (s->>'outside_breaking')::boolean) and c.suspended is null and v->>'kind'<>'breaking'
 and not exists(select 1 from public.tv_broadcast_history where kind='breaking' and started_at>t-make_interval(secs=>(s->>'event_gap')::int)) then
 select e.* into ev from public.tv_events e left join public.casino_rounds rr on e.source_type='casino_rounds' and rr.id::text=e.source_id and rr.status::text='finished' where (e.priority>=90 or (e.kind='round_completed' and abs(rr.payout-rr.bet_total)>=(s->>'event_min')::numeric)) and e.occurred_at>=t-make_interval(secs=>(s->>'event_age')::int) and e.occurred_at<=t
 and e.kind in ('round_completed','big_win','big_loss','record','rare_achievement','tv_milestone') and e.status<>'dead'
 and ((e.kind='round_completed' and abs(rr.payout-rr.bet_total)>=(s->>'event_min')::numeric) or e.kind in ('record','rare_achievement','tv_milestone') or abs(coalesce(case when e.payload->>'net' ~ '^-?[0-9]{1,16}(\.[0-9]{1,4})?$' then (e.payload->>'net')::numeric end,0))>=(s->>'event_min')::numeric)
 and not exists(select 1 from public.tv_broadcast_history h where h.event_id=e.id) order by e.priority desc,e.occurred_at limit 1;
 if ev.id is not null then
 c.suspended:=private.tv_broadcast_hold(v,s,t);
 update public.tv_broadcast_receipts set last_seen='-infinity' where history_id=(v->>'id')::uuid;
 update public.tv_broadcast_history set interruptions=interruptions+1,result='interrupted' where id=(v->>'id')::uuid;
 d:=(s->>'breaking_seconds')::int;
 if ev.kind='round_completed' then
 select payout-bet_total into event_net from public.casino_rounds where id::text=ev.source_id and status::text='finished';
 event_body:='Подтверждён завершённый раунд. Разница выплат и виртуальных ставок: '||event_net::text||' ЛК. Время: '||to_char(ev.occurred_at at time zone 'Asia/Nicosia','HH24:MI')||'. Сведения об участниках скрыты.';
 else event_body:='Event Engine подтвердил событие высокого приоритета. Время: '||to_char(ev.occurred_at at time zone 'Asia/Nicosia','HH24:MI')||'. Сведения об участниках скрыты. Виртуальные ЛК.';end if;
 v:=jsonb_build_object('id',gen_random_uuid(),'kind','breaking','duration',d,'started_at',t,'ends_at',t+make_interval(secs=>d),'script',jsonb_build_object('program','breaking','fiction',false,'headline','Подтверждённое событие LuzBet','body',event_body,'ticker','Фактическое событие · без персональных данных'));
 insert into public.tv_broadcast_history(id,kind,source,started_at,duration_seconds,event_id) values((v->>'id')::uuid,'breaking','event_engine',t,d,ev.id);
 end if;
 end if;
 if v ? 'lease' then
 if exists(select 1 from public.tv_editorial_plans where id=(v->'lease'->>'id')::uuid and broadcast_until>now()) then perform public.rpc_tv_editorial_broadcast('renew',v->'lease');
 else perform private.tv_broadcast_finish(v,t,true);v:=private.tv_broadcast_dashboard(s,t);end if;end if;
 if c.suspended ? 'lease' and exists(select 1 from public.tv_editorial_plans where id=(c.suspended->'lease'->>'id')::uuid and broadcast_until>now()) then perform public.rpc_tv_editorial_broadcast('renew',c.suspended->'lease');end if;
 if v is distinct from c.current then c.version:=c.version+1;end if;
 update public.tv_broadcast_channel set current=v,suspended=c.suspended,version=c.version,updated_at=t,last_error=c.last_error where id;
 return jsonb_build_object('server_time',t,'version',c.version,'control',c.control,'current',v-'lease','settings',s);
end $$;

create function public.rpc_tv_broadcast_device(p_token text,p_action text,p jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare d public.tv_broadcast_devices;v jsonb;batch jsonb;chosen jsonb;old timestamptz;h public.tv_broadcast_history;
begin
 perform private.tv_editorial_lock();
 if length(p_token)<>64 or octet_length(p::text)>4000 then raise exception 'device_forbidden';end if;
 select * into d from public.tv_broadcast_devices where token_hash=encode(extensions.digest(p_token,'sha256'),'hex') and revoked_at is null and expires_at>now() and exists(select 1 from public.profiles where id=created_by and status='active' and role in ('admin','owner')) for update;
 if not found then raise exception 'device_forbidden';end if;
 if p_action='replays' then
 batch:=coalesce(public.tv_office_replays(d.created_by),'[]'::jsonb);
 if nullif(p->>'frame_id','') is not null then
 if not exists(select 1 from public.tv_broadcast_channel where id and current->>'kind'='replay' and current->>'id'=p->>'frame_id') then raise exception 'frame_unavailable';end if;
 if d.replay_slot::text=p->>'frame_id' then select x into chosen from jsonb_array_elements(batch) x where x->>'id'=d.replay_id;
 else
 select x into chosen from jsonb_array_elements(batch) x where not (x->>'id'=any(d.replay_seen)) limit 1;
 if chosen is not null then update public.tv_broadcast_devices set replay_slot=(p->>'frame_id')::uuid,replay_id=chosen->>'id',replay_seen=(array_append(d.replay_seen,chosen->>'id'))[greatest(1,cardinality(d.replay_seen)-98):] where id=d.id;end if;
 end if;
 return jsonb_build_object('version',1,'replays',case when chosen is null then '[]'::jsonb else jsonb_build_array(chosen) end);
 end if;
 return jsonb_build_object('version',1,'replays',batch);
 elsif p_action='stats' then
 update public.tv_broadcast_devices set last_stats_at=now() where id=d.id;
 v:=public.tv_stats_participants_v2(d.created_by);
 return public.tv_stats_snapshot_v2()||jsonb_build_object('ok',true,'participants',v,'personal_data',v is not null);
 elsif p_action<>'heartbeat' then raise exception 'unknown_action';end if;
 v:=(select current from public.tv_broadcast_channel where id);
 if p->>'current_id'=v->>'id' and (select control='running' from public.tv_broadcast_channel where id) and (v->>'ends_at')::timestamptz>=now() and coalesce((p->>'visible')::boolean,false) then
 insert into public.tv_broadcast_receipts(history_id,device_id,last_seen,seconds) values((v->>'id')::uuid,d.id,now(),0)
 on conflict(history_id,device_id) do update set seconds=public.tv_broadcast_receipts.seconds+case when public.tv_broadcast_receipts.last_seen>now()-interval '20 seconds' then least(15,greatest(0,extract(epoch from now()-public.tv_broadcast_receipts.last_seen))) else 0 end,last_seen=now();
 update public.tv_broadcast_history set result=case when result='reserved' then 'started' else result end where id=(v->>'id')::uuid;
 end if;
 update public.tv_broadcast_devices set last_seen=now(),uptime_seconds=greatest(0,least(31536000,coalesce((p->>'uptime_seconds')::int,0))),client_version=left(p->>'client_version',40),resolution=left(p->>'resolution',30),current_id=nullif(p->>'current_id','')::uuid where id=d.id;
 return private.tv_broadcast_tick();
end $$;
revoke all on function public.rpc_tv_broadcast_device(text,text,jsonb) from public,anon,authenticated;grant execute on function public.rpc_tv_broadcast_device(text,text,jsonb) to service_role;

create function public.rpc_tv_broadcast(p_action text,p jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare actor public.profiles;c public.tv_broadcast_channel;q jsonb;v jsonb;token text;did uuid;cmd text;s jsonb;key text;n int;
begin
 actor:=private.require_staff('admin');perform private.tv_editorial_lock();
 if octet_length(p::text)>16000 then raise exception 'payload_too_large';end if;
 select * into c from public.tv_broadcast_channel where id for update;
 if p_action='list' then return jsonb_build_object('channel',(to_jsonb(c)-'owner_id')||jsonb_build_object('current',c.current-'lease','suspended',c.suspended-'lease'),'devices',(select coalesce(jsonb_agg(to_jsonb(d)-'token_hash'-'created_by'-'replay_seen'-'replay_slot'-'replay_id'),'[]') from public.tv_broadcast_devices d),
 'history',(select coalesce(jsonb_agg(x),'[]') from(select h.*,(select j.snapshot->'model'->>'name' from public.tv_ai_generation_jobs j join public.tv_editorial_plans r on r.generation_id=j.id where r.id=h.plan_id) as model_name,private.tv_editorial_plan_cost(h.plan_id) as cost from public.tv_broadcast_history h order by started_at desc limit 100)x),
 'ready',(select count(*) from public.tv_editorial_plans where status='ready' and not dry_run),'reserves',(select count(*) from public.tv_universe_nodes n where data->>'editorial_kind'='fallback' and status='active' and approval='approved' and not exists(select 1 from public.tv_editorial_plans r where r.topic_id=n.id and not r.dry_run and r.status not in ('cancelled','rejected','expired','failed') and r.created_at>now()-make_interval(mins=>coalesce((n.data->>'cooldown_minutes')::int,43200)))),
 'monitor',jsonb_build_object('unknown',(select count(*) from public.tv_broadcast_history where result='unknown'),'ack_errors',(select count(*) from public.tv_broadcast_history where error='ack_failed'),'expired_leases',(select count(*) from public.tv_editorial_plans where status='scheduled' and broadcast_until<now())), 'server_time',now());end if;
 if exists(select 1 from public.tv_broadcast_audit where id=(p->>'request_key')::uuid) then return jsonb_build_object('replayed',true);end if;
 if nullif(p->>'request_key','') is null then raise exception 'request_key_required';end if;
 if (p->>'version')::bigint is distinct from c.version then raise exception 'version_conflict';end if;
 if p_action='device_create' then
 token:=encode(extensions.gen_random_bytes(32),'hex');insert into public.tv_broadcast_devices(name,token_hash,created_by) values(p->>'name',encode(extensions.digest(token,'sha256'),'hex'),actor.id) returning id into did;
 q:=jsonb_build_object('id',did,'token',token,'expires_days',30);
 elsif p_action='device_revoke' then update public.tv_broadcast_devices set revoked_at=now() where id=(p->>'id')::uuid;
 elsif p_action='settings' then
 s:=c.settings||p->'settings';if s is null or jsonb_typeof(p->'settings')<>'object' then raise exception 'invalid_settings';end if;
 foreach key in array array['news_min','news_max','dashboard_min','dashboard_max','page_seconds','breaking_seconds','special_seconds','replay_seconds','intro_seconds','blink_min','blink_max','reaction_min','reaction_max','pose_min','pose_max','ticker_seconds','event_age','event_gap','event_min'] loop
 n:=(s->>key)::int;if n is null or n<1 or n>100000000 then raise exception 'invalid_settings';end if;end loop;
 if (s->>'news_min')::int<600 or (s->>'news_max')::int>900 or (s->>'news_min')::int>(s->>'news_max')::int or (s->>'dashboard_min')::int<480 or (s->>'dashboard_max')::int>720 or (s->>'dashboard_min')::int>(s->>'dashboard_max')::int or (s->>'page_seconds')::int not between 120 and 300 or (s->>'breaking_seconds')::int not between 60 and 120 or (s->>'special_seconds')::int not between 180 and 300 or (s->>'intro_seconds')::int not between 10 and 20 or (s->>'starts')::time>=(s->>'ends')::time or jsonb_array_length(s->'weekdays') not between 1 and 7 then raise exception 'invalid_settings';end if;
 if s->>'starts' is null or s->>'ends' is null or jsonb_typeof(s->'breaking_enabled')<>'boolean' or jsonb_typeof(s->'outside_breaking')<>'boolean' or jsonb_typeof(s->'replay_enabled')<>'boolean' or exists(select 1 from jsonb_each(s->'exceptions') x where x.key !~ '^20[0-9]{2}-[01][0-9]-[0-3][0-9]$' or jsonb_typeof(x.value)<>'boolean') then raise exception 'invalid_settings';end if;
 if (s->>'replay_seconds')::int not between 30 and 300 then raise exception 'invalid_settings';end if;
 if (s->>'blink_min')::int>(s->>'blink_max')::int or (s->>'blink_min')::int<3 or (s->>'blink_max')::int>8 or (s->>'pose_min')::int<30 or (s->>'pose_max')::int>90 or (s->>'pose_min')::int>(s->>'pose_max')::int or (s->>'reaction_min')::int<60 or (s->>'reaction_max')::int>180 or (s->>'reaction_min')::int>(s->>'reaction_max')::int or not (s->'weekdays' <@ '[1,2,3,4,5,6,7]'::jsonb) or jsonb_typeof(s->'exceptions')<>'object' then raise exception 'invalid_settings';end if;
 perform private.tv_broadcast_window(s,now());update public.tv_broadcast_channel set settings=s where id;
 elsif p_action='command' then
 cmd:=p->>'command';v:=c.current;
 if cmd='enable_free' then perform private.require_staff('owner');
 update public.tv_broadcast_channel set enabled=true,free_enabled=true,owner_id=actor.id,control='running',manual_until=now()+interval '30 minutes',current=jsonb_set(private.tv_broadcast_dashboard(c.settings,now()),'{ends_at}',to_jsonb(now())),suspended=null where id;
 -- Editorial automatic publication and all AI budgets remain unchanged (off/zero).
 elsif cmd in ('stop','maintenance') then
 perform private.tv_broadcast_finish(v,now(),true);perform private.tv_broadcast_finish(c.suspended,now(),true);
 update public.tv_broadcast_channel set control=case when cmd='stop' then 'stopped' else 'maintenance' end,current=null,suspended=null where id;
 elsif cmd='pause' and c.control='running' then
 update public.tv_broadcast_receipts set last_seen='-infinity' where history_id=(v->>'id')::uuid;
 update public.tv_broadcast_channel set control='paused',current=private.tv_broadcast_hold(v,c.settings,now()) where id;
 elsif cmd='next' then
 if not c.enabled then raise exception 'free_mode_required';end if;
 perform private.tv_broadcast_finish(v,now(),true);perform private.tv_broadcast_finish(c.suspended,now(),true);
 update public.tv_broadcast_channel set control='running',manual_until=now()+interval '30 minutes',current=jsonb_set(private.tv_broadcast_dashboard(c.settings,now()),'{ends_at}',to_jsonb(now())),suspended=null where id;
 perform private.tv_broadcast_tick();
 elsif cmd in ('resume','start') then
 update public.tv_broadcast_channel set control='running',manual_until=case when cmd='start' then now()+interval '30 minutes' else c.manual_until end,current=case when c.control='paused' then v||jsonb_build_object('ends_at',now()+make_interval(secs=>(v->>'remaining')::int),'segment_started_at',now()) else v end where id;
 elsif cmd in ('dashboard','skip') then
 perform private.tv_broadcast_finish(v,now(),true);perform private.tv_broadcast_finish(c.suspended,now(),true);
 update public.tv_broadcast_channel set current=private.tv_broadcast_dashboard(c.settings,now()),suspended=null where id;
 elsif cmd='extend' then
 if v is null or (p->>'seconds')::int not between 1 and 900 or (v->>'duration')::int+(p->>'seconds')::int>3600 then raise exception 'invalid_extension';end if;
 update public.tv_broadcast_channel set current=v||jsonb_build_object('ends_at',(v->>'ends_at')::timestamptz+make_interval(secs=>(p->>'seconds')::int),'duration',(v->>'duration')::int+(p->>'seconds')::int) where id;
 update public.tv_broadcast_history set duration_seconds=duration_seconds+(p->>'seconds')::int where id=(v->>'id')::uuid;
 elsif cmd in ('news','special') then
 if not c.enabled or c.control<>'running' then raise exception 'broadcast_disabled';end if;
 n:=case when cmd='news' then private.tv_broadcast_duration(c.settings,'news') else (c.settings->>'special_seconds')::int end;
 q:=public.rpc_tv_editorial_broadcast('reserve',jsonb_build_object('audience','public','plan_id',p->>'plan_id','hold_seconds',n));
 if q->>'id' is null then raise exception 'plan_unavailable';end if;
 perform private.tv_broadcast_finish(v,now(),true);perform private.tv_broadcast_finish(c.suspended,now(),true);
 v:=jsonb_build_object('id',gen_random_uuid(),'kind',cmd,'duration',n,'started_at',now(),'ends_at',now()+make_interval(secs=>n),'intro_until',now()+make_interval(secs=>(c.settings->>'intro_seconds')::int),'script',q->'script','lease',q);
 insert into public.tv_broadcast_history(id,kind,plan_id,source,started_at,duration_seconds) values((v->>'id')::uuid,cmd,(q->>'id')::uuid,'editorial_manual',now(),n);
 update public.tv_broadcast_channel set current=v,suspended=null where id;
 elsif cmd='breaking_off' then update public.tv_broadcast_channel set settings=jsonb_set(settings,'{breaking_enabled}','false') where id;
 else raise exception 'unknown_command';end if;
 else raise exception 'unknown_action';end if;
 insert into public.tv_broadcast_audit(id,actor_id,action,details) values((p->>'request_key')::uuid,actor.id,p_action,jsonb_build_object('command',cmd,'device_id',did));
 update public.tv_broadcast_channel set version=version+1,updated_at=now() where id;
 return coalesce(q,'{"ok":true}');
end $$;
revoke all on function public.rpc_tv_broadcast(text,jsonb) from public,anon;grant execute on function public.rpc_tv_broadcast(text,jsonb) to authenticated;
revoke all on function private.tv_broadcast_window(jsonb,timestamptz),private.tv_broadcast_duration(jsonb,text),private.tv_broadcast_safe(uuid),private.tv_broadcast_finish(jsonb,timestamptz,boolean),private.tv_broadcast_dashboard(jsonb,timestamptz),private.tv_broadcast_tick(timestamptz) from public,anon,authenticated;
grant execute on function private.tv_broadcast_tick(timestamptz) to service_role;
create function public.rpc_tv_broadcast_snapshot() returns jsonb language sql security definer set search_path='' as $$select private.tv_broadcast_tick()$$;
revoke all on function public.rpc_tv_broadcast_snapshot() from public,anon,authenticated;grant execute on function public.rpc_tv_broadcast_snapshot() to service_role;
-- Server keeps advancing even with no admin tab. No AI invocation is made here.
select cron.schedule('luzbet-tv-broadcast','* * * * *','select private.tv_broadcast_tick();');
-- Existing login authorizes automatic, least-privilege TV enrollment. No tokens to copy.
alter table public.tv_broadcast_devices add column bound_user uuid references public.profiles,
 add column installation_id uuid,add column auth_session_id uuid;
create unique index tv_broadcast_device_installation on public.tv_broadcast_devices(bound_user,installation_id) where bound_user is not null;
create function private.tv_broadcast_session_live(s uuid,u uuid) returns boolean language sql stable security definer set search_path='' as $$
 select s is not null and exists(select 1 from auth.sessions where id=s and user_id=u and (not_after is null or not_after>now()))
$$;
revoke all on function private.tv_broadcast_session_live(uuid,uuid) from public,anon,authenticated;
create function public.rpc_tv_broadcast_connect(p_installation uuid,p_token text default null) returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare actor public.profiles;d public.tv_broadcast_devices;sid uuid;token text;
begin
 actor:=private.caller();
 if actor.role in ('admin','owner') then perform private.require_staff('admin');
 elsif not exists(select 1 from public.tv_office_viewers where user_id=actor.id and enabled) then raise exception 'office_forbidden' using errcode='42501';end if;
 sid:=nullif(auth.jwt()->>'session_id','')::uuid;
 if not private.tv_broadcast_session_live(sid,actor.id) or p_installation is null then raise exception 'not_authenticated' using errcode='28000';end if;
 perform private.tv_editorial_lock();
 select * into d from public.tv_broadcast_devices where bound_user=actor.id and installation_id=p_installation for update;
 if d.revoked_at is not null then raise exception 'device_revoked' using errcode='42501';end if;
 if d.id is null then
 if (select count(*) from public.tv_broadcast_devices where bound_user=actor.id and revoked_at is null and expires_at>now())>=10 then raise exception 'device_limit';end if;
 token:=encode(extensions.gen_random_bytes(32),'hex');
 insert into public.tv_broadcast_devices(name,token_hash,created_by,bound_user,installation_id,auth_session_id)
 values('Офисный телевизор',encode(extensions.digest(token,'sha256'),'hex'),actor.id,actor.id,p_installation,sid) returning * into d;
 else
 if p_token is not null and d.token_hash=encode(extensions.digest(p_token,'sha256'),'hex') and d.auth_session_id=sid and d.expires_at>now() then token:=p_token;
 else token:=encode(extensions.gen_random_bytes(32),'hex');update public.tv_broadcast_devices set token_hash=encode(extensions.digest(token,'sha256'),'hex'),auth_session_id=sid,expires_at=now()+interval '30 days' where id=d.id returning * into d;end if;
 end if;
 return jsonb_build_object('token',token,'device_id',d.id,'expires_at',d.expires_at);
end $$;
revoke all on function public.rpc_tv_broadcast_connect(uuid,text) from public,anon;
grant execute on function public.rpc_tv_broadcast_connect(uuid,text) to authenticated;
-- New enrolled devices remain linked to current office permissions and the original Auth session.
do $$declare src text;begin
 src:=pg_get_functiondef('public.rpc_tv_broadcast_device(text,text,jsonb)'::regprocedure);
 src:=replace(src,$needle$and exists(select 1 from public.profiles where id=created_by and status='active' and role in ('admin','owner'))$needle$,
 $replacement$and exists(select 1 from public.profiles pr where pr.id=created_by and pr.status='active' and
 ((bound_user is null and pr.role in ('admin','owner')) or (bound_user=pr.id and private.tv_broadcast_session_live(auth_session_id,pr.id) and (pr.role in ('admin','owner') or exists(select 1 from public.tv_office_viewers ov where ov.user_id=pr.id and ov.enabled)))))$replacement$);
 execute src;
end $$;
