-- Query the existing Universe audit by prompt; do not create a second prompt registry.
create function public.rpc_tv_ai_prompt_history(p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform private.require_staff('admin');
 return jsonb_build_object('audit',(select coalesce(jsonb_agg(q order by id desc),'[]') from (select * from public.tv_universe_audit where table_name='tv_universe_nodes' and entity_id=p->>'id' order by id desc limit 100 offset greatest(0,least(100000,coalesce((p->>'offset')::int,0)))) q));
end $$;
revoke all on function public.rpc_tv_ai_prompt_history(jsonb) from public,anon;
grant execute on function public.rpc_tv_ai_prompt_history(jsonb) to authenticated;

create function public.rpc_tv_ai_reconcile(p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor public.profiles;j public.tv_ai_generation_jobs;amount numeric;
begin
 actor:=private.require_staff('owner');perform pg_advisory_xact_lock(2911202610::bigint);
 select * into j from public.tv_ai_generation_jobs where id=(p->>'id')::uuid for update;
 if j.id is null or j.status<>'unknown' then raise exception 'reconcile_unavailable';end if;
 amount:=(p->>'amount')::numeric;
 if amount is null or amount<0 or length(btrim(coalesce(p->>'evidence','')))<10 or length(p->>'evidence')>1000 then raise exception 'billing_evidence_required';end if;
 update public.tv_ai_generation_jobs set cost=amount,reserved=0,cost_status='owner_reconciled',status='failed',error='Списание сверено владельцем; автоматического повтора не было.' where id=j.id;
 insert into public.tv_ai_audit(actor_id,action,entity_id,details) values(actor.id,'reconcile',j.id,jsonb_build_object('amount',amount,'evidence',p->>'evidence','previous_reserve',j.reserved));
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.rpc_tv_ai_reconcile(jsonb) from public,anon;
grant execute on function public.rpc_tv_ai_reconcile(jsonb) to authenticated;

create or replace function private.tv_ai_valid_script(s jsonb,snap jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare k text;x jsonb;section text;
begin
 if jsonb_typeof(s)<>'object' or s->>'schema_version'<>'1' or s->>'fiction'<>'true' or s->>'audience'<>coalesce(snap->'context'->>'audience','public') or s->>'audience' not in ('office','public') then return false;end if;
 if length(s->>'headline') not between 1 and 100 or length(s->>'body') not between 1 and 2400 or length(s->>'summary') not between 1 and 500 or length(s->>'subtitle')>160 or length(s->>'ticker') not between 1 and 160 then return false;end if;
 if (s->>'duration_seconds')::int not between 20 and 600 or (s->>'priority')::int not between 0 and 10 then return false;end if;
 if s::text ~* '<|javascript:|https?://|data:|assets/' then return false;end if;
 if not private.tv_universe_valid_format(jsonb_build_object('program',s->>'program','pose',s->>'pose','studio',s->>'studio','duration_seconds',s->'duration_seconds')) then return false;end if;
 if s->>'intro' not in ('news','times','finance','science','weather','investigation','court','shopping','awards','sport','evening','breaking-news','night','technical-break','luzbet-tv') or s->>'emotion' not in ('neutral','surprised','ironic','serious') then return false;end if;
 foreach k in array array['schema_version','headline','subtitle','summary','body','segments','ticker','duration_seconds','program','studio','pose','emotion','intro','characters','employee_mentions','fact_ids','event_ids','fiction','priority','audience'] loop if not s?k then return false;end if;end loop;
 foreach k in array array['headline','subtitle','summary','body','ticker','program','studio','pose','emotion','intro','audience'] loop if jsonb_typeof(s->k)<>'string' then return false;end if;end loop;
 foreach k in array array['characters','employee_mentions','fact_ids','event_ids'] loop
 if jsonb_typeof(s->k)<>'array' or jsonb_array_length(s->k)>20 then return false;end if;
 section:=case k when 'characters' then 'characters' when 'employee_mentions' then 'employees' when 'fact_ids' then 'facts' else 'event_facts' end;
 if exists(select 1 from jsonb_array_elements(s->k) a where jsonb_typeof(a)<>'string' or not exists(select 1 from jsonb_array_elements(coalesce(snap->'context'->section,'[]')) b where b->>'id'=a#>>'{}')) then return false;end if;
 end loop;
 if jsonb_typeof(s->'segments')<>'array' or jsonb_array_length(s->'segments') not between 1 and 30 then return false;end if;
 for x in select value from jsonb_array_elements(s->'segments') loop
 if jsonb_typeof(x->'text')<>'string' or jsonb_typeof(x->'fact_ids')<>'array' then return false;end if;
 if exists(select 1 from jsonb_array_elements_text(x->'fact_ids') a where not exists(select 1 from jsonb_array_elements(coalesce(snap->'context'->'facts','[]')) b where b->>'id'=a)) then return false;end if;
 end loop;
 if (select string_agg(value->>'text',E'\n' order by ordinality) from jsonb_array_elements(s->'segments') with ordinality)<>s->>'body' then return false;end if;
 return true;
 exception when others then return false;
end $$;
