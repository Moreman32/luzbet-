-- Expedition v1. One nonce. Map draws 1..36 are public, tests 37..72 remain secret.
insert into public.game_definitions(slug,name,status,sort_order) values ('expedition','Командировка за свой счёт','enabled',100);
insert into public.game_rule_versions(id,game_slug,version,is_current,rules)
values ('expedition_v1','expedition',1,true,'{"minBet":10,"maxBet":5000,"houseEdge":0.03,"maxPayout":5000000,"rng":"72 fair integers modulo 10000","caps":[5,20,100,500,1000]}');
create unique index expedition_single on public.casino_rounds(user_id)
 where status='active' and game_slug='expedition';
create table private.travel_books(uid uuid primary key references public.profiles(id), book jsonb not null);
revoke all on private.travel_books from public,anon,authenticated,service_role;

create function private.trip_next(s jsonb, move int, roll int) returns jsonb
language plpgsql immutable set search_path='' as $$
declare
 m int[]:=private.jints(s->'map'); z int:=(s->>'zone')::int; t int:=(s->>'turn')::int;
 hp int:=(s->>'hp')::int; coins int:=(s->>'coins')::int; shield int:=(s->>'shield')::int;
 boss int:=(s->>'boss')::int; fight boolean:=t>=8;
 bag int[]:=private.jints(s->'bag'); used int:=-1; combo int:=-1; power int; kind int;
 easy boolean:=coalesce((s->>'rules')::int=2 and z=0,false);
 lane int:=move/3; mode int:=move%3; event_id int; loot int; chance int; keep int; hit boolean;
 value bigint:=(s->>'units')::bigint; ceiling bigint:=(s->>'ceiling')::bigint;
 damage int; egg int:=-1; bonus int:=(s->>'bonus')::int; armor int:=(s->>'armor')::int;
 who int; deal int; result text; price int; idx int; partner int; note jsonb;
begin
 if move is null or move<0 or move>39 or s->>'phase'<>'PLAYING' then return null; end if;
 if move=9 then
   if t=0 or fight then return null; end if;
   return s||'{"phase":"CASHED"}';
 elsif move in (15,16) then
   if t not in (1,3,6) or (s->>'met')::int=t then return null; end if;
   who:=(m[32]%6+(array_position(array[1,3,6],t)-1)*(case when m[33]%2=1 then 1 else 5 end))%6;
   deal:=who*2+move-15;
   price:=(array[15,35,20,30,25,15,10,25,30,20,20,40])[deal+1];
   if coins<price or (deal in (2,6) and hp>=5) or (deal in (3,8) and shield>=3)
     or (deal in (0,4,9) and bonus>=30) or (deal in (5,10) and armor>=45)
     or (deal in (1,7,11) and boss<=1) then return null; end if;
   coins:=coins-price;
   hp:=least(5,hp+(array[0,0,2,0,0,0,1,0,0,0,0,0])[deal+1]);
   shield:=least(3,shield+case when deal in (3,8) then 1 else 0 end);
   bonus:=bonus+(array[12,0,0,0,18,0,0,0,0,15,0,0])[deal+1];
   armor:=armor+case deal when 5 then 25 when 10 then 30 else 0 end;
   boss:=greatest(1,boss-case deal when 1 then 16 when 7 then 12 when 11 then 20 else 0 end);
   s:=s||jsonb_build_object('met',t);
   note:=jsonb_build_object('deal',deal);
 elsif move=14 then
   if t<>4 or (s->>'safe')::bigint<>0 or value<20000 then return null; end if;
   s:=s||jsonb_build_object('safe',value/20000);
   value:=value-(value/20000)*10000;
   ceiling:=ceiling-(s->>'safe')::bigint*10000;
   s:=s||jsonb_build_object('ceiling',ceiling);
   note:='{"insured":true}';
 elsif move between 10 and 13 or move between 20 and 35 then
   idx:=case when move<20 then move-9 else (move-20)/4+1 end;
   used:=bag[idx];
   if used is null then return null; end if;
   power:=used/12+1; kind:=used%12;
   if move>=20 then
     partner:=(move-20)%4+1;
     if partner=idx or bag[partner] is null or bag[partner]%20<>used%20 then return null; end if;
     combo:=used%20;
     bag:=array_remove(bag,bag[partner]);
     kind:=combo%12; power:=6+combo/12;
   end if;
   bag:=array_remove(bag,used);
   case kind
    when 0 then hp:=least(5,hp+power);
    when 1 then shield:=least(3,shield+1+(power-1)/3);
    when 2 then coins:=coins+20*power;
    when 3 then bonus:=bonus+4*power;
    when 4 then armor:=armor+8*power;
    when 5 then boss:=greatest(1,boss-6*power);
    when 6 then hp:=least(5,hp+1); coins:=coins+10*power;
    when 7 then bonus:=bonus+2*power; armor:=armor+5*power;
    when 8 then shield:=least(3,shield+1); bonus:=bonus+2*power;
    when 9 then boss:=greatest(1,boss-4*power); coins:=coins+10*power;
    when 10 then hp:=least(5,hp+1); armor:=armor+5*power;
    when 11 then shield:=least(3,shield+1); coins:=coins+10*power;
   end case;
   note:=jsonb_build_object('item',used,'combo',combo);
 elsif move between 6 and 8 then
   if t not in (2,5) or (s->>'bought')::boolean or cardinality(bag)>=4 then return null; end if;
   loot:=(m[26+(t-2)+move-6]+(move-6)*17)%60;
   price:=20+10*(loot/12);
   if coins<price or loot=any(bag) then return null; end if;
   bag:=array_append(bag,loot); coins:=coins-price;
   s:=s||'{"bought":true}'; note:=jsonb_build_object('buy',loot);
 elsif move between 0 and 5 then
   if fight and lane<>0 then return null; end if;
   event_id:=case when fight then 115+z*2+m[17]%2
     else (s->'route'->>(t*2+lane))::int end;
   -- Every branch exchanges probability for value. A shield protects HP only.
   chance:=least(96,(case when easy then array[95,78,52] else array[89,72,48] end)[mode+1]-z*4+event_id%7-3+least(30,bonus)
     +case when fight and (t+m[17])%3=mode then 9 else 0 end);
   keep:=case when hp=1 and shield=0 then 0 else least(90,(case when easy then 68+event_id%4*3 else 45+event_id%4*5 end)+armor) end;
   -- At a capped prize increase the chance to the maximum fair whole percentage.
   chance:=greatest(chance,(100*(100-keep)*value/(100*ceiling-keep*value))::int);
   hit:=roll<chance*100;
   damage:=(array[25,35,50])[mode+1];
   if hit then
     value:=least(ceiling,value*(10000-(100-chance)*keep)/(100*chance));
     coins:=coins+10+mode*10;
     if fight then boss:=greatest(0,boss-damage);
     else
       loot:=case when lane=1 and m[t*2+2] between 1800 and 3999 and cardinality(bag)>0
         then (bag[1]+20)%60 else (m[18+t]+lane*13+mode*7)%60 end;
       if cardinality(bag)<4 and not loot=any(bag) then bag:=array_append(bag,loot);
       else coins:=coins+15; loot:=null; end if;
       case event_id%5
         when 0 then hp:=least(5,hp+1);
         when 1 then coins:=coins+30;
         when 2 then shield:=least(3,shield+1);
         when 3 then boss:=greatest(1,boss-8);
         else coins:=coins+10; hp:=least(5,hp+1);
       end case;
       if event_id<100 and event_id%20 in (2,11,18) and mode=event_id%3 then
         egg:=z*3+case event_id%20 when 2 then 0 when 11 then 1 else 2 end;
       end if;
     end if;
   else
     value:=value*keep/100;
     if shield>0 then shield:=shield-1; else hp:=hp-1; end if;
   end if;
   bonus:=0; armor:=0;
   t:=t+1;
   result:=case when hp<=0 or value<10000 then 'LOST'
     when value=ceiling then 'JACKPOT' when boss=0 then 'WON' else 'PLAYING' end;
   note:=jsonb_build_object('event',event_id,'mode',mode,'hit',hit,'chance',chance,'keep',keep,'loot',loot,'egg',egg,'roll',roll);
   s:=s||jsonb_build_object('phase',result,'bought',false,'turn',t);
 else return null;
 end if;
 return s||jsonb_build_object('hp',hp,'coins',coins,'shield',shield,'bag',bag,'boss',boss,
   'armor',armor,'bonus',bonus,'units',value,'last',note,'log',(s->'log')||jsonb_build_array(note));
end $$;

create function public.rpc_trip_start(p_bet bigint,p_zone int,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me public.profiles:=private.caller(); b record; r public.casino_rounds; m int[]; s jsonb;
 route int[]:='{}'; pool int[]; base int; n int;
 req jsonb:=jsonb_build_object('bet',p_bet,'zone',p_zone);
begin
 if p_zone is null or p_zone not between 0 and 4 then return private.err('invalid_bet'); end if;
 select * into b from private.begin_round(me.id,'expedition',p_bet,p_idempotency_key,req,true);
 if b.err is not null then return b.err; end if;
 r:=b.r;
 if not b.replayed then
   m:=private.fair_ints(b.secret,r.client_seed,r.nonce,array_fill(10000,array[36]));
   for i in 1..16 loop
     n:=m[i];
     base:=case when i%2=0 and n<1800 then 100+p_zone*3 else p_zone*20+(1-i%2)*10 end;
     select array_agg(x order by x) into pool from generate_series(base,base+case when base>=100 then 2 else 9 end) x where x<>all(route);
     if pool is null then
       base:=p_zone*20+10;
       select array_agg(x order by x) into pool from generate_series(base,base+9) x where x<>all(route);
     end if;
     route:=array_append(route,pool[1+n%cardinality(pool)]);
   end loop;
   s:=jsonb_build_object('rules',2,'route',route,'met',0,'zone',p_zone,'map',m,'turn',0,'phase','PLAYING','hp',3,'coins',50,
     'boss',100,'armor',0,'bonus',0,'shield',0,'bag','[]'::jsonb,'log','[]'::jsonb,'bought',false,
     'safe',0,'units',p_bet*9700,'ceiling',p_bet*10000*(array[5,20,100,500,1000])[p_zone+1]);
   update public.casino_rounds set state=s where id=r.id returning * into r;
   perform private.add_action(r.id,me.id,'start',p_idempotency_key,req);
 end if;
 return jsonb_build_object('ok',true,'round',private.round_public(r),'replayed',b.replayed);
end $$;

-- Book is accumulated once per settled round, including losses. No history scans on login.
create function private.trip_record(r public.casino_rounds) returns void
language plpgsql set search_path='' as $$
declare s jsonb:=r.state; b jsonb; e jsonb; k text; v int; won boolean:=(s->>'boss')::int=0;
begin
 insert into private.travel_books values(r.user_id,'{}') on conflict do nothing;
 select book into b from private.travel_books where uid=r.user_id for update;
 for e in select value from jsonb_array_elements(s->'log') loop
   for k,v in select * from (values
     ('events',(e->>'event')::int),('items',coalesce(e->>'loot',e->>'buy')::int),
     ('eggs',(e->>'egg')::int),('combos',(e->>'combo')::int)) t(category,id) loop
     if v is null or v<0 then continue; end if;
     if k='events' and v>=115 then
       if not won then continue; end if;
       k:='bosses';
     elsif k='events' and v>=100 then k:='secrets'; end if;
     if not coalesce(b->k,'[]') @> jsonb_build_array(v) then
       b:=jsonb_set(b,array[k],coalesce(b->k,'[]')||jsonb_build_array(v));
     end if;
   end loop;
 end loop;
 foreach k in array array['runs',case when won then 'boss' end,case when won then 'z'||(s->>'zone') end,
   case when r.payout>r.bet_total then 'wins' end,case when s->>'phase'='CASHED' then 'cash' end] loop
   if k is not null then b:=jsonb_set(b,array[k],to_jsonb(coalesce((b->>k)::int,0)+1)); end if;
 end loop;
 b:=jsonb_set(b,'{best}',to_jsonb(greatest((b->>'best')::int,r.payout/r.bet_total)));
 update private.travel_books set book=b where uid=r.user_id;
end $$;

create function public.rpc_trip_book() returns jsonb language sql security definer set search_path='' as $$
 select jsonb_build_object('ok',true,'book',coalesce((select book from private.travel_books where uid=(private.caller()).id),'{}'))
$$;

create function public.rpc_trip_move(p_round_id uuid,p_seq int,p_move int,p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me public.profiles:=private.caller(); l record; r public.casino_rounds; s jsonb; dice int[];
 act text:=case when p_move=9 then 'cashout' else 'reveal' end;
 req jsonb:=jsonb_build_object('move',p_move,'seq',p_seq);
begin
 select * into l from private.lock_action(me.id,p_round_id,'expedition',act,p_idempotency_key);
 if l.result is not null then
   if l.result->>'replayed'='true' and not exists(select from public.casino_actions where round_id=p_round_id
     and idempotency_key=p_idempotency_key and payload=req) then return private.err('idempotency_conflict'); end if;
   return l.result;
 end if;
 r:=l.r;
 if p_seq is distinct from jsonb_array_length(r.state->'log') then return private.err('invalid_action'); end if;
 if p_move between 0 and 5 then
   dice:=private.fair_ints(private.secret_of(r.seed_id),r.client_seed,r.nonce,array_fill(10000,array[37+(r.state->>'turn')::int]));
 end if;
 s:=private.trip_next(r.state,p_move,dice[37+(r.state->>'turn')::int]);
 if s is null then return private.err('invalid_action'); end if;
 perform private.add_action(r.id,me.id,act,p_idempotency_key,req);
 if s->>'phase'='PLAYING' then
   update public.casino_rounds set state=s where id=r.id returning * into r;
 else
   r:=private.finish_round(r.id,(s->>'safe')::bigint+case when s->>'phase'='LOST' then 0 else (s->>'units')::bigint/10000 end,s);
   perform private.trip_record(r);
 end if;
 return jsonb_build_object('ok',true,'round',private.round_public(r),'replayed',false);
end $$;

insert into public.achievements(id,sort,icon,title,description,reward,goal,hidden) values
 ('trip_runs_1',800,'🧳','Первый аванс','Завершить поездки · 1',20,1,false),
 ('trip_runs_10',801,'🧳','Частый гость','Завершить поездки · 10',50,10,false),
 ('trip_runs_50',802,'🧳','Живу в аэропорту','Завершить поездки · 50',100,50,false),
 ('trip_runs_100',803,'🧳','Вместо прописки — гейт','Завершить поездки · 100',100,100,false),
 ('trip_cash_1',804,'✈️','Обратный билет','Вернуться до встречи с боссом · 1',20,1,false),
 ('trip_cash_10',805,'✈️','Последний автобус','Вернуться до встречи с боссом · 10',50,10,false),
 ('trip_cash_30',806,'✈️','Сначала домой','Вернуться до встречи с боссом · 30',50,30,false),
 ('trip_wins_1',807,'📈','Сдачу оставьте','Вернуться с прибылью · 1',20,1,false),
 ('trip_wins_10',808,'📈','Смета сошлась','Вернуться с прибылью · 10',50,10,false),
 ('trip_wins_50',809,'📈','Чёрный пояс по отчётам','Вернуться с прибылью · 50',100,50,false),
 ('trip_boss_1',810,'👔','Испытательный срок','Победить боссов · 1',20,1,false),
 ('trip_boss_5',811,'👔','Сократил совещание','Победить боссов · 5',50,5,false),
 ('trip_boss_20',812,'👔','Незаменимый','Победить боссов · 20',50,20,false),
 ('trip_boss_50',813,'👔','И. о. директора','Победить боссов · 50',100,50,false),
 ('trip_events_10',814,'🗺️','Без навигатора','Открыть разные обычные события · 10',50,10,false),
 ('trip_events_30',815,'🗺️','Местный','Открыть разные обычные события · 30',50,30,false),
 ('trip_events_60',816,'🗺️','Путеводитель','Открыть разные обычные события · 60',100,60,false),
 ('trip_events_100',817,'🗺️','Знаю каждый поворот','Открыть разные обычные события · 100',100,100,false),
 ('trip_items_5',818,'🎒','Ручная кладь','Собрать разные предметы · 5',50,5,false),
 ('trip_items_15',819,'🎒','Перевес','Собрать разные предметы · 15',50,15,false),
 ('trip_items_30',820,'🎒','Склад на колёсах','Собрать разные предметы · 30',50,30,false),
 ('trip_items_60',821,'🎒','Таможня устала','Собрать разные предметы · 60',100,60,false),
 ('trip_combos_1',822,'🧪','А если смешать?','Открыть разные комбинации · 1',20,1,false),
 ('trip_combos_5',823,'🧪','Лаборант','Открыть разные комбинации · 5',50,5,false),
 ('trip_combos_10',824,'🧪','Полевой химик','Открыть разные комбинации · 10',50,10,false),
 ('trip_combos_20',825,'🧪','Алхимик офиса','Открыть разные комбинации · 20',50,20,false),
 ('trip_eggs_1',826,'🥚','Что в кармане?','Найти тайные сувениры · 1',20,1,true),
 ('trip_eggs_5',827,'🥚','Второе дно','Найти тайные сувениры · 5',50,5,true),
 ('trip_eggs_15',828,'🥚','Музей странностей','Найти тайные сувениры · 15',50,15,true),
 ('trip_secrets_1',829,'🗝️','Дверь без номера','Посетить тайные места · 1',20,1,false),
 ('trip_secrets_5',830,'🗝️','Служебный вход','Посетить тайные места · 5',50,5,false),
 ('trip_secrets_15',831,'🗝️','Есть ключи от всего','Посетить тайные места · 15',50,15,false),
 ('trip_bosses_3',832,'🏅','Три подписи','Победить разных боссов · 3',20,3,false),
 ('trip_bosses_10',833,'🏅','Согласовано всеми','Победить разных боссов · 10',50,10,false),
 ('trip_best_2',834,'💎','Двойные суточные','Получить выплату в ставках · 2',20,2,false),
 ('trip_best_5',835,'💎','В бизнес-класс','Получить выплату в ставках · 5',50,5,false),
 ('trip_best_10',836,'💎','Премия за смелость','Получить выплату в ставках · 10',50,10,false),
 ('trip_best_50',837,'💎','Заказал чартер','Получить выплату в ставках · 50',100,50,false),
 ('trip_best_100',838,'💎','Купил самолёт','Получить выплату в ставках · 100',100,100,false),
 ('trip_best_500',839,'💎','Собственный космодром','Получить выплату в ставках · 500',100,500,false),
 ('trip_best_1000',840,'💎','Луну заверните','Получить выплату в ставках · 1000',100,1000,false),
 ('trip_z0_1',841,'📍','Пафос — проверено','Победить босса · Пафос',20,1,false),
 ('trip_z1_1',842,'📍','Афины — проверено','Победить босса · Афины',20,1,false),
 ('trip_z2_1',843,'📍','Франкфурт — проверено','Победить босса · Франкфурт',20,1,false),
 ('trip_z3_1',844,'📍','Токио — проверено','Победить босса · Токио',20,1,false),
 ('trip_z4_1',845,'📍','Луна — проверено','Победить босса · Луна',20,1,false);

alter function private.ach_state(uuid) rename to ach_state_before_trip;
create function private.ach_state(p_user uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare st jsonb:=private.ach_state_before_trip(p_user); b jsonb; p jsonb; d jsonb;
begin
 select book into b from private.travel_books where uid=p_user;
 if not found then return st; end if;
 select jsonb_object_agg(id,v),jsonb_object_agg(id,v>=goal) into p,d from (
   select id,goal,case when jsonb_typeof(x)='array' then jsonb_array_length(x)
     else coalesce(x::int,0) end v from public.achievements
   cross join lateral (select b->split_part(id,'_',2) x) q where left(id,5)='trip_') y;
 return jsonb_build_object('progress',(st->'progress')||p,'done',(st->'done')||d);
end $$;
revoke all on function private.trip_next(jsonb,int,int),private.trip_record(public.casino_rounds),
 private.ach_state_before_trip(uuid),private.ach_state(uuid),public.rpc_trip_start(bigint,int,text),
 public.rpc_trip_move(uuid,int,int,text),public.rpc_trip_book() from public,anon,authenticated,service_role;
grant execute on function public.rpc_trip_start(bigint,int,text),public.rpc_trip_move(uuid,int,int,text),public.rpc_trip_book() to authenticated;
