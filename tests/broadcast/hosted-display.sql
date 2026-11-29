begin;
do $$declare actor uuid;v jsonb;r jsonb;before_page int;n int;s jsonb;begin
 select id into actor from public.profiles where role='owner' and status='active' limit 1;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',actor,'aal','aal2')::text,true);
 perform public.rpc_tv_broadcast('command',jsonb_build_object('command','enable_free','version',(select version from public.tv_broadcast_channel where id),'request_key',gen_random_uuid()));
 perform public.rpc_tv_broadcast('command',jsonb_build_object('command','dashboard','version',(select version from public.tv_broadcast_channel where id),'request_key',gen_random_uuid()));
 update public.tv_broadcast_channel set settings=jsonb_set(settings,'{weekdays}','[]');
 v:=(select current from public.tv_broadcast_channel where id);r:=public.rpc_tv_broadcast_snapshot();
 if r->'current'->>'id'<>v->>'id' then raise exception 'after-hours statistics ended early';end if;
 select settings into s from public.tv_broadcast_channel where id;
 for n in 1..10 loop
 select dashboard_cursor into before_page from public.tv_broadcast_channel where id;
 v:=private.tv_broadcast_dashboard(s,now());
 if (v->>'page')::int<>before_page or (v->>'page_seconds')::int not between 120 and 300 or (v->>'duration')::int not between 480 and 720 then raise exception 'dashboard timing/continuation';end if;
 end loop;
end $$;
rollback;
