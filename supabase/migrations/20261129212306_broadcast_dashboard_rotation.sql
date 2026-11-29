alter table public.tv_broadcast_channel add column dashboard_cursor int not null default 0;
create or replace function private.tv_broadcast_dashboard(s jsonb,t timestamptz) returns jsonb language plpgsql security definer set search_path='' as $$
declare v jsonb;d int;pages int;page_seconds int;cursor_at int;
begin
 d:=private.tv_broadcast_duration(s,'dashboard');
 pages:=greatest(2,round(d::numeric/(s->>'page_seconds')::int)::int);page_seconds:=ceil(d::numeric/pages)::int;
 select dashboard_cursor into cursor_at from public.tv_broadcast_channel where id for update;
 update public.tv_broadcast_channel set dashboard_cursor=(dashboard_cursor+pages)%100000 where id;
 v:=jsonb_build_object('id',gen_random_uuid(),'kind','dashboard','duration',d,'started_at',t,'ends_at',t+make_interval(secs=>d),'page',cursor_at,'page_offset',0,'page_seconds',page_seconds);
 insert into public.tv_broadcast_history(id,kind,source,started_at,duration_seconds) values((v->>'id')::uuid,'dashboard','statistics',t,d);return v;
end $$;
do $$declare src text;begin
 src:=pg_get_functiondef('private.tv_broadcast_hold(jsonb,jsonb,timestamp with time zone)'::regprocedure);
 src:=replace(src,$q$(s->>'page_seconds')::int$q$,$q$coalesce((v->>'page_seconds')::int,(s->>'page_seconds')::int)$q$);execute src;
end $$;
