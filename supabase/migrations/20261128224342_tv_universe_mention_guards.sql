create function private.tv_universe_detect_mentions(v text) returns uuid[] language sql stable security definer set search_path='' as $$
 select coalesce(array_agg(distinct n.id),'{}') from public.tv_universe_nodes n
 where n.kind='employee' and exists(select 1 from unnest(n.aliases||array[n.name]) a
 where length(private.tv_universe_normalize(a))>=3 and position(' '||private.tv_universe_normalize(a)||' ' in ' '||private.tv_universe_normalize(v)||' ')>0);
$$;
revoke all on function private.tv_universe_detect_mentions(text) from public,anon,authenticated;
create or replace function public.rpc_tv_universe(p_action text,p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor public.profiles;node public.tv_universe_nodes;uid uuid;sid uuid;cfg public.tv_universe_settings;
 v_j text;eid uuid;x jsonb;checks jsonb;oldv int;v_kind text;tm uuid;pid uuid;
begin
 actor:=private.require_staff('admin');
 if octet_length(p::text)>120000 then raise exception 'payload_too_large';end if;
 if p_action in ('check','record_story') then
 p:=jsonb_set(p,'{employee_ids}',to_jsonb(array(select distinct x from unnest(
 array(select value::uuid from jsonb_array_elements_text(coalesce(p->'employee_ids','[]'))) ||
 private.tv_universe_detect_mentions(coalesce(p->>'title','')||' '||coalesce(p->>'summary','')||' '||coalesce((p->'jokes')::text,''))) x)));
 end if;
 if p_action='list' then
 return jsonb_build_object('ok',true,'version',1,'nodes',coalesce((select jsonb_agg(to_jsonb(n)||jsonb_build_object('employee',to_jsonb(e),'team',to_jsonb(t)) order by n.kind,n.name) from public.tv_universe_nodes n left join public.tv_universe_employees e on e.node_id=n.id left join public.tv_universe_teams t on t.node_id=n.id),'[]'),
 'members',(select coalesce(jsonb_agg(to_jsonb(m)),'[]') from public.tv_universe_team_members m),
 'relationships',(select coalesce(jsonb_agg(to_jsonb(r)),'[]') from public.tv_universe_relationships r),
 'weights',(select jsonb_agg(to_jsonb(w) order by category) from public.tv_universe_content_weights w),
 'settings',(select to_jsonb(s) from public.tv_universe_settings s where id),
 'profiles',(select jsonb_agg(jsonb_build_object('id',id,'name',display_name) order by display_name) from public.profiles where status='active'),
 'memory',coalesce((select jsonb_agg(to_jsonb(s)) from(select * from public.tv_universe_story_memory order by used_at desc limit 200) s),'[]'),
 'jokes',coalesce((select jsonb_agg(to_jsonb(j)) from(select * from public.tv_universe_joke_history order by used_at desc limit 200) j),'[]'),
 'mentions',coalesce((select jsonb_agg(jsonb_build_object('employee_id',employee_id,'count',n,'last_used',last_used)) from(select employee_id,count(*) n,max(used_at) last_used from public.tv_universe_mention_history group by employee_id) q),'[]'),
 'events',coalesce((select jsonb_agg(jsonb_build_object('id',id,'kind',kind,'occurred_at',occurred_at)) from(select * from public.tv_events where status<>'dead' order by occurred_at desc limit 60) q),'[]'),
 'editorial_items',coalesce((select jsonb_agg(to_jsonb(q)) from(select id,status,occurred_at,event_ids from public.tv_editorial_items order by occurred_at desc limit 60) q),'[]'));
 elsif p_action='save' then
 uid:=coalesce(nullif(p->>'id','')::uuid,gen_random_uuid());v_kind:=p->>'kind';
 select * into node from public.tv_universe_nodes where id=uid for update;
 if found and (node.version<>coalesce((p->>'version')::int,0) or node.kind<>v_kind) then raise exception 'version_conflict';end if;
 if v_kind='employee' and exists(select 1 from public.tv_universe_nodes n where n.kind='employee' and n.id<>uid and
 (lower(n.name)=lower(btrim(p->>'name')) or lower(p->>'name')=any(select lower(unnest(n.aliases)))
 or exists(select 1 from jsonb_array_elements_text(coalesce(p->'aliases','[]')) a where lower(a)=lower(n.name) or lower(a)=any(select lower(unnest(n.aliases)))))) then raise exception 'duplicate_employee';end if;
 if p->>'visibility'='public_fiction' and cardinality(private.tv_universe_detect_mentions(coalesce(p->>'name','')||' '||coalesce(p->>'body','')||' '||coalesce((p->'data')::text,'')))>0 then raise exception 'personal_public_forbidden';end if;
 if v_kind in ('character','organization','lore','arc') and p->>'classification'<>'fiction' then raise exception 'fiction_required';end if;
 if v_kind='format' and coalesce(p->'data'->>'program','news') not in ('news','times','finance','science','weather','investigation','court','shopping','awards','sport','evening','breaking') then raise exception 'invalid_program';end if;
 insert into public.tv_universe_nodes(id,kind,slug,name,body,aliases,tags,data,classification,visibility,approval,status,source)
 values(uid,v_kind,coalesce(nullif(p->>'slug',''),'node-'||uid),btrim(p->>'name'),coalesce(p->>'body',''),
 array(select jsonb_array_elements_text(coalesce(p->'aliases','[]'))),array(select jsonb_array_elements_text(coalesce(p->'tags','[]'))),coalesce(p->'data','{}'),
 coalesce(p->>'classification','observation'),coalesce(p->>'visibility','restricted'),coalesce(p->>'approval','draft'),coalesce(p->>'status','active'),coalesce(p->>'source','editor'))
 on conflict(id) do update set name=excluded.name,body=excluded.body,aliases=excluded.aliases,tags=excluded.tags,data=excluded.data,
 classification=excluded.classification,visibility=excluded.visibility,approval=excluded.approval,status=excluded.status,source=excluded.source;
 if v_kind='employee' then
 if (coalesce((p->'employee'->>'corporate_allowed')::boolean,false) or coalesce((p->'employee'->>'games_allowed')::boolean,false) or coalesce((p->'employee'->>'mentions_enabled')::boolean,false)) and btrim(coalesce(p->'employee'->>'permission_source',''))='' then raise exception 'permission_source_required';end if;
 insert into public.tv_universe_employees(node_id,profile_id,role,corporate_allowed,games_allowed,mentions_enabled,permission_source)
 values(uid,nullif(p->'employee'->>'profile_id','')::uuid,p->'employee'->>'role',coalesce((p->'employee'->>'corporate_allowed')::boolean,false),coalesce((p->'employee'->>'games_allowed')::boolean,false),coalesce((p->'employee'->>'mentions_enabled')::boolean,false),coalesce(p->'employee'->>'permission_source',''))
 on conflict(node_id) do update set profile_id=excluded.profile_id,role=excluded.role,corporate_allowed=excluded.corporate_allowed,games_allowed=excluded.games_allowed,mentions_enabled=excluded.mentions_enabled,permission_source=excluded.permission_source;
 if p ? 'team_id' and p->'employee'->>'role'='developer' then
 delete from public.tv_universe_team_members where employee_id=uid;
 if nullif(p->>'team_id','') is not null then insert into public.tv_universe_team_members values((p->>'team_id')::uuid,uid,'developer');end if;
 end if;
 elsif v_kind='team' then
 if nullif(p->'team'->>'lead_id','') is not null and not exists(select 1 from public.tv_universe_employees where node_id=(p->'team'->>'lead_id')::uuid and role='lead') then raise exception 'invalid_team_role';end if;
 if nullif(p->'team'->>'pm_id','') is not null and not exists(select 1 from public.tv_universe_employees where node_id=(p->'team'->>'pm_id')::uuid and role='pm') then raise exception 'invalid_team_role';end if;
 insert into public.tv_universe_teams(node_id,lead_id,pm_id) values(uid,nullif(p->'team'->>'lead_id','')::uuid,nullif(p->'team'->>'pm_id','')::uuid)
 on conflict(node_id) do update set lead_id=excluded.lead_id,pm_id=excluded.pm_id;
 -- A team has one canonical lead and PM; membership is kept consistent transactionally.
 delete from public.tv_universe_team_members where team_id=uid and member_role in ('lead','pm');
 insert into public.tv_universe_team_members select uid,lead_id,'lead' from public.tv_universe_teams where node_id=uid and lead_id is not null
 union all select uid,pm_id,'pm' from public.tv_universe_teams where node_id=uid and pm_id is not null
 on conflict(team_id,employee_id) do update set member_role=excluded.member_role;
 end if;
 if p ? 'links' then
 delete from public.tv_universe_relationships where source_id=uid;
 for x in select * from jsonb_array_elements(p->'links') loop
 insert into public.tv_universe_relationships(source_id,target_id,relation) values(uid,(x->>'target_id')::uuid,x->>'relation');end loop;
 end if;
 return jsonb_build_object('ok',true,'id',uid,'version',(select version from public.tv_universe_nodes where id=uid));
 elsif p_action='membership' then
 eid:=(p->>'employee_id')::uuid;tm:=nullif(p->>'team_id','')::uuid;
 select role into v_kind from public.tv_universe_employees where node_id=eid;
 if v_kind<>'developer' then raise exception 'edit_lead_pm_on_team';end if;
 perform 1 from public.tv_universe_employees where node_id=eid for update;
 delete from public.tv_universe_team_members where employee_id=eid;
 if tm is not null then insert into public.tv_universe_team_members values(tm,eid,'developer');end if;
 return jsonb_build_object('ok',true);
 elsif p_action='settings' then
 select version into oldv from public.tv_universe_settings where id for update;
 if oldv<>coalesce((p->>'version')::int,0) then raise exception 'version_conflict';end if;
 if jsonb_array_length(p->'weights')<>(select count(*) from public.tv_universe_content_weights) or
 (select count(distinct w->>'category') from jsonb_array_elements(p->'weights') w)<>jsonb_array_length(p->'weights') or
 exists(select 1 from jsonb_array_elements(p->'weights') w where not exists(select 1 from public.tv_universe_content_weights cw where cw.category=w->>'category')) then raise exception 'invalid_weights';end if;
 if (select coalesce(sum((w->>'weight')::int),0) from jsonb_array_elements(p->'weights') w)<=0 then raise exception 'invalid_weights';end if;
 for x in select * from jsonb_array_elements(p->'weights') loop update public.tv_universe_content_weights set weight=(x->>'weight')::int where category=x->>'category';end loop;
 update public.tv_universe_settings set joke_cooldown_days=(p->>'joke_cooldown_days')::int,mention_window_days=(p->>'mention_window_days')::int,
 mention_limit=(p->>'mention_limit')::int,similarity_threshold=(p->>'similarity_threshold')::numeric,max_context_bytes=(p->>'max_context_bytes')::int where id;
 return jsonb_build_object('ok',true);
 elsif p_action='check' then return private.tv_universe_check(p);
 elsif p_action='context' then return jsonb_build_object('ok',true,'context',private.tv_universe_context(p));
 elsif p_action='record_story' then
 perform pg_advisory_xact_lock(2911202601::bigint);
 select id into sid from public.tv_universe_story_memory where request_key=(p->>'request_key')::uuid;
 if found then return jsonb_build_object('ok',true,'id',sid,'replayed',true);end if;
 checks:=private.tv_universe_check(p);
 if not (checks->>'allowed')::boolean then return jsonb_build_object('ok',false,'error','editorial_restriction','checks',checks);end if;
 if p->>'audience'='public' and jsonb_array_length(coalesce(p->'employee_ids','[]'))>0 then raise exception 'personal_public_forbidden';end if;
 if exists(select 1 from jsonb_array_elements_text(coalesce(p->'jokes','[]')) with ordinality a(t,i),jsonb_array_elements_text(coalesce(p->'jokes','[]')) with ordinality b(t,i) where a.i<b.i and private.tv_universe_similarity(a.t,b.t)>=.7) then raise exception 'duplicate_jokes_in_story';end if;
 insert into public.tv_universe_story_memory(request_key,title,summary,format_id,event_id,editorial_item_id,audience,classification,created_by)
 values((p->>'request_key')::uuid,p->>'title',coalesce(p->>'summary',''),nullif(p->>'format_id','')::uuid,nullif(p->>'event_id','')::bigint,nullif(p->>'editorial_item_id','')::bigint,p->>'audience',coalesce(p->>'classification','fiction'),actor.id) returning id into sid;
 for v_j in select jsonb_array_elements_text(coalesce(p->'jokes','[]')) loop
 insert into public.tv_universe_joke_history(story_id,text,normalized,fingerprint) values(sid,v_j,private.tv_universe_normalize(v_j),md5(private.tv_universe_normalize(v_j)));end loop;
 for eid in select distinct value::uuid from jsonb_array_elements_text(coalesce(p->'employee_ids','[]')) loop
 insert into public.tv_universe_mention_history(story_id,employee_id) values(sid,eid);end loop;
 return jsonb_build_object('ok',true,'id',sid);
 elsif p_action='memory_status' then
 if p->>'type'='story' then update public.tv_universe_story_memory set archived=(p->>'archived')::boolean where id=(p->>'id')::uuid;
 elsif p->>'type'='joke' then update public.tv_universe_joke_history set blocked=(p->>'blocked')::boolean where id=(p->>'id')::uuid;
 else raise exception 'invalid_type';end if;
 return jsonb_build_object('ok',true);
 elsif p_action='audit' then return jsonb_build_object('ok',true,'audit',(select coalesce(jsonb_agg(to_jsonb(a)),'[]') from(select * from public.tv_universe_audit order by id desc limit 100) a));
 else raise exception 'unknown_action';end if;
end $$;
