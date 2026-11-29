-- Allocate the next statistics cursor before updating the channel row itself.
-- PostgreSQL forbids a function from updating that same tuple inside its UPDATE expression.
do $$declare src text;begin
 src:=pg_get_functiondef('public.rpc_tv_broadcast(text,jsonb)'::regprocedure);
 src:=replace(src,$q$update public.tv_broadcast_channel set enabled=true$q$,$q$perform private.tv_broadcast_finish(v,now(),true);perform private.tv_broadcast_finish(c.suspended,now(),true);
 v:=jsonb_set(private.tv_broadcast_dashboard(c.settings,now()),'{ends_at}',to_jsonb(now()));
 update public.tv_broadcast_channel set enabled=true$q$);
 src:=replace(src,$q$update public.tv_broadcast_channel set control='running',manual_until=now()+interval '30 minutes',current=jsonb_set$q$,$q$v:=jsonb_set(private.tv_broadcast_dashboard(c.settings,now()),'{ends_at}',to_jsonb(now()));
 update public.tv_broadcast_channel set control='running',manual_until=now()+interval '30 minutes',current=jsonb_set$q$);
 src:=replace(src,$q$current=jsonb_set(private.tv_broadcast_dashboard(c.settings,now()),'{ends_at}',to_jsonb(now()))$q$,'current=v');
 src:=replace(src,$q$update public.tv_broadcast_channel set current=private.tv_broadcast_dashboard(c.settings,now()),suspended=null$q$,$q$v:=private.tv_broadcast_dashboard(c.settings,now());
 update public.tv_broadcast_channel set current=v,suspended=null$q$);
 src:=replace(src,$q$if not c.enabled then raise exception 'free_mode_required';end if;
 update public.tv_broadcast_channel set control='running',manual_until=case$q$,$q$if not c.enabled then raise exception 'free_mode_required';end if;
 if v is null then v:=jsonb_set(private.tv_broadcast_dashboard(c.settings,now()),'{ends_at}',to_jsonb(now()));end if;
 update public.tv_broadcast_channel set control='running',manual_until=case$q$);
 src:=replace(src,$q$coalesce(v,jsonb_set(private.tv_broadcast_dashboard(c.settings,now()),'{ends_at}',to_jsonb(now())))$q$,'v');
 execute src;
end $$;
