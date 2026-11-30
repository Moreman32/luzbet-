do $patch$
declare src text;
begin
 src:=pg_get_functiondef('private.tv_broadcast_safe(uuid)'::regprocedure);
 if position('length(j.script->>''headline'')<=90' in src)=0 then raise exception 'broadcast_guard_changed';end if;
 src:=replace(src,'length(j.script->>''headline'')<=90','length(j.script->>''headline'')<=65');
 src:=replace(src,'length(j.script->>''body'')<=420','length(j.script->>''body'')<=250');
 execute src;
 src:=pg_get_functiondef('private.tv_editorial_fallback(uuid,jsonb)'::regprocedure);
 if position('and (nullif(p->>''fallback_id'','''')' in src)=0 then raise exception 'fallback_guard_changed';end if;
 src:=replace(src,'and (nullif(p->>''fallback_id'','''')','and length(x.data->''script''->>''headline'')<=65 and length(x.data->''script''->>''body'')<=250
 and (nullif(p->>''fallback_id'','''')');
 execute src;
end $patch$;
