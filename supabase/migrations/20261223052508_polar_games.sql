insert into public.game_definitions(slug,name,status,sort_order) values
 ('radar','Радар', 'enabled',90), ('polar','Полярная почта','enabled',100);
insert into public.game_rule_versions(id,game_slug,version,is_current,rules) values
 ('radar_v1','radar',1,true,'{"minBet":10,"maxBet":5000,"pay100":{"1":[0,200,700,5564],"2":[0,100,300,808],"4":[0,45,114,299]}}'),
 ('polar_v1','polar',1,true,'{"minBet":10,"maxBet":5000,"pay100":{"1":[0,0,0,161],"2":[0,22,71,230],"3":[0,0,105,340]}}');

create function public.rpc_polar_play(p_game text,p_bet bigint,p_plan int[],p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me public.profiles; b record; r public.casino_rounds;
 draws int[]; mode_id int; hits int; rate int; rates int[]; i int;
begin
 me:=private.caller();
 if p_game is null or p_game not in ('radar','polar') or p_plan is null
    or array_ndims(p_plan) is distinct from 1 or array_lower(p_plan,1)<>1
    or exists(select from unnest(p_plan) n where n is null) then
   return private.err('invalid_bet');
 end if;
 if p_game='radar' then
   if cardinality(p_plan)<>2 or p_plan[1] not between 0 and 7 or p_plan[2] not in (1,2,4)
     then return private.err('invalid_bet'); end if;
   mode_id:=p_plan[2];
 else
   if cardinality(p_plan)<>3 or exists(select from unnest(p_plan) n where n not between 0 and 4)
     then return private.err('invalid_bet'); end if;
   select count(distinct n) into mode_id from unnest(p_plan) n;
 end if;
 select * into b from private.begin_round(me.id,p_game,p_bet,p_idempotency_key,
   jsonb_build_object('game',p_game,'bet',p_bet,'plan',p_plan),p_game='polar');
 if b.err is not null then return b.err; end if;
 if b.replayed then return jsonb_build_object('ok',true,'replayed',true,'round',private.round_public(b.r)); end if;
 if p_game='radar' then
   draws:=private.fair_ints(b.secret,(b.r).client_seed,(b.r).nonce,array[8,8,8]);
   select count(*) into hits from unnest(draws) n where (n+8-p_plan[1])%8<mode_id;
 else
   draws:=private.fair_ints(b.secret,(b.r).client_seed,(b.r).nonce,array[5,4]);
   -- Publish all conditional prices, never the second draw.
   for i in 0..4 loop
     select count(*) into hits from unnest(p_plan) n where n<>draws[1] and n<>i;
     rates:=array_append(rates,case when i<>draws[1] then (b.rules->'pay100'->(mode_id::text)->>hits)::int end);
   end loop;
   select count(*) into hits from unnest(p_plan) n where n<>draws[1];
   if hits>0 then
     update public.casino_rounds set state=jsonb_build_object('plan',p_plan,'draws',array[draws[1]],'rates',rates,'hits',hits)
       where id=(b.r).id returning * into r;
     perform private.add_action(r.id,me.id,'start',p_idempotency_key,r.state);
     return jsonb_build_object('ok',true,'replayed',false,'round',private.round_public(r));
   end if;
   draws:=array[draws[1]];
 end if;
 rate:=(b.rules->'pay100'->(mode_id::text)->>hits)::int;
 if rate is null then raise exception 'missing paytable'; end if;
 r:=private.finish_round((b.r).id,p_bet*rate/100,
   jsonb_build_object('plan',p_plan,'draws',draws,'hits',hits,'multiplier',rate/100.0));
 perform private.add_action(r.id,me.id,'settle',p_idempotency_key,jsonb_build_object('draws',draws,'payout',r.payout));
 return jsonb_build_object('ok',true,'replayed',false,'round',private.round_public(r));
end $$;
revoke all on function public.rpc_polar_play(text,bigint,int[],text) from public,anon,service_role;
grant execute on function public.rpc_polar_play(text,bigint,int[],text) to authenticated;
-- Pool zero (sail), two (tow) or all four outcomes (cash out).
create function public.rpc_polar_finish(p_round_id uuid,p_pool int[],p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me public.profiles; l record; r public.casino_rounds; pool int[]; draws int[];
 rates int[]; hits int; total int; divisor int:=1; act text;
begin
 me:=private.caller();
 select coalesce(array_agg(distinct n order by n),'{}'::int[]) into pool from unnest(p_pool) n where n between 0 and 4;
 if p_pool is null or cardinality(pool) not in (0,2,4) or cardinality(pool)<>cardinality(p_pool)
    then return private.err('invalid_action'); end if;
 act:=case when cardinality(pool)=4 then 'cashout' else 'settle' end;
 select * into l from private.lock_action(me.id,p_round_id,'polar',act,p_idempotency_key);
 if l.result is not null then
   if l.result->>'replayed'='true' and (l.r).state->'pool' is distinct from to_jsonb(pool) then
     return private.err('idempotency_conflict');
   end if;
   return l.result;
 end if;
 r:=l.r;
 draws:=private.fair_ints(private.secret_of(r.seed_id),r.client_seed,r.nonce,array[5,4]);
 if draws[1]=any(pool) then return private.err('invalid_action'); end if;
 if draws[2]>=draws[1] then draws[2]:=draws[2]+1; end if;
 rates:=array(select jsonb_array_elements_text(r.state->'rates')::int);
 total:=rates[draws[2]+1];
 if draws[2]=any(pool) then
   select sum(rates[n+1]) into total from unnest(pool) n;
   divisor:=cardinality(pool);
 end if;
 select count(*) into hits from jsonb_array_elements_text(r.state->'plan') n where n::int<>all(draws);
 r:=private.finish_round(r.id,r.bet_total*total/(100*divisor),r.state||
   jsonb_build_object('draws',draws,'hits',hits,'pool',pool,'multiplier',total::numeric/(100*divisor)));
 perform private.add_action(r.id,me.id,act,p_idempotency_key,jsonb_build_object('pool',pool,'payout',r.payout));
 return jsonb_build_object('ok',true,'replayed',false,'round',private.round_public(r));
end $$;
revoke all on function public.rpc_polar_finish(uuid,int[],text) from public,anon,service_role;
grant execute on function public.rpc_polar_finish(uuid,int[],text) to authenticated;
notify pgrst,'reload schema';
