-- Older round IDs keep their original table for replay.
update public.game_rule_versions set is_current=false where id='radar_v1' and is_current;
insert into public.game_rule_versions(id,game_slug,version,is_current,rules)
select 'radar_v2','radar',2,true,jsonb_set(rules,'{pay100}',(rules->'pay100')||
 '{"3":[7,51,180,482],"5":[2,31,93,196],"6":[7,20,85,138],"7":[6,8,73,113]}'::jsonb)
from public.game_rule_versions where id='radar_v1';

-- Only widen the radar input range. Settlement uses the current server table.
do $$
declare src text:=pg_get_functiondef('public.rpc_polar_play(text,bigint,integer[],text)'::regprocedure);
begin
 if position('p_plan[2] not in (1,2,4)' in src)=0 then raise exception 'Unexpected radar validator'; end if;
 execute replace(src,'p_plan[2] not in (1,2,4)','p_plan[2] not between 1 and 7');
end $$;
update public.achievements set description='Испытать любые три разные ширины луча в «Радаре».' where id='radar_width';
