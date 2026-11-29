-- Small follow-up: active trusted sessions renew silently; start after stop is immediate.
do $$declare src text;begin
 src:=pg_get_functiondef('public.rpc_tv_broadcast_device(text,text,jsonb)'::regprocedure);
 src:=replace(src,'set last_seen=now(),uptime_seconds=', 'set last_seen=now(),expires_at=case when bound_user is not null then now()+interval ''30 days'' else expires_at end,uptime_seconds=');execute src;
 src:=pg_get_functiondef('public.rpc_tv_broadcast(text,jsonb)'::regprocedure);
 src:=replace(src,$q$elsif cmd in ('resume','start') then$q$,$q$elsif cmd in ('resume','start') then
 if not c.enabled then raise exception 'free_mode_required';end if;$q$);
 src:=replace(src,$q$else v end where id;$q$,$q$else coalesce(v,jsonb_set(private.tv_broadcast_dashboard(c.settings,now()),'{ends_at}',to_jsonb(now()))) end where id;$q$);
 execute src;
end $$;
