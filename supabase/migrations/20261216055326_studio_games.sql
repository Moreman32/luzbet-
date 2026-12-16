insert into public.game_definitions(slug,name,status,sort_order) values
 ('keno','Кено · Тройка','enabled',70),('coins','Совет директоров','enabled',80);
insert into public.game_rule_versions(id,game_slug,version,is_current,rules) values
 ('keno_v1','keno',1,true,'{"minBet":10,"maxBet":5000,"pay100":[0,40,300,2820]}'),
 ('coins_v1','coins',1,true,'{"minBet":10,"maxBet":5000,"pay100":[776,258,258,776]}');

insert into public.achievements(id,sort,icon,title,description,reward,goal,hidden) values
 ('keno_start',710,'🎟','Счастливый билет','Завершить раунд Кено.',100,1,false),
 ('keno_pair',711,'🎯','Два из ларца','Угадать минимум два номера в Кено.',300,1,false),
 ('keno_three',712,'🎫','Абонемент','Сыграть три раунда Кено.',150,3,false),
 ('coins_start',713,'🪙','Право голоса','Провести заседание Совета директоров.',100,1,false),
 ('coins_win',714,'🏛','Кворум','Угадать число орлов в Совете директоров.',300,1,false),
 ('coins_three',715,'📋','Строка в протоколе','Провести три заседания Совета директоров.',150,3,false);

alter function private.ach_state(uuid) rename to ach_state_before_studio;
create function private.ach_state(p_user uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 with counts as (
 select count(*) filter(where game_slug='keno') k,count(*) filter(where game_slug='coins') c,
 count(*) filter(where game_slug='keno' and (state->>'hits')::int>=2) pairs,
 count(*) filter(where game_slug='coins' and payout>bet_total) wins
 from public.casino_rounds where user_id=p_user and status='finished' and game_slug in ('keno','coins')
 ), data as (select private.ach_state_before_studio(p_user) st,
 jsonb_build_object('keno_start',k,'keno_three',k,'keno_pair',pairs,'coins_start',c,'coins_three',c,'coins_win',wins) p from counts)
 select jsonb_build_object('progress',(st->'progress')||p,'done',(st->'done')||jsonb_build_object('all_games',coalesce((st->'progress'->>'all_games')::int,0)>=10)||
 (select jsonb_object_agg(id,(p->>id)::int>=goal) from public.achievements where p ? id)) from data
$$;
revoke all on function private.ach_state(uuid) from public,anon,authenticated,service_role;

insert into public.egg_catalog(id,title,kind,reward,sort,level,hint,section) values
 ('studio_pi','Пирог на троих','egg',200,201,'easy','Кено. Первые три цифры π без запятой. Порядок не важен.','site'),
 ('studio_sos','Маяк','egg',200,202,'easy','Кено. Три луча таблицы умножения на три.','site'),
 ('studio_fib','Кроличья ферма','egg',200,203,'easy','Кено. Продолжите ряд 1, 1, 2 тремя числами.','site'),
 ('studio_square','Квадратный билет','egg',200,204,'easy','Кено. Возведите 1, 2 и 3 в квадрат.','site'),
 ('studio_binary','Системный администратор','egg',200,205,'easy','Кено. Начните с двойки и дважды удвойте.','site'),
 ('studio_echo','Эхо в зале','egg',200,206,'medium','Совет. Орёл между двумя решками.','site'),
 ('studio_island','Остров','egg',200,207,'medium','Совет. Два орла взяли решку в кольцо.','site'),
 ('studio_silence','Минута тишины','egg',200,208,'medium','Совет. Ни один орёл не прилетел.','site'),
 ('studio_flock','Перелётное совещание','egg',200,209,'medium','Совет. Три орла на одном проводе.','site'),
 ('studio_late','Застрял в лифте','egg',200,210,'medium','Совет. Единственный орёл пришёл последним.','site');

create function public.rpc_studio_play(p_game text,p_bet bigint,p_picks int[],p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me public.profiles; b record; r public.casino_rounds; picks int[]; draws int[];
 pool int[]:=array[1,2,3,4,5,6,7,8,9,10]; i int; hits int; rate int; egg text; prize jsonb;
begin
 me:=private.caller();
 if p_game is null or p_game not in ('keno','coins') or p_picks is null or
 cardinality(p_picks)<>(case when p_game='keno' then 3 else 1 end) then return private.err('invalid_bet'); end if;
 select array_agg(distinct v order by v) into picks from unnest(p_picks) v where v between
 (case when p_game='keno' then 1 else 0 end) and (case when p_game='keno' then 10 else 3 end);
 if cardinality(picks) is distinct from cardinality(p_picks) then return private.err('invalid_bet'); end if;
 select * into b from private.begin_round(me.id,p_game,p_bet,p_idempotency_key,jsonb_build_object('bet',p_bet,'picks',picks),false);
 if b.err is not null then return b.err; end if;
 if b.replayed then return jsonb_build_object('ok',true,'replayed',true,'round',private.round_public(b.r)); end if;
 draws:=private.fair_ints(b.secret,(b.r).client_seed,(b.r).nonce,case when p_game='keno' then array[10,9,8] else array[2,2,2] end);
 if p_game='keno' then
  for i in 1..3 loop
   draws[i]:=pool[draws[i]+1];
   pool:=array_remove(pool,draws[i]);
  end loop;
  select count(*) into hits from unnest(draws) v where v=any(picks);
  rate:=(array[0,40,300,2820])[hits+1];
  egg:=case picks when array[1,3,4] then 'pi' when array[3,6,9] then 'sos' when array[3,5,8] then 'fib'
   when array[1,4,9] then 'square' when array[2,4,8] then 'binary' end;
 else
  hits:=draws[1]+draws[2]+draws[3];
  rate:=case when hits<>picks[1] then 0 when hits in (0,3) then 776 else 258 end;
  egg:=case draws when array[0,1,0] then 'echo' when array[1,0,1] then 'island' when array[0,0,0] then 'silence'
   when array[1,1,1] then 'flock' when array[0,0,1] then 'late' end;
 end if;
 r:=private.finish_round((b.r).id,p_bet*rate/100,jsonb_build_object('picks',picks,'draws',draws,'hits',hits,'multiplier',rate/100.0));
 perform private.add_action(r.id,me.id,'settle',p_idempotency_key,jsonb_build_object('draws',draws,'payout',r.payout));
 if egg is not null then prize:=private.egg_award(me.id,'studio_'||egg,r.id); end if;
 return jsonb_build_object('ok',true,'replayed',false,'round',private.round_public(r),'egg',prize);
end $$;
revoke all on function public.rpc_studio_play(text,bigint,int[],text) from public,anon,service_role;
grant execute on function public.rpc_studio_play(text,bigint,int[],text) to authenticated;

-- Previously earned badges remain in user_achievements.
update public.achievements set goal=10,description='Сыграть во все 10 игр казино.' where id='all_games';
notify pgrst,'reload schema';
