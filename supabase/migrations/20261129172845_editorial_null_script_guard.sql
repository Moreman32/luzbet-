do $patch$
declare src text;
begin
 src:=pg_get_functiondef('private.tv_ai_valid_script(jsonb,jsonb)'::regprocedure);
 src:=replace(src,E'\nbegin\n',E'\nbegin\n if s is null or jsonb_typeof(s) is distinct from ''object'' then return false;end if;\n');execute src;
end $patch$;
