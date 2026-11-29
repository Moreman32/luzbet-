do $patch$
declare src text;
begin
 src:=pg_get_functiondef('private.tv_ai_valid_script(jsonb,jsonb)'::regprocedure);
 src:=replace(src,'jsonb_object_keys(s) k where k not in','jsonb_object_keys(s) key_name where key_name not in');
 src:=replace(src,'jsonb_object_keys(x) k where k not in','jsonb_object_keys(x) key_name where key_name not in');execute src;
end $patch$;
