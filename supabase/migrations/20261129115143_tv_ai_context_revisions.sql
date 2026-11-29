create or replace function private.tv_ai_context(p jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare c jsonb;v jsonb;eid uuid;
begin
 if coalesce(p->>'context_mode','none')='none' then
 c:=jsonb_build_object('version',1,'audience','public','category','absurd','topic',left(coalesce(p->>'topic',''),2000),'restrictions',jsonb_build_array('Только вымысел. Никаких реальных персональных сведений.'),'employees','[]'::jsonb,'facts','[]'::jsonb);
 else
 v:=coalesce(p->'context','{}')||jsonb_build_object('audience','public','topic',left(coalesce(p->'context'->>'topic',p->>'topic'),300),'max_bytes',8000);
 if coalesce((p->>'corporate')::boolean,false) then
 if not (select external_corporate_allowed from public.tv_ai_settings where id) then raise exception 'external_consent_required';end if;
 v:=v||jsonb_build_object('audience','office');
 for eid in select value::uuid from jsonb_array_elements_text(coalesce(v->'employee_ids','[]')) loop
 if not exists(select 1 from public.tv_ai_employee_consent where employee_id=eid and external_allowed) then raise exception 'external_consent_required';end if;
 end loop;
 end if;
 c:=private.tv_universe_context(v);
 -- Independently gate every context item, including rules/format/recent jokes, against explicit export consent.
 if not coalesce((p->>'corporate')::boolean,false) then
 if cardinality(private.tv_universe_detect_mentions(c::text))>0 then raise exception 'personal_context_forbidden';end if;
 else
 for eid in select unnest(private.tv_universe_detect_mentions(c::text)) loop
 if not exists(select 1 from public.tv_ai_employee_consent where employee_id=eid and external_allowed) then raise exception 'external_consent_required';end if;
 end loop;
 end if;
 end if;
 if cardinality(private.tv_universe_detect_mentions(coalesce(p->>'topic','')))>0 then raise exception 'personal_topic_forbidden';end if;
 if c?'restrictions' then c:=jsonb_set(c,'{restrictions}',(select coalesce(jsonb_agg(to_jsonb(replace(value,'Внешняя AI-генерация выключена.','Передача только после отдельного разрешения бюджета и экспорта.'))),'[]') from jsonb_array_elements_text(c->'restrictions')));end if;
 return c;
end $$;


do $patch$
declare source text;needle text:=$needle$if not found then raise exception 'no_script';end if;$needle$;
begin
 source:=pg_get_functiondef('public.rpc_tv_ai_lab(text,jsonb)'::regprocedure);
 if position(needle in source)=0 then raise exception 'revision_guard_patch_missing';end if;
 source:=replace(source,needle,needle||$guard$
 if j.snapshot->'context'->>'audience'='office' and not coalesce((p->>'corporate')::boolean,false) then raise exception 'personal_context_forbidden';end if;
$guard$);
 execute source;
end $patch$;
