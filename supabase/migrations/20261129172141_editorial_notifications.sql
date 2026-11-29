alter table public.tv_editorial_settings add column notification_types text[] not null default '{budget,model,preparation,provider_error,unknown_billing,needs_review,queue_stuck,collector_stale}',add column notification_interval_minutes int not null default 60 check(notification_interval_minutes between 15 and 1440);
create or replace function private.tv_editorial_notice(k text,msg text) returns void language plpgsql security definer set search_path='' as $$
declare c public.tv_editorial_settings;b timestamptz;
begin
 select * into c from public.tv_editorial_settings where id;if not k=any(c.notification_types) then return;end if;
 b:=to_timestamp(floor(extract(epoch from now())/(60*c.notification_interval_minutes))*(60*c.notification_interval_minutes));
 insert into public.tv_editorial_notices(kind,bucket_at,summary) values(k,b,left(msg,300)) on conflict(kind,bucket_at) do update set count=public.tv_editorial_notices.count+1;
end $$;
do $patch$
declare src text;
begin
 src:=pg_get_functiondef('public.rpc_tv_editorial(text,jsonb)'::regprocedure);
 src:=replace(src,$q$elsif p_action='notice_ack' then$q$,$q$elsif p_action='notification_settings' then
 if not array(select jsonb_array_elements_text(p->'types'))<@array['budget','model','preparation','provider_error','unknown_billing','needs_review','queue_stuck','collector_stale'] then raise exception 'invalid_notifications';end if;
 update public.tv_editorial_settings set notification_types=array(select jsonb_array_elements_text(p->'types')),notification_interval_minutes=(p->>'interval_minutes')::int where id;
 elsif p_action='notice_ack' then$q$);execute src;
 src:=pg_get_functiondef('public.rpc_tv_editorial_worker(text,jsonb)'::regprocedure);
 src:=replace(src,$q$if c.mode='disabled' or$q$,$q$
 if exists(select 1 from public.tv_editorial_plans where status in ('queued','generating') and created_at<now()-interval '5 minutes') then perform private.tv_editorial_notice('queue_stuck','Редакционные задания ждут дольше пяти минут. Проверьте очередь и leases.');end if;
 if exists(select 1 from jsonb_array_elements(public.tv_collector_health()->'collectors') x where coalesce(x->>'last_status','')='failed' or nullif(x->>'last_end','')::timestamptz<now()-interval '30 minutes') then perform private.tv_editorial_notice('collector_stale','Сборщик TV завершился ошибкой или давно не завершался успешно.');end if;
 if c.mode='disabled' or$q$);execute src;
end $patch$;
