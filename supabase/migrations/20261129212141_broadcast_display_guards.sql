-- Keep the statistical hold during an explicitly started after-hours free broadcast.
-- Morning transition is governed by the real work window, not its temporary manual override.
do $$declare src text;begin
 src:=pg_get_functiondef('private.tv_broadcast_tick(timestamp with time zone)'::regprocedure);
 src:=replace(src,$q$if v->>'kind'='dashboard' and iswork and not private.tv_broadcast_window$q$,$q$if v->>'kind'='dashboard' and private.tv_broadcast_window(s,t) and not private.tv_broadcast_window$q$);execute src;
 src:=pg_get_functiondef('public.rpc_tv_broadcast(text,jsonb)'::regprocedure);
 src:=replace(src,$q$to_jsonb(d)-'token_hash'-'created_by'$q$,$q$to_jsonb(d)-'token_hash'-'created_by'-'bound_user'-'installation_id'-'auth_session_id'$q$);execute src;
end $$;
