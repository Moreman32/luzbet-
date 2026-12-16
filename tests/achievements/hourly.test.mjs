import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createDB} from './local-db.mjs';
import {player,value,round,q} from './fixtures.mjs';

test('hourly rotation, retired game and single settlement',async t=>{
 const db=await createDB('20261216160000');
 t.after(()=>db.close());
 const u=await player(db);
 const start=id=>q(db,`insert into tv_challenges(template_id,hour_start,ends_at,title,game_slug,min_mult,min_net,min_bet,reward)
 select id,date_trunc('hour',now()),date_trunc('hour',now())+interval '1 hour',title,game_slug,min_mult,min_net,min_bet,reward
 from tv_challenge_templates where id=$1`,[id]);
 await start('slots15');
 await db.exec(await readFile('supabase/migrations/20261216160000_hourly_refresh.sql','utf8'));
 assert.equal(await value(db,'select count(*) from tv_challenges'),0);
 assert.equal(await value(db,'select count(*) from tv_challenge_templates where enabled'),41);
 await db.exec(`update system_settings set value='true' where key='tv_challenge';
   update tv_show_settings set starts=0,ends=23,weekdays='{1,2,3,4,5,6,7}';
   do $$ begin
     for i in 1..96 loop
       perform private.tv_challenge_ensure(s,now()+i*interval '1 hour') from tv_show_settings s;
     end loop;
   end $$;`);
 assert.equal(await value(db,'select count(*) from tv_challenges'),96);
 assert.equal(await value(db,`select count(*) from tv_challenges a join tv_challenges b
   on b.hour_start>a.hour_start and (
     (b.hour_start<=a.hour_start+interval '20 hours' and a.template_id=b.template_id)
     or (b.hour_start<=a.hour_start+interval '3 hours' and a.game_slug is not distinct from b.game_slug))`),0);
 await db.exec(`delete from tv_challenges;
   update tv_challenge_templates set enabled=id in ('slots15','net_250');
   select private.tv_challenge_ensure(s,now()) from tv_show_settings s`);
 assert.equal(await value(db,'select template_id from tv_challenges'),'net_250');
 const play=(game,payout,state={})=>round(db,u,{game,payout,bet:20,state,time:new Date().toISOString()});
 await play('businka_slots',900);
 assert.equal(await value(db,"select (private.perf_delta($1,null)->>'n')::int",[u]),0);
 await play('dice',269);
 assert.equal(await value(db,'select winner_id from tv_challenges'),null);
 const first=await play('dice',270);
 await play('dice',300);
 assert.equal(await value(db,'select round_id from tv_challenges'),first);
 assert.equal(await value(db,"select count(*) from wallet_transactions where idempotency_key like 'challenge:%'"),1);
 await db.exec('delete from tv_challenges');
 await start('coins_unanimous');
 await play('coins',51,{hits:2});
 assert.equal(await value(db,'select winner_id from tv_challenges'),null);
 await play('coins',155,{hits:0});
 assert.equal(await value(db,'select winner_id from tv_challenges'),u);
 const examples = {
   bj_21: {"hands": [{"result": "win", "total": 21, "cards": [1, 2, 3]}]},
   bj_split: {"hands": [{"result": "win"}, {"result": "win"}]},
   keno_even: {"hits": 2, "picks": [2, 4, 8]},
   keno_opener: {"picks": [1, 5, 8], "draws": [5, 8, 9]},
   coins_mirror: {"draws": [1, 0, 1]},
   coins_late: {"draws": [0, 0, 1]},
   roulette_twins: {"number": 22},
   roulette_sevens: {"number": 14},
   horse_duo: {"order": [1, 0, 2]},
   horse_upset: {"order": [2, 3, 1, 0]},
   dice_low: {"roll": 499},
   dice_mid: {"roll": 4500},
   mines_frame: {"mines": 3, "revealed": [0, 4, 20, 24]},
   mines_cross: {"revealed": [0, 6, 12, 18, 24, 4, 8, 16, 20]},
   hl_ace: {"current": {"rank": 14}},
   hl_red: {"current": {"suit": "D"}, "wins": 3},
   crash_close: {"cashout": 2, "crash": 2.25},
   crash_triple: {"cashout": 3.33},
   plinko_left: {"risk": "medium", "bucket": 3},
   plinko_right: {"risk": "high", "bucket": 9},
 };
 for(const [id,state] of Object.entries(examples)){
   await db.exec('delete from tv_challenges');
   await start(id);
   const game=await value(db,'select game_slug from tv_challenges');
   await play(game,0,state);
   await play(game,40,{});
   assert.equal(await value(db,'select winner_id from tv_challenges'),null,id);
   await play(game,40,state);
   assert.equal(await value(db,'select winner_id from tv_challenges'),u,id);
 }
});
