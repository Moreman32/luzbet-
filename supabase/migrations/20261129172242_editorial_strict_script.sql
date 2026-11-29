do $patch$
declare src text;
begin
 src:=pg_get_functiondef('private.tv_ai_valid_script(jsonb,jsonb)'::regprocedure);
 src:=replace(src,$q$if jsonb_typeof(s)<>'object'$q$,$q$
 if exists(select 1 from jsonb_object_keys(s) k where k not in ('schema_version','headline','subtitle','summary','body','segments','ticker','duration_seconds','program','studio','pose','emotion','intro','characters','employee_mentions','fact_ids','event_ids','fiction','priority','audience')) then return false;end if;
 if jsonb_typeof(s->'schema_version')<>'number' or jsonb_typeof(s->'fiction')<>'boolean' or jsonb_typeof(s->'duration_seconds')<>'number' or jsonb_typeof(s->'priority')<>'number' then return false;end if;
 if jsonb_typeof(s)<>'object'$q$);
 src:=replace(src,$q$if jsonb_typeof(x->'text')<>'string'$q$,$q$if exists(select 1 from jsonb_object_keys(x) k where k not in ('text','fact_ids')) then return false;end if;
 if jsonb_array_length(x->'fact_ids')>20 then return false;end if;
 if jsonb_typeof(x->'text')<>'string'$q$);execute src;
end $patch$;
