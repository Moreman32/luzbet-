-- Closing the work window must not cut a normal 10–15 minute story short.
-- Finish the current hold, then choose statistics; no new regular story outside the window.
do $$declare src text;begin
 src:=pg_get_functiondef('private.tv_broadcast_tick(timestamp with time zone)'::regprocedure);
 src:=replace(src,$q$if not iswork and v->>'kind' in ('news','special','replay') then perform private.tv_broadcast_finish(v,t,true);v:=null;end if;$q$,'');execute src;
end $$;
